package io.github.wangchengyeh.yoga2;

import static io.github.wangchengyeh.yoga2.CloudLinkTest.is;
import java.io.File;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BiConsumer;
import org.json.JSONObject;

/** issue 2808: 「掃 QR code」 on Android (CloudLink.java): offered only where it can be used, what was read goes the same way as what is pasted, and at once. The line itself: OwnRelayTest. */
public final class ScanTest {
    static final BlockingQueue<String> later = new LinkedBlockingQueue<>();
    static BiConsumer<String, String> open; static boolean camera; static int opened;
    static JSONObject scan(CloudLink link, String text, String why) throws Exception {
        is(link.ask("cloud-scan", null, 7).equals("{\"later\":true}"), "later"); is(later.isEmpty(), "answered before it was read"); open.accept(text, why);
        String said = later.poll(10, TimeUnit.SECONDS); is(said != null, "no answer"); return new JSONObject(said);
    }
    public static void main(String[] args) throws Exception {
        CloudLink.Page page = new CloudLink.Page() {
            public void ask(int n, String request) { } public void changed() { } public void later(int n, String answer) { is(n == 7, n); later.add(answer); }
            public boolean scans() { return camera; } public void scan(BiConsumer<String, String> then) { opened++; open = then; }
        };
        CloudLink link = new CloudLink(Files.createTempDirectory("scan").toFile(), "127.0.0.1:1", page); link.front(); camera = true;
        is(!new JSONObject(link.ask("cloud-now", null, 1)).has("scan"), "the developer's relay has nothing to scan"); link.ask("cloud-scan", null, 7);
        is(!new JSONObject(link.ask("cloud-way", "own", 1)).has("scan"), "not before the person agreed"); link.ask("cloud-scan", null, 7); is(opened == 0, "the camera opened");
        is(new JSONObject(link.ask("cloud-on", RemoteGuard.AGREED, 1)).getBoolean("scan"), "offered"); camera = false; is(!CloudLinkTest.look(link).has("scan"), "a phone with no camera"); link.ask("cloud-scan", null, 7); is(opened == 0, "no camera"); camera = true;
        // The protocol's examples that are not taken (5): nothing is sent, and it is said why.
        for (String[] bad : new String[][] {{"https://quick-fox.ngrok-free.app", "這個 QR 沒有配對碼"}, {"https://a.app/pair ABCD-EFGH-JKMN", "看不懂這個網址"}, {"http://a.app ABCD-EFGH-JKMN", "網址要是 https"}, {"https://a.app ABCD", "配對碼是 12 個字"}, {"WIFI:S:home;;", "看不懂這個網址"}, {"https://192.168.1.5 ABCD-EFGH-JKMN", "這是家裡的網址"}}) {
            JSONObject now = scan(link, bad[0], null); is(now.optString("problem").startsWith(bad[1]) && !now.getBoolean("paired"), bad[0] + ": " + now); }
        is(new JSONObject(link.ask("cloud-pair", "https://quick-fox.ngrok-free.app", 1)).getString("problem").startsWith("還少 12 個字的配對碼"), "pasted without the code");
        // The camera not allowed: why. The person went back: nothing else changes, and what was said before is over.
        is(scan(link, null, "相機沒有允許").getString("problem").equals("相機沒有允許"), "why"); JSONObject back = scan(link, null, null); is(!back.has("problem") && back.getBoolean("scan") && back.getBoolean("on") && !back.getBoolean("paired"), back);
        // Turned off while the camera was open: what it read is not used. Nobody is at that address; it would say that it cannot be reached.
        is(link.ask("cloud-scan", null, 7).contains("later"), "open"); link.ask("cloud-off", null, 1); open.accept("http://127.0.0.1:1 ABCD-EFGH-JKMN", null); JSONObject off = new JSONObject(later.poll(5, TimeUnit.SECONDS)); is(!off.has("problem") && !off.getBoolean("on"), off);
        // On: it is tried at once, nothing more to press.
        link.ask("cloud-on", RemoteGuard.AGREED, 1); JSONObject tried = scan(link, "http://127.0.0.1:1 ABCD-EFGH-JKMN", null); is(tried.has("problem") && !tried.getString("problem").contains("QR") && !tried.getBoolean("paired"), tried); is(later.isEmpty(), "answered twice");
        System.out.println("ok"); System.exit(0);
    }
}
