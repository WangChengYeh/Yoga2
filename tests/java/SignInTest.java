package io.github.wangchengyeh.yoga2;

import static io.github.wangchengyeh.yoga2.CloudLinkTest.*;
import java.io.File;
import java.net.*;
import java.nio.file.Files;
import org.json.JSONObject;

/** issue 2808: 「允許 Claude 操作？」 on Android (CloudLink.java), against CloudLinkTest's relay. A test of its own: each file has 5 seconds. */
public final class SignInTest {
    static final String A = "A".repeat(22), B = "B".repeat(22);
    static String signin(String id, String ai, String back, String numbers, int lasts) { return "{\"ask\":{\"id\":\"" + id + "\",\"ai\":\"" + ai + "\",\"local\":false,\"back\":\"" + back + "\",\"numbers\":" + numbers + ",\"lasts\":" + lasts + "}}"; }
    static String waits(CloudLink link) throws Exception { JSONObject one = look(link).optJSONObject("ask"); return one == null ? "" : one.getString("id"); }
    static void untilWaits(CloudLink link, String id) throws Exception { for (int i = 0; i < 500; i++) { if (waits(link).equals(id)) return; Thread.sleep(20); } throw new AssertionError("waits: " + waits(link) + ", not " + id); }
    /** 「允許 Claude 操作？」 (MCPTunnelKit docs/PROTOCOL.md 4). */
    static void signIn(CloudLink link) throws Exception {
        none(said, 100, "asks said to a relay that cannot ask"); String can = state(1_000_000).replace("{\"now\"", "{\"asks\":true,\"now\"");
        tell(can); is(next(said, "asks").equals("{\"do\":\"asks\"}"), "asks"); tell(can); none(said, 150, "asks twice on one line");
        // Not as it should be: never shown. The last one is good, and shows that those before were read.
        for (String bad : new String[] {signin("short", "Claude", "claude.ai", "[27,64,81]", 300), signin(A, "", "claude.ai", "[27,64,81]", 300), signin(A, "x".repeat(41), "claude.ai", "[27,64,81]", 300), signin(A, "Claude", "claude.ai/x", "[27,64,81]", 300),
            signin(A, "Claude", "claude.ai", "[27,64]", 300), signin(A, "Claude", "claude.ai", "[27,64,64]", 300), signin(A, "Claude", "claude.ai", "[9,64,81]", 300), signin(A, "Claude", "claude.ai", "[27,64,100]", 300), signin(A, "Claude", "claude.ai", "[27,64,81,82]", 300), signin(A, "Claude", "claude.ai", "[27,64,\"81\"]", 300)}) tell(bad);
        tell(signin(B, "Codex", "localhost", "[11,22,33]", 9000)); untilWaits(link, B); JSONObject one = look(link).getJSONObject("ask"); is(one.getInt("lasts") > 400 && one.getInt("lasts") <= 600 && one.getString("ai").equals("Codex") && one.getString("back").equals("localhost") && !one.getBoolean("local"), one);
        // First come, first asked; the same name again is the later one, at the end. Only a number that was shown is sent, once.
        tell(signin(A, "Claude", "claude.ai", "[27,64,81]", 300)); tell(signin(B, "Codex", "localhost", "[44,55,66]", 300)); untilWaits(link, A); /* it was second: B stood first till then */ is(look(link).getJSONObject("ask").getJSONArray("numbers").toString().equals("[27,64,81]"), "their order");
        for (String no : new String[] {A + " 28", A + " 44", A, A + " ", " 27", A + " 27 64", A + " +27", "C".repeat(22) + " 27"}) link.ask("cloud-allow", no, 1); link.ask("cloud-allow", null, 1); link.ask("cloud-refuse", null, 1); link.ask("cloud-refuse", "C".repeat(22), 1); none(said, 150, "sent a number that was not shown"); is(waits(link).equals(A), "still waits");
        link.ask("cloud-allow", A + " 64", 1); JSONObject sent = new JSONObject(next(said, "allow")); is(sent.length() == 3 && sent.getString("do").equals("allow") && sent.getString("id").equals(A) && sent.get("number").equals(64), sent); is(waits(link).equals(B), "the next one"); link.ask("cloud-allow", A + " 64", 1); none(said, 100, "sent twice");
        // What came of it, in words, once nothing waits, till it is seen.
        tell("{\"asked\":{\"id\":\"" + A + "\",\"said\":\"yes\"}}"); Thread.sleep(100); is(!look(link).has("asked"), "over the next one"); link.ask("cloud-refuse", B, 1); sent = new JSONObject(next(said, "refuse")); is(sent.length() == 2 && sent.getString("do").equals("refuse") && sent.getString("id").equals(B), sent);
        until(link, "asked", "好了，回到登入頁就行。"); link.ask("cloud-seen", null, 1); is(!look(link).has("asked"), "seen");
        tell(signin(A, "Claude", "claude.ai", "[27,64,81]", 300)); untilWaits(link, A); tell("{\"asked\":{\"id\":\"" + A + "\",\"said\":\"over\"}}"); untilWaits(link, ""); is(!look(link).has("asked"), "over says nothing");
        tell("{\"asked\":{\"id\":\"" + A + "\",\"said\":\"wrong\"}}"); until(link, "asked", "數字不對，在登入頁再按一次。"); tell(signin(A, "Claude", "claude.ai", "[27,64,81]", 8)); untilWaits(link, A); is(!look(link).has("asked"), "a new one takes the words away"); // 0.8 s here
        // Its time is over: gone, and no answer to it is sent.
        Thread.sleep(900); link.ask("cloud-allow", A + " 27", 1); none(said, 100, "answered too late"); is(waits(link).isEmpty(), "over");
        // The line broke: nothing waits, and on the next line asks is said again.
        tell(signin(B, "Claude", "claude.ai", "[27,64,81]", 300)); untilWaits(link, B); link.back(); is(waits(link).isEmpty(), "gone with the line"); calls.clear(); link.front(); next(calls, "again"); until(link, "up", true); tell(can); is(next(said, "asks again").equals("{\"do\":\"asks\"}"), "asks on the next line");
    }

    public static void main(String[] args) throws Exception {
        ServerSocket door = new ServerSocket(0, 9, InetAddress.getByName("127.0.0.1")); at = "127.0.0.1:" + door.getLocalPort(); Thread serving = new Thread(() -> serve(door)); serving.setDaemon(true); serving.start();
        File folder = Files.createTempDirectory("signin").toFile(); CloudLink.second = 100;
        CloudLink.Page page = new CloudLink.Page() { public void ask(int n, String request) { } public void changed() { } public void later(int n, String answer) { } };
        CloudLink link = new CloudLink(folder, at, page); link.front(); enrol = "{\"key\":\"" + KEY + "\",\"url\":\"http://" + at + "/mcp\"}";
        link.ask("cloud-on", RemoteGuard.AGREED, 1); until(link, "url", "http://" + at + "/mcp"); signIn(link);
        System.out.println("ok"); System.exit(0);
    }
}
