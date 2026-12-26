package io.github.wangchengyeh.yoga2;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/** The server opened for real on this machine's own address, which stands for the Wi-Fi. */
public class RemoteServerTest {
    static final String KEY = "abcdefghjkmnpqrstuvwxyz234";
    static final List<String> HEARD = new ArrayList<>();
    static void same(Object a, Object b, String what) { if (a == null ? b != null : !a.equals(b)) throw new AssertionError(what + ": " + a + " is not " + b); }

    static String say(int port, String text) throws Exception {
        try (Socket s = new Socket("127.0.0.1", port)) {
            s.setSoTimeout(8000);
            try { s.getOutputStream().write(text.getBytes(StandardCharsets.UTF_8)); } catch (IOException shut) { }
            ByteArrayOutputStream all = new ByteArrayOutputStream(); byte[] b = new byte[4096];
            try { for (int n; (n = s.getInputStream().read(b)) > 0; ) all.write(b, 0, n); } catch (java.net.SocketTimeoutException slow) { throw slow; } catch (IOException cut) { }
            return all.toString(StandardCharsets.UTF_8);
        }
    }
    static int status(String answer) { return answer.isEmpty() ? 0 : Integer.parseInt(answer.split(" ")[1]); }

    public static void main(String[] a) throws Exception {
        AtomicReference<RemoteGuard.Net> net = new AtomicReference<>(new RemoteGuard.Net(new byte[]{127, 0, 0, 1}, 8));
        RemoteServer[] me = new RemoteServer[1];
        RemoteServer.Page page = (n, q, body) -> {
            synchronized (HEARD) { HEARD.add(q.method() + " " + q.path() + " " + body); }
            if (q.path().equals("/never")) return;
            if (q.path().equals("/loading")) { me[0].loading(n); return; }
            me[0].answer(n, new RemoteServer.Answer(200, "application/json", ("{\"said\":\"" + body + "\"}").getBytes(StandardCharsets.UTF_8), Map.of("MCP-Protocol-Version", "x", "Bad", "a\r\nInjected: 1")));
        };
        RemoteServer server = me[0] = new RemoteServer(net::get, () -> KEY, page, 700);
        same(server.port(), 0, "off until started");
        if (!server.start(0)) throw new AssertionError("no port");
        int port = server.port(); String host = "Host: 127.0.0.1:" + port + "\r\n", key = "Authorization: Bearer " + KEY + "\r\n", get = "GET /state HTTP/1.1\r\n";

        String good = say(port, "POST /mcp HTTP/1.1\r\n" + host + key + "Content-Length: 6\r\n\r\n你好");
        same(status(good), 200, "let in"); if (!good.endsWith("{\"said\":\"你好\"}") || good.contains("Injected") || !good.contains("MCP-Protocol-Version: x")) throw new AssertionError(good);
        same(status(say(port, get + host.toUpperCase().replace("HOST", "host") + "authorization: bearer " + KEY + "\r\n\r\n")), 200, "names in any case");
        same(status(say(port, "GET /loading HTTP/1.1\r\n" + host + key + "\r\n")), 503, "the page is loading");
        HEARD.clear();

        Object[][] no = {
            {401, "no key", get + host}, {401, "empty key", get + host + "Authorization: Bearer \r\n"}, {401, "longer key", get + host + "Authorization: Bearer " + KEY + "x\r\n"},
            {401, "shorter key", get + host + "Authorization: Bearer " + KEY.substring(1) + "\r\n"}, {401, "no Bearer", get + host + "Authorization: " + KEY + "\r\n"},
            {401, "key in the address", "GET /state?key=" + KEY + " HTTP/1.1\r\n" + host}, {401, "key before the body", "POST /mcp HTTP/1.1\r\n" + host + "Content-Length: 5000\r\n"},
            {403, "a web page", get + host + key + "Origin: http://127.0.0.1:" + port + "\r\n"}, {403, "a web page from a file", get + host + key + "Origin: null\r\n"},
            {403, "a web page without a key", get + host + "Origin: null\r\n"}, {403, "another name", get + "Host: evil.example:" + port + "\r\n" + key}, {403, "no Host", get + key}, {403, "no port", get + "Host: 127.0.0.1\r\n" + key},
            {400, "two keys", get + host + key + key}, {400, "two Hosts", get + host + host + key}, {400, "two lengths", get + host + key + "Content-Length: 1\r\nContent-Length: 1\r\n"},
            {400, "length below 0", get + host + key + "Content-Length: -1\r\n"}, {413, "body too long", get + host + key + "Content-Length: 65537\r\n"}, {413, "far too long", get + host + key + "Content-Length: 99999999999999999999\r\n"},
            {411, "chunked", get + host + key + "Transfer-Encoding: chunked\r\n"}, {400, "HTTP/2", "GET /state HTTP/2\r\n" + host + key}, {400, "no path", "GET state HTTP/1.1\r\n" + host + key},
            {400, "no colon", get + host + key + "hello\r\n"}, {400, "folded", get + host + key + " more\r\n"}, {431, "head too long", get + host + key + "X: " + "x".repeat(17000) + "\r\n"},
        };
        for (Object[] one : no) { String said = say(port, one[2] + "\r\n"); same(status(said), one[0], (String) one[1]); if (said.contains(KEY)) throw new AssertionError("the key in an answer"); }
        if (!say(port, get + host + "\r\n").contains("WWW-Authenticate: Bearer")) throw new AssertionError("401 says how");
        same(status(say(port, "POST /mcp HTTP/1.1\r\n" + host + "Content-Length: 60000\r\n\r\n" + "x".repeat(60000))), 401, "a refusal arrives though a body was sent");
        same(HEARD.size(), 0, "the page heard of a refused one");

        net.set(null); same(say(port, get + host + key + "\r\n"), "", "no Wi-Fi");
        net.set(new RemoteGuard.Net(new byte[]{(byte) 192, (byte) 168, 1, 5}, 24)); same(say(port, get + host + key + "\r\n"), "", "not in on the Wi-Fi's address");
        net.set(new RemoteGuard.Net(new byte[]{127, 0, 0, 1}, 8));

        // A page that never answers, and one that is replaced meanwhile.
        same(status(say(port, "GET /never HTTP/1.1\r\n" + host + key + "\r\n")), 503, "the page never answers");
RemoteServer patient = new RemoteServer(net::get, () -> KEY, page, 20_000); patient.start(0);
        Thread swap = new Thread(() -> { try { Thread.sleep(100); } catch (InterruptedException e) { } patient.pageGone(); }); long at = System.nanoTime(); swap.start();
        same(status(say(patient.port(), "GET /never HTTP/1.1\r\nHost: 127.0.0.1:" + patient.port() + "\r\n" + key + "\r\n")), 503, "another page"); if (System.nanoTime() - at > 7_000_000_000L) throw new AssertionError("waited for a page that is gone"); patient.stop();

        // Eight that say nothing: the ninth is closed at once; when their time is up there is room again.
        List<Socket> idle = new ArrayList<>(); for (int i = 0; i < 8; i++) idle.add(new Socket("127.0.0.1", port));
        Thread.sleep(100); same(say(port, get + host + key + "\r\n"), "", "the ninth"); Thread.sleep(700);
        for (Socket s : idle) { s.setSoTimeout(500); same(s.getInputStream().read(), -1, "cut when its time is up"); s.close(); }
        same(status(say(port, get + host + key + "\r\n")), 200, "room again");

        Socket held = new Socket("127.0.0.1", port); Thread.sleep(100); server.stop(); held.setSoTimeout(500); int left; try { left = held.getInputStream().read(); } catch (java.net.SocketException cut) { left = -1; } same(left, -1, "open ones are cut");
        same(server.port(), 0, "off"); // Linux lets go of the port a moment after close(): who comes in that moment is cut without a word, and soon nobody comes in.
        boolean shut = false; for (int i = 0; i < 40 && !shut; i++) try (Socket s = new Socket("127.0.0.1", port)) { s.setSoTimeout(500); s.getOutputStream().write((get + host + key + "\r\n").getBytes()); int word; try { word = s.getInputStream().read(); } catch (java.net.SocketException cut) { word = -1; } same(word, -1, "an answer after it was turned off"); Thread.sleep(25); } catch (java.net.SocketException gone) { shut = true; }
        same(shut, true, "still listening");
        if (!server.start(port)) throw new AssertionError("not on again"); same(status(say(port, get + host + key + "\r\n")), 200, "on again");
        RemoteServer other = new RemoteServer(net::get, () -> KEY, page, 700); same(other.start(port), false, "a port that is taken"); same(other.start(port, 0), true, "the next one"); other.stop(); server.stop();

        byte[] phone = {(byte) 192, (byte) 168, 1, 5}; RemoteGuard.Net home = new RemoteGuard.Net(phone, 24);
        same(home.text(), "192.168.1.5", "text"); same(RemoteGuard.onWiFi(home, phone, new byte[]{(byte) 192, (byte) 168, 1, 77}), true, "the same Wi-Fi");
        same(RemoteGuard.onWiFi(home, phone, new byte[]{(byte) 192, (byte) 168, 2, 77}), false, "another subnet"); same(RemoteGuard.onWiFi(home, new byte[]{10, 0, 0, 1}, new byte[]{(byte) 192, (byte) 168, 1, 77}), false, "in on another address");
        same(RemoteGuard.onWiFi(home, new byte[16], new byte[16]), false, "IPv6"); same(RemoteGuard.onWiFi(new RemoteGuard.Net(phone, 0), phone, new byte[]{8, 8, 8, 8}), false, "a network of everybody");
        RemoteGuard.Request bare = RemoteGuard.read("GET / HTTP/1.1\r\nHost: h\r\nAuthorization: Bearer "); try { RemoteGuard.check(bare, "h", ""); throw new AssertionError("no key made yet lets nobody in"); } catch (RemoteGuard.Refusal r) { same(r.status, 401, "no key yet"); }
        java.util.Set<String> keys = new java.util.HashSet<>(); for (int i = 0; i < 200; i++) { String k = RemoteGuard.newKey(); same(RemoteGuard.isKey(k), true, k); keys.add(k); } same(keys.size(), 200, "keys differ");
        System.out.println("ok");
    }
}
