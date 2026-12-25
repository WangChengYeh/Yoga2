package io.github.wangchengyeh.yoga2;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Who may work the app over the Wi-Fi (issue 2271, docs/REMOTE.md): one set of rules, asked for every request before the page hears of it, the same as
 *  the iPhone's (ios/Yoga2/RemoteGuard.swift). Plain Java, run by tests/java/RemoteServerTest.java. */
final class RemoteGuard {
    private RemoteGuard() { }
    /** What the page sends once the person has read that everything goes to an outside AI and agreed (src/devices/platform/ai-consent.js). */
    static final String AGREED = "agreed-2";
    static final int HEAD_MOST = 16 << 10, BODY_MOST = 64 << 10;
    private static final String LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
    private static final List<String> ONCE = List.of("host", "authorization", "origin", "content-length");

    record Request(String method, String path, Map<String, String> headers, int length) { }

    /** Why a request is not let in. */
    static final class Refusal extends Exception {
        final int status;
        Refusal(int status, String words) { super(words, null, false, false); this.status = status; }
    }

    /** The request's first lines (up to the empty one) as a request, or why not. */
    static Request read(String head) throws Refusal {
        String[] lines = head.split("\r\n", -1), first = lines[0].split(" ", -1);
        if (first.length != 3 || !first[2].startsWith("HTTP/1.") || !first[1].startsWith("/")) throw new Refusal(400, "bad request");
        Map<String, String> headers = new HashMap<>();
        for (int i = 1; i < lines.length; i++) {
            String line = lines[i];
            if (line.isEmpty()) continue;
            int colon = line.indexOf(':');
            if (colon < 1 || line.startsWith(" ") || line.startsWith("\t")) throw new Refusal(400, "bad header");
            String name = line.substring(0, colon).toLowerCase(Locale.ROOT), value = line.substring(colon + 1).trim();
            if (headers.put(name, value) != null && ONCE.contains(name)) throw new Refusal(400, "header given twice");
        }
        if (headers.containsKey("transfer-encoding")) throw new Refusal(411, "send Content-Length");
        String length = headers.getOrDefault("content-length", "0");
        if (!length.matches("[0-9]+")) throw new Refusal(400, "bad Content-Length");
        if (length.length() > 9 || Integer.parseInt(length) > BODY_MOST) throw new Refusal(413, "too much");
        return new Request(first[0], first[1], headers, Integer.parseInt(length));
    }

    /** Lets it in, or says why not. A page in a browser says where it comes from (Origin) and is refused; a name pointed at the phone's address says its
     *  own name in Host; then the key. */
    static void check(Request request, String host, String key) throws Refusal {
        if (request.headers.containsKey("origin")) throw new Refusal(403, "not from a web page");
        if (!host.equals(request.headers.getOrDefault("host", "").toLowerCase(Locale.ROOT))) throw new Refusal(403, "wrong Host");
        String given = request.headers.getOrDefault("authorization", "");
        if (key.isEmpty() || !given.toLowerCase(Locale.ROOT).startsWith("bearer ") || !same(given.substring(7).trim(), key)) throw new Refusal(401, "key needed: Authorization: Bearer <key>");
    }

    /** The whole of the key is looked at, however early they differ. */
    static boolean same(String given, String key) {
        byte[] a = given.getBytes(StandardCharsets.UTF_8), b = key.getBytes(StandardCharsets.UTF_8);
        int differs = a.length ^ b.length;
        for (int i = 0; i < b.length; i++) differs |= b[i] ^ (i < a.length ? a[i] : 0);
        return differs == 0;
    }

    /** The phone's place on its Wi-Fi: its IPv4 address, and how many of its bits name the network. */
    record Net(byte[] address, int bits) {
        String text() { return (address[0] & 255) + "." + (address[1] & 255) + "." + (address[2] & 255) + "." + (address[3] & 255); }
    }

    /** Came in on the Wi-Fi's own address, from a machine of the same network. The mobile network, a VPN and another subnet do not. */
    static boolean onWiFi(Net net, byte[] local, byte[] peer) {
        if (net == null || net.address.length != 4 || net.bits < 1 || net.bits > 32 || peer.length != 4 || !java.util.Arrays.equals(local, net.address)) return false;
        int mask = -1 << (32 - net.bits);
        return (number(net.address) & mask) == (number(peer) & mask);
    }
    private static int number(byte[] four) { return (four[0] & 255) << 24 | (four[1] & 255) << 16 | (four[2] & 255) << 8 | four[3] & 255; }

    /** 26 letters and digits from the system's own random numbers, about 128 bits; none that look alike. */
    static String newKey() {
        SecureRandom random = new SecureRandom();
        StringBuilder key = new StringBuilder();
        for (int i = 0; i < 26; i++) key.append(LETTERS.charAt(random.nextInt(LETTERS.length())));
        return key.toString();
    }
    static boolean isKey(String text) { return text.matches("[" + LETTERS + "]{26}"); }
}
