package io.github.wangchengyeh.yoga2;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** issue 2808: the Android app's line to the relay (CloudLink.java), against a relay of the test's own that does what the real one may do to it. */
public final class CloudLinkTest {
    static final String KEY = "a".repeat(22) + "." + "b".repeat(43), NEXT = "c".repeat(22) + "." + "d".repeat(43), CALL = "{\"jsonrpc\":\"2.0\",\"id\":7,\"method\":\"tools/call\",\"params\":{\"name\":\"play\"}}";
    static final BlockingQueue<String> calls = new LinkedBlockingQueue<>(), said = new LinkedBlockingQueue<>(), asked = new LinkedBlockingQueue<>();
    static volatile OutputStream out; static volatile String enrol, at; static volatile int lineStatus = 101;
    static void is(boolean right, Object what) { if (!right) throw new AssertionError(String.valueOf(what)); }
    static String next(BlockingQueue<String> of, String what) throws Exception { String got = of.poll(10, TimeUnit.SECONDS); is(got != null, "nothing came: " + what); return got; }
    static void none(BlockingQueue<String> of, int ms, String what) throws Exception { String got = of.poll(ms, TimeUnit.MILLISECONDS); is(got == null, what + ": " + got); }
    static void tell(String text) throws Exception { HostLineTest.say(out, 0x81, text.getBytes(StandardCharsets.UTF_8)); }
    static void ask(String id, String more) throws Exception { tell("{\"id\":\"" + id + "\",\"method\":\"POST\",\"path\":\"/mcp\",\"headers\":{\"authorization\":\"secret\"},\"body\":" + JSONObject.quote(CALL) + more + "}"); }
    static String state(long now) { return "{\"state\":{\"now\":" + now + ",\"url\":\"http://" + at + "/mcp\",\"ais\":[\"Claude\"]}}"; }
    static JSONObject look(CloudLink link) throws Exception { return new JSONObject(link.ask("cloud-now", null, 1)); }
    static JSONObject until(CloudLink link, String name, Object value) throws Exception { JSONObject now = null; for (int i = 0; i < 500; i++) { now = look(link); if (value.equals(now.opt(name))) return now; Thread.sleep(20); } throw new AssertionError(name + " is not " + value + ": " + now); }

    static void serve(ServerSocket door) {
        while (true) try {
            Socket s = door.accept();
            new Thread(() -> { try (s) {
                DataInputStream in = new DataInputStream(s.getInputStream()); StringBuilder head = new StringBuilder(); while (head.indexOf("\r\n\r\n") < 0) head.append((char) in.readUnsignedByte());
                String first = head.substring(0, head.indexOf("\r\n")); OutputStream to = s.getOutputStream(); is(!head.toString().contains("ngrok"), "the owner's host's own header");
                if (first.startsWith("POST /api/remote/enrol")) {
                    int length = Integer.parseInt(head.toString().split("(?i)content-length: ")[1].split("\r\n")[0]); byte[] body = new byte[length]; in.readFully(body); calls.add("enrol " + new String(body));
                    byte[] answer = enrol.getBytes(); to.write(("HTTP/1.1 " + (enrol.length() == 3 ? enrol : "200") + " X\r\nContent-Length: " + answer.length + "\r\nConnection: close\r\n\r\n").getBytes()); to.write(answer); to.flush(); return;
                }
                calls.add("line " + head.toString().split("Bearer ")[1].split("\r\n")[0]);
                if (lineStatus != 101) { to.write(("HTTP/1.1 " + lineStatus + " No\r\n\r\n").getBytes()); return; }
                HostLineTest.yes(to, HostLineTest.accept(head.toString())); out = to; tell(state(1_000_000));
                while (true) { Object[] frame = HostLineTest.heard(in); if ((int) frame[0] == 0x81) said.add((String) frame[1]); else return; }
            } catch (Exception over) { /* hung up */ } }).start();
        } catch (IOException closed) { return; }
    }

    public static void main(String[] args) throws Exception {
        ServerSocket door = new ServerSocket(0, 9, InetAddress.getByName("127.0.0.1")); at = "127.0.0.1:" + door.getLocalPort(); Thread serving = new Thread(() -> serve(door)); serving.setDaemon(true); serving.start();
        File folder = Files.createTempDirectory("cloud").toFile(); int[] number = {0}; CloudLink.second = 100;
        CloudLink.Page page = new CloudLink.Page() {
            public void ask(int n, String request) { number[0] = n; asked.add(request); }
            public void changed() { }
            public void later(int n, String answer) { }
        };
        // Offered nowhere without an address.
        is(new CloudLink(folder, false, "", page).ask("cloud-on", "not agreed", 1).contains("\"ways\":[\"relay\",\"own\"]"), "the store's version: the relay and one's own, no host");
        is(!look(new CloudLink(folder, false, "", page)).getBoolean("test") && look(new CloudLink(folder, true, "", page)).getBoolean("test"), "a test version only where the app says so");
        CloudLink link = new CloudLink(folder, false, at, page); link.front();
        JSONObject now = look(link); is(now.getString("way").equals("relay") && now.getJSONArray("ways").toString().equals("[\"relay\",\"own\"]") && !now.getBoolean("on"), now);
        link.ask("cloud-look", null, 1); link.ask("cloud-on", "agreed-1", 1); none(calls, 100, "called before the person agreed");
        // The key: refused with the reason and off; one for another address is not taken; then a real one, and the line with it.
        enrol = "403"; link.ask("cloud-on", RemoteGuard.AGREED, 1); is(next(calls, "enrol").equals("enrol {\"name\":\"Android\"}"), "its name"); is(until(link, "on", false).getString("problem").startsWith("現在不收"), "why");
        enrol = "{\"key\":\"" + KEY + "\",\"url\":\"https://elsewhere.example/mcp\"}"; link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); until(link, "on", false); none(calls, 200, "a key for another address was used");
        enrol = "{\"key\":\"" + KEY + "\",\"url\":\"http://" + at + "/mcp\"}"; link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); is(next(calls, "the line").equals("line " + KEY), "its key");
        now = until(link, "url", "http://" + at + "/mcp"); is(now.getBoolean("up") && now.getBoolean("paired") && now.getJSONArray("ais").getString(0).equals("Claude"), now);
        // A question goes to the page without the password, marked as come through a relay; its answer back under its name; the same name is not done twice.
        ask("q1", ",\"expiresAt\":1020000"); JSONObject request = new JSONObject(next(asked, "the question")); is(request.getBoolean("relay") && !request.getJSONObject("headers").has("authorization") && request.getString("body").equals(CALL), request);
        link.answer(number[0], "{\"status\":200,\"type\":\"application/json\",\"body\":\"done\"}"); JSONObject answer = new JSONObject(next(said, "the answer")); is(answer.getString("id").equals("q1") && answer.getString("body").equals("done"), answer);
        ask("q1", ""); none(asked, 200, "done twice"); none(said, 100, "answered twice");
        // Too late by the relay's clock: a reason the AI can read out, not 503. What waits for no answer gets none.
        ask("q2", ",\"expiresAt\":999000"); answer = new JSONObject(next(said, "too late")); JSONObject body = new JSONObject(answer.getString("body")); is(answer.getInt("status") == 200 && body.getInt("id") == 7 && body.getJSONObject("result").getBoolean("isError") && body.toString().contains("too late"), answer); none(asked, 100, "done too late");
        tell("{\"id\":\"q3\",\"method\":\"GET\",\"path\":\"/mcp\",\"body\":\"{\\\"method\\\":\\\"notifications/x\\\"}\"}"); answer = new JSONObject(next(said, "a notice")); is(answer.getInt("status") == 202 && answer.getString("body").isEmpty(), answer);
        // The page does not know it yet: 503. It went away in the middle: may have been done. Nine at once: the ninth is told so.
        ask("q4", ""); next(asked, "q4"); link.answer(number[0], null); is(new JSONObject(next(said, "loading")).getInt("status") == 503, "loading");
        for (int i = 0; i < 9; i++) ask("m" + i, ""); for (int i = 0; i < 8; i++) next(asked, "m" + i); is(next(said, "busy").contains("busy"), "the ninth"); none(asked, 100, "more than eight at once");
        link.pageGone(); for (int i = 0; i < 8; i++) is(next(said, "gone").contains("may have been done"), "the page went away");
        // A new key is kept first, and only then the relay hears it.
        tell("{\"key\":\"" + NEXT + "\"}"); is(next(said, "has-key").equals("{\"do\":\"has-key\"}"), "has-key"); is(Files.readString(folder.toPath().resolve("relay-test.key")).equals(NEXT), "kept");
        tell("{\"code\":\"ABCD2345\",\"lasts\":300}"); is(until(link, "code", "ABCD2345").getInt("lasts") > 290, "the sign-in code");
        // Away from the screen it hangs up; back, it calls with the new key.
        link.back(); is(!look(link).getBoolean("up"), "away"); link.front(); is(next(calls, "again").equals("line " + NEXT), "the new key"); until(link, "up", true);
        // Another phone took over: off, not called again, the key stays.
        tell("{\"refused\":\"moved\"}"); now = until(link, "on", false); is(now.getString("problem").startsWith("另一支手機") && now.getBoolean("paired"), now); link.ask("cloud-look", null, 1); none(calls, 250, "fought for the line");
        link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "on again"); until(link, "up", true);
        // Deleted: the relay is told, the key is gone, and the next time there is a new one.
        link.ask("cloud-forget", null, 1); is(next(said, "forget").equals("{\"do\":\"forget\"}"), "forget"); now = look(link); is(now.getBoolean("leaving") && now.getBoolean("paired"), "the key stays till the relay says so"); ask("q9", ""); is(next(said, "meanwhile").contains("deleting"), "an AI meanwhile"); tell("{\"refused\":\"key\",\"forgotten\":true}"); now = until(link, "paired", false); is(!now.has("problem") && !now.getBoolean("leaving") && !now.getBoolean("on") && !now.getBoolean("paired") && !now.getBoolean("up"), now); is(!folder.toPath().resolve("relay-test.key").toFile().exists(), "the key's file");
        // Not reached (issue 2898): the key stays and it is said; pressed again with a network, though the way is off, it calls, tells the relay and is done.
        link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); next(calls, "line"); until(link, "up", true); link.ask("cloud-off", null, 1); lineStatus = 503; calls.clear(); said.clear();
        link.ask("cloud-forget", null, 1); next(calls, "calls to delete"); now = until(link, "leaving", false); is(now.getBoolean("paired") && now.getString("problem").startsWith("還沒刪掉"), now); calls.clear(); none(calls, 700, "goes on calling though off");
        lineStatus = 101; link.ask("cloud-forget", null, 1); next(calls, "calls again"); is(next(said, "told").equals("{\"do\":\"forget\"}"), "told on the new line"); tell("{\"refused\":\"key\",\"forgotten\":true}"); now = until(link, "paired", false); is(!now.has("problem") && !now.getBoolean("on"), now);
        // Unknown there already: nothing is left.
        link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); next(calls, "line"); until(link, "up", true); link.ask("cloud-off", null, 1); lineStatus = 401; link.ask("cloud-forget", null, 1); next(calls, "line"); now = until(link, "paired", false); is(!now.has("problem"), now); lineStatus = 101;
        // A key that is no good, as a word and as 401: forgotten, off, not tried again.
        link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); next(calls, "line"); until(link, "up", true); tell("{\"refused\":\"key\"}"); now = until(link, "on", false); is(!now.getBoolean("paired") && now.getString("problem").startsWith("這個連線不能用了"), now);
        lineStatus = 401; link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); next(calls, "line"); until(link, "paired", false); none(calls, 250, "tried again");
        // Broken for another reason: called again by itself.
        lineStatus = 503; link.ask("cloud-on", RemoteGuard.AGREED, 1); next(calls, "enrol"); next(calls, "line"); lineStatus = 101; is(next(calls, "again").startsWith("line "), "called again"); until(link, "up", true);
        link.ask("cloud-off", null, 1); is(!look(link).getBoolean("up"), "off"); none(calls, 100, "off is off");
        System.out.println("ok"); System.exit(0);
    }
}
