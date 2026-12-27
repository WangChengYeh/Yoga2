package io.github.wangchengyeh.yoga2;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** The line to the relay or the owner's host: one WebSocket, the phone's end (RFC 6455; the host's is report-server/cloud_remote.py Socket). Whole text messages only.
 *  Android has none of its own. Plain Java, run by tests/java/HostLineTest.java. Nothing here writes a log. */
final class HostLine {
    interface Ears { void heard(String text); }
    static final int MOST = 4 << 20, QUIET = 25_000, START = 20_000;
    private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final SecureRandom RANDOM = new SecureRandom();
    /** ngrok's free addresses show a page of their own before the first answer, without a header that says not to. */
    static boolean ngrok(String host) { return host.matches(".*\\.ngrok(-free)?\\.(app|dev)"); }
    private final String host; private final int port, quiet; private final boolean safe, relay;
    private volatile Socket socket; private volatile boolean closed;
    private OutputStream out; private DataInputStream in;

    /** base: https://name, or http://127.0.0.1:port for a test on this machine. quiet: ms without a word before it asks 「still there?」; twice as long, and it is gone.
     *  relay: it asks with the word 「ping」, which the relay answers without waking up; the owner's host with a WebSocket's own ping. */
    HostLine(String base, int quiet, boolean relay) {
        this.relay = relay;
        safe = base.startsWith("https://"); String at = base.substring(base.indexOf("://") + 3); int colon = at.indexOf(':');
        if (!safe && !base.startsWith("http://127.0.0.1:")) throw new IllegalArgumentException("only over TLS");
        host = colon < 0 ? at : at.substring(0, colon); port = colon < 0 ? 443 : Integer.parseInt(at.substring(colon + 1)); this.quiet = quiet;
    }

    /** Calls and listens till the line ends. → what the host answered the call with: 101 it was on the line; 401, 404 …; 0 it was not reached. */
    int run(String path, String key, Ears ears) {
        int status = 0;
        try {
            status = call(path, key);
            if (status == 101) listen(ears);
        } catch (IOException | GeneralSecurityException | RuntimeException gone) { /* the line broke, or the other end is not what it should be */ }
        finally { close(); }
        return status;
    }

    private int call(String path, String key) throws IOException, GeneralSecurityException {
        Socket plain = new Socket(); socket = plain; if (closed) throw new IOException("closed");
        plain.connect(new InetSocketAddress(host, port), START); plain.setSoTimeout(START); plain.setTcpNoDelay(true);
        if (safe) {
            SSLSocket tls = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(plain, host, port, true);
            // Without this the certificate may be anybody's: a socket of one's own does not look at the name in it.
            SSLParameters name = tls.getSSLParameters(); name.setEndpointIdentificationAlgorithm("HTTPS"); tls.setSSLParameters(name);
            tls.startHandshake(); socket = tls;
        }
        byte[] sixteen = new byte[16]; RANDOM.nextBytes(sixteen); String mine = Base64.getEncoder().encodeToString(sixteen);
        OutputStream to = socket.getOutputStream(); in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
        to.write(("GET " + path + " HTTP/1.1\r\nHost: " + host + (safe ? "" : ":" + port) + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " + mine
            + (relay && !ngrok(host) ? "" : "\r\nngrok-skip-browser-warning: 1") + "\r\nAuthorization: Bearer " + key + "\r\n\r\n").getBytes(StandardCharsets.UTF_8)); to.flush();
        String[] lines = head().split("\r\n"), first = lines[0].split(" ");
        int status = first.length > 1 && first[0].startsWith("HTTP/1.") && first[1].matches("[0-9]{3}") ? Integer.parseInt(first[1]) : 0;
        if (status != 101) return status;
        String accept = "";
        for (String line : lines) if (line.toLowerCase(Locale.ROOT).startsWith("sec-websocket-accept:")) accept = line.substring(line.indexOf(':') + 1).trim();
        if (!accept.equals(Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-1").digest((mine + GUID).getBytes(StandardCharsets.UTF_8))))) return 0;
        synchronized (this) { out = to; }
        return status;
    }
    private String head() throws IOException {
        ByteArrayOutputStream head = new ByteArrayOutputStream(); int last = 0;
        while (last != 0x0d0a0d0a) { int b = in.readUnsignedByte(); head.write(b); last = last << 8 | b; if (head.size() > 16 << 10) throw new IOException("too much"); }
        return head.toString(StandardCharsets.UTF_8.name());
    }

    private void listen(Ears ears) throws IOException {
        ByteArrayOutputStream whole = new ByteArrayOutputStream(); boolean asked = false; socket.setSoTimeout(quiet);
        while (true) {
            int first;
            try { first = in.readUnsignedByte(); asked = false; }
            catch (SocketTimeoutException silent) { if (asked) throw silent; asked = true; if (relay) send("ping"); else send(9, new byte[0]); continue; }
            socket.setSoTimeout(START); // in the middle of a message: that is another silence
            int second = in.readUnsignedByte(), kind = first & 15; long size = second & 127;
            if (size == 126) size = in.readUnsignedShort(); else if (size == 127) size = in.readLong();
            if ((first & 0x70) != 0 || (second & 128) != 0 || size < 0 || size > MOST - whole.size()) throw new IOException("bad frame");
            byte[] data = new byte[(int) size]; in.readFully(data); socket.setSoTimeout(quiet);
            if (kind == 8) return;
            if (kind == 9) { send(10, data); continue; }
            if (kind == 10) continue;
            if (kind > 1) throw new IOException("bad kind");
            whole.write(data, 0, data.length);
            if ((first & 128) != 0) { String text = whole.toString(StandardCharsets.UTF_8.name()); whole.reset(); ears.heard(text); }
        }
    }

    void send(String text) throws IOException { send(1, text.getBytes(StandardCharsets.UTF_8)); }
    private synchronized void send(int kind, byte[] data) throws IOException {
        if (closed || out == null) throw new IOException("closed");
        byte[] mask = new byte[4]; RANDOM.nextBytes(mask);
        ByteArrayOutputStream all = new ByteArrayOutputStream(data.length + 14); int size = data.length;
        all.write(0x80 | kind); all.write(0x80 | (size < 126 ? size : size < 65536 ? 126 : 127));
        if (size >= 126) for (int shift = size < 65536 ? 8 : 56; shift >= 0; shift -= 8) all.write((int) ((long) size >> shift));
        all.write(mask, 0, 4); for (int i = 0; i < size; i++) all.write(data[i] ^ mask[i & 3]);
        out.write(all.toByteArray()); out.flush();
    }

    /** Hung up. Not on the app's main thread: a TLS socket says goodbye as it closes. */
    void close() { closed = true; Socket one = socket; if (one != null) try { one.close(); } catch (IOException ignored) { /* it is gone either way */ } }
}
