package io.github.wangchengyeh.yoga2;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;

/** The small HTTPS server of 「讓 AI 操作」 (issue 2271, docs/REMOTE.md): one connection, one request, each through RemoteGuard before the page hears of it.
 *  Nothing is said or read outside TLS, 1.2 or newer: who comes with plain http is cut. The certificate is looked up for every connection, for the address
 *  the Wi-Fi has then, so another Wi-Fi needs no new start (PhoneCertificate).
 *  It knows no command: what a request means is the page's. Plain Java, so the unit test opens it and connects (tests/java/RemoteServerTest.java);
 *  the switch, the key's place and the page are RemoteBridge's. Nothing here writes a log. */
final class RemoteServer {
    record Answer(int status, String type, byte[] body, Map<String, String> headers) { }
    /** Hands a request to the page; its answer comes back by the number (answer below). */
    interface Page { void ask(int number, RemoteGuard.Request request, String body); }

    /** The certificate shown at this address. */
    interface Shows { SSLContext at(RemoteGuard.Net net) throws GeneralSecurityException, IOException; }

    static final int[] PORTS = {47200, 47201, 47202, 47203};
    private static final int TOGETHER = 8;   // connections at once
    private static final Answer LOADING = refusal(503, "the app is loading; ask again in a few seconds");

    private final Supplier<RemoteGuard.Net> wifi;
    private final Shows shows;
    private final Supplier<String> key;
    private final Page page;
    private final long longest;              // ms for one connection
    private final Set<Socket> open = new HashSet<>();
    private final Map<Integer, CompletableFuture<Answer>> asked = new ConcurrentHashMap<>();
    private final AtomicInteger numbers = new AtomicInteger();
    private ServerSocket listening;
    private ScheduledExecutorService clock;

    RemoteServer(Supplier<RemoteGuard.Net> wifi, Shows shows, Supplier<String> key, Page page, long longest) { this.wifi = wifi; this.shows = shows; this.key = key; this.page = page; this.longest = longest; }

    /** Listens on the first free one of the ports; false when there is none. */
    synchronized boolean start(int... ports) {
        if (listening != null) return true;
        for (int port : ports) {
            ServerSocket socket = null;
            try {
                socket = new ServerSocket();
                socket.setReuseAddress(true);
                socket.bind(new InetSocketAddress(InetAddress.getByAddress(new byte[4]), port), TOGETHER);
            } catch (IOException taken) { close(socket); continue; }
            ServerSocket mine = listening = socket;
            clock = Executors.newSingleThreadScheduledExecutor(work -> thread(work, "yoga2-remote-clock"));
            thread(() -> listen(mine), "yoga2-remote").start();
            return true;
        }
        return false;
    }

    /** Off, or the app left the screen: no new connection, and those open are cut. */
    synchronized void stop() {
        if (listening == null) return;
        close(listening); listening = null;
        clock.shutdownNow();
        for (Socket socket : open) close(socket);
        pageGone();
    }
    /** 0: not listening. */
    synchronized int port() { return listening == null ? 0 : listening.getLocalPort(); }

    /** The page's answer to a request; one that came too late, or twice, is nobody's. */
    void answer(int number, Answer answer) { CompletableFuture<Answer> waiting = asked.get(number); if (waiting != null) waiting.complete(answer); }
    void loading(int number) { answer(number, LOADING); }
    /** The page is another one now (a course opened, a reload): what the old one was asked gets no answer from it. */
    void pageGone() { for (CompletableFuture<Answer> waiting : asked.values()) waiting.complete(LOADING); }

    private void listen(ServerSocket mine) {
        while (true) {
            Socket socket;
            try { socket = mine.accept(); } catch (IOException e) { if (mine.isClosed()) return; pause(); continue; }
            synchronized (this) {
                if (listening != mine || open.size() >= TOGETHER) { close(socket); continue; }
                open.add(socket);
                clock.schedule(() -> close(socket), longest, TimeUnit.MILLISECONDS);
            }
            thread(() -> {
                try { serve(socket, mine.getLocalPort()); } catch (IOException | GeneralSecurityException gone) { /* the other end left, does not trust the certificate, spoke plain http, or its time was up */ }
                finally { close(socket); synchronized (this) { open.remove(socket); } }
            }, "yoga2-remote-one").start();
        }
    }

    private void serve(Socket wire, int port) throws IOException, GeneralSecurityException {
        long until = System.nanoTime() + longest * 1_000_000;
        RemoteGuard.Net net = wifi.get();
        if (!RemoteGuard.onWiFi(net, wire.getLocalAddress().getAddress(), wire.getInetAddress().getAddress())) return;
        try (SSLSocket socket = (SSLSocket) shows.at(net).getSocketFactory().createSocket(wire, wire.getInetAddress().getHostAddress(), wire.getPort(), true)) {
            socket.setUseClientMode(false); socket.setEnabledProtocols(new String[]{"TLSv1.3", "TLSv1.2"});
            socket.startHandshake();
            talk(socket, net, port, until);
        }
    }

    private void talk(Socket socket, RemoteGuard.Net net, int port, long until) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
        Answer answer; boolean refused = true;
        try {
            RemoteGuard.Request request = RemoteGuard.read(head(in));
            RemoteGuard.check(request, net.text() + ":" + port, key.get());   // the key before the body: whoever has none is not listened to
            byte[] body = new byte[request.length()];
            in.readFully(body);
            refused = false;
            answer = ask(request, new String(body, StandardCharsets.UTF_8), (until - System.nanoTime()) / 1_000_000 - 500);
        } catch (RemoteGuard.Refusal no) { answer = refusal(no.status, no.getMessage()); }
        send(socket, answer);
        if (refused) leave(socket, in);
    }

    /** The first lines, up to the empty one: read a byte at a time from what has come, never more than HEAD_MOST. */
    private static String head(InputStream from) throws IOException, RemoteGuard.Refusal {
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        for (int end = 0, b; end < 4; ) {
            if ((b = from.read()) < 0) throw new IOException("ended");
            head.write(b);
            if (head.size() > RemoteGuard.HEAD_MOST) throw new RemoteGuard.Refusal(431, "too much");
            end = b == (end % 2 == 0 ? '\r' : '\n') ? end + 1 : b == '\r' ? 1 : 0;
        }
        String text = new String(head.toByteArray(), StandardCharsets.UTF_8);
        return text.substring(0, text.length() - 4);
    }

    private Answer ask(RemoteGuard.Request request, String body, long wait) {
        int number = numbers.incrementAndGet();
        CompletableFuture<Answer> waiting = new CompletableFuture<>();
        asked.put(number, waiting);
        try { page.ask(number, request, body); return waiting.get(Math.max(1, wait), TimeUnit.MILLISECONDS); }
        catch (Exception late) { return LOADING; }
        finally { asked.remove(number); }
    }

    private static Answer refusal(int status, String words) {
        return new Answer(status, "application/json; charset=utf-8", ("{\"ok\":false,\"error\":\"" + words + "\"}").getBytes(StandardCharsets.UTF_8), status == 401 ? Map.of("WWW-Authenticate", "Bearer") : Map.of());
    }

    private static void send(Socket socket, Answer answer) throws IOException {
        StringBuilder head = new StringBuilder("HTTP/1.1 " + answer.status + " " + words(answer.status) + "\r\n");
        line(head, "Content-Type", answer.type); line(head, "Content-Length", String.valueOf(answer.body.length));
        line(head, "Cache-Control", "no-store"); line(head, "X-Content-Type-Options", "nosniff"); line(head, "Connection", "close");
        answer.headers.forEach((name, value) -> line(head, name, value));
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        all.write(head.append("\r\n").toString().getBytes(StandardCharsets.UTF_8)); all.write(answer.body);
        socket.getOutputStream().write(all.toByteArray()); socket.getOutputStream().flush();
    }
    private static void line(StringBuilder head, String name, String value) { if (!(name + value).matches("(?s).*[\r\n].*")) head.append(name).append(": ").append(value).append("\r\n"); }
    private static String words(int status) {
        return switch (status) { case 200 -> "OK"; case 202 -> "Accepted"; case 400 -> "Bad Request"; case 401 -> "Unauthorized"; case 403 -> "Forbidden"; case 404 -> "Not Found"; case 405 -> "Method Not Allowed"; case 503 -> "Service Unavailable"; default -> "Status"; };
    }

    /** Closed with something unread, the refusal itself would be lost on its way: what is still coming is thrown away, for a second at most. */
    private static void leave(Socket socket, InputStream in) throws IOException {
        long until = System.nanoTime() + 1_000_000_000L; byte[] nowhere = new byte[4096];
        socket.setSoTimeout(200);
        for (int had = 0, n; had <= RemoteGuard.BODY_MOST && System.nanoTime() < until && (n = in.read(nowhere)) > 0; ) had += n;
    }

    private static Thread thread(Runnable work, String name) { Thread t = new Thread(work, name); t.setDaemon(true); return t; }
    private static void pause() { try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
    private static void close(java.io.Closeable one) { if (one != null) try { one.close(); } catch (IOException ignored) { } }
}
