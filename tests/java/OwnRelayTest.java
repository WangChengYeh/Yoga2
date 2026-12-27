package io.github.wangchengyeh.yoga2;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** issue 2808: a relay on the person's own computer: the address that is typed and the pairing (OwnRelay.java), against the protocol's fixed answers and a relay made up here,
 *  and its place in the menu (CloudLink.java, with the dev version's OwnHost). Nobody's real host is called. */
public final class OwnRelayTest {
    static final String CODE = "ABCDEFGHJKMN", N = "n".repeat(43), M = "m".repeat(43), KEY = "k".repeat(22) + "." + "s".repeat(43);
    static final BlockingQueue<String> got = new LinkedBlockingQueue<>(), later = new LinkedBlockingQueue<>(); static volatile String knows = CODE, at, url; static volatile int hello = 200;
    static void is(boolean right, Object what) { if (!right) throw new AssertionError(String.valueOf(what)); }
    static String next(BlockingQueue<String> of, String what) throws Exception { String one = of.poll(10, TimeUnit.SECONDS); is(one != null, "nothing came: " + what); return one; }
    static String read(String words, boolean tests) { try { OwnRelay.Place p = OwnRelay.read(words, tests); return p.origin() + " " + p.code() + (p.odd() ? " odd" : ""); } catch (OwnRelay.NotTaken not) { return not.why.name(); } }
    static void reads(String words, String want) { is(read(words, false).equals(want), words + " → " + read(words, false)); }

    static void serve(ServerSocket door) {
        String[] first = {""};
        while (true) try { Socket s = door.accept(); new Thread(() -> { try (s) {
            DataInputStream in = new DataInputStream(s.getInputStream()); StringBuilder head = new StringBuilder(); while (head.indexOf("\r\n\r\n") < 0) head.append((char) in.readUnsignedByte());
            OutputStream to = s.getOutputStream(); String line = head.substring(0, head.indexOf("\r\n"));
            if (line.startsWith("GET")) {
                got.add("line " + head.toString().split("Bearer ")[1].split("\r\n")[0]); HostLineTest.yes(to, HostLineTest.accept(head.toString()));
                HostLineTest.say(to, 0x81, ("{\"state\":{\"now\":1,\"url\":\"" + url + "\",\"ais\":[]}}").getBytes(StandardCharsets.UTF_8)); while ((int) HostLineTest.heard(in)[0] == 0x81) { } return;
            }
            byte[] body = new byte[Integer.parseInt(head.toString().split("(?i)content-length: ")[1].split("\r\n")[0])]; in.readFully(body); String text = new String(body); got.add(text); JSONObject said = new JSONObject(text), answer = new JSONObject(); int status = 200; String more = "";
            if (line.contains("/pair/hello")) { first[0] = said.getString("nonce"); status = hello; answer.put("nonce", M).put("proof", OwnRelay.proof("relay", knows, "http://" + at, first[0], M)); if (hello == 302) more = "Location: http://" + at + "/api/remote/pair\r\n"; }
            else if (said.optString("nonce").equals(M) && said.optString("proof").equals(OwnRelay.proof("device", knows, "http://" + at, first[0], M))) answer.put("key", KEY).put("url", url);
            else status = 403;
            byte[] out = answer.toString().getBytes(); to.write(("HTTP/1.1 " + status + " X\r\n" + more + "Content-Length: " + out.length + "\r\nConnection: close\r\n\r\n").getBytes()); to.write(out); to.flush();
        } catch (Exception over) { /* hung up */ } }).start(); } catch (IOException closed) { return; }
    }

    public static void main(String[] args) throws Exception {
        is(OwnRelay.proof("relay", CODE, "https://a.app", N, M).equals("T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo"), "the protocol's fixed answer"); is(OwnRelay.proof("device", CODE, "https://a.app", N, M).equals("G5hR1Qi_omjS0TPwLENEMtTI0RB3E56nkNt9X0k2vys"), "the phone's");
        is(OwnRelay.shows("T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo", CODE, "https://a.app", N, M) && !OwnRelay.shows("T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo", CODE, "https://b.app", N, M), "of this address only"); is(OwnRelay.nonce().length() == 43 && !OwnRelay.nonce().equals(OwnRelay.nonce()), "nonce");
        reads("https://a.app ABCD-EFGH-JKMN", "https://a.app " + CODE); reads(" a.app abcd efgh jkmn\n", "https://a.app " + CODE); reads("https://My-Mac.ngrok-free.app/mcp " + CODE, "https://my-mac.ngrok-free.app " + CODE);
        reads("https://a.app:8443/ " + CODE, "https://a.app:8443 " + CODE); reads("https://a.app:443 " + CODE, "https://a.app " + CODE); reads("https://xn--pple-43d.com " + CODE, "https://xn--pple-43d.com " + CODE + " odd"); reads("https://\u0430pple.com " + CODE, "https://xn--pple-43d.com " + CODE + " odd");
        for (String[] bad : new String[][] {{"http://a.app", "HTTPS"}, {"https://192.168.1.5", "PUBLIC"}, {"https://[::1]", "PUBLIC"}, {"https://localhost", "PUBLIC"}, {"https://mac.local", "PUBLIC"}, {"https://u:p@a.app", "ADDRESS"}, {"https://a.app/?x=1", "ADDRESS"}, {"https://a.app#x", "ADDRESS"}, {"https://a.app/other", "ADDRESS"}, {"https://a.app:99999", "ADDRESS"}, {"", "ADDRESS"}, {"http://127.0.0.1:47810", "HTTPS"}}) reads(bad[0] + " " + CODE, bad[1]);
        reads("https://a.app ABCD", "CODE"); reads("https://a.app ABCDEFGHJKLM", "CODE"); is(read("http://127.0.0.1:47810 " + CODE, true).equals("http://127.0.0.1:47810 " + CODE), "a test's");

        ServerSocket door = new ServerSocket(0, 9, InetAddress.getByName("127.0.0.1")); at = "127.0.0.1:" + door.getLocalPort(); url = "http://" + at + "/mcp"; Thread serving = new Thread(() -> serve(door)); serving.setDaemon(true); serving.start();
        File folder = Files.createTempDirectory("own").toFile();
        CloudLink.Page page = new CloudLink.Page() { public void ask(int n, String request) { } public void changed() { } public void later(int n, String answer) { later.add(answer); } };
        CloudLink link = new CloudLink(folder, "", "127.0.0.1:1", page); link.front(); String typed = "http://" + at + " ABCD-EFGH-JKMN";
        JSONObject now = new JSONObject(link.ask("cloud-way", "own", 1)); is(now.getString("way").equals("own") && now.getJSONArray("ways").toString().equals("[\"relay\",\"own\",\"host\"]") && !now.getBoolean("on") && !now.getBoolean("paired"), now);
        now = new JSONObject(link.ask("cloud-on", RemoteGuard.AGREED, 1)); is(now.getBoolean("on"), now);
        // Not sent anywhere: a wrong word, and an address with letters that look like others, which is asked once more.
        is(new JSONObject(link.ask("cloud-pair", "https://a.app ABCD", 1)).getString("problem").startsWith("配對碼是 12 個字"), "short"); is(new JSONObject(link.ask("cloud-pair", "https://xn--pple-43d.com " + CODE, 1)).getString("problem").contains("xn--pple-43d.com"), "odd"); is(got.isEmpty(), "sent before it was looked at");
        // Not the person's computer: told nothing more. Not waiting; sent on elsewhere: not followed. Another address for the AI: not taken.
        knows = "ZZZZZZZZZZZZ"; is(link.ask("cloud-pair", typed, 2).equals("{\"later\":true}"), "later"); is(new JSONObject(next(later, "a stranger")).getString("problem").startsWith("這不是你那台電腦"), "a stranger"); is(got.size() == 1, "told more: " + got); knows = CODE;
        hello = 409; link.ask("cloud-pair", typed, 2); is(new JSONObject(next(later, "409")).getString("problem").startsWith("那台電腦現在沒有在等配對"), "409"); hello = 302; link.ask("cloud-pair", typed, 2); is(new JSONObject(next(later, "302")).getString("problem").startsWith("這個網址不是中轉站"), "302"); hello = 200; is(got.size() == 3, "followed: " + got);
        url = "https://elsewhere.example/mcp"; link.ask("cloud-pair", typed, 2); now = new JSONObject(next(later, "elsewhere")); is(!now.getBoolean("paired") && now.getString("problem").startsWith("沒有配對成"), now); url = "http://" + at + "/mcp"; is(got.stream().noneMatch(x -> x.contains(CODE) || x.contains("ABCD-EFGH")), "the code was sent"); got.clear();
        // Paired: on the line with its key, which stands with its address in one file and is there again the next time.
        link.ask("cloud-pair", typed, 2); now = new JSONObject(next(later, "paired")); is(now.getBoolean("paired") && !now.has("problem"), now); next(got, "hello"); next(got, "pair"); is(next(got, "the line").equals("line " + KEY), "its key"); CloudLinkTest.until(link, "url", url);
        Path kept = folder.toPath().resolve("own-test.key"); is(Files.readString(kept).equals("http://" + at + " " + KEY), Files.readString(kept)); is(!new File(folder, "cloud.way").exists(), "a test's choice is not kept"); link.back();
        CloudLink again = new CloudLink(folder, "", "127.0.0.1:1", page); again.front(); again.ask("cloud-way", "own", 1); is(CloudLinkTest.look(again).getBoolean("paired"), "the next time"); again.ask("cloud-on", RemoteGuard.AGREED, 1); is(next(got, "again").equals("line " + KEY), "again"); CloudLinkTest.until(again, "up", true);
        // Deleted: the address and the key.
        CloudLink.second = 100; again.ask("cloud-forget", null, 1); now = CloudLinkTest.until(again, "paired", false); is(now.getString("problem").startsWith("這支手機忘掉了") && !kept.toFile().exists(), now); /* this computer does not answer: the phone lets go and says where the rest is (#2898) */ again.ask("cloud-on", RemoteGuard.AGREED, 1); Thread.sleep(150); is(got.isEmpty(), "called without a key: " + got);
        System.out.println("ok"); System.exit(0);
    }
}
