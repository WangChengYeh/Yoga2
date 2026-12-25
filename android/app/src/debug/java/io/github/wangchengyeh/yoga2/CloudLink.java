package io.github.wangchengyeh.yoga2;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 「讓雲端的 AI 操作」 and 「用我的 Mac 當 AI」 (issues 2297, 2338, docs/REMOTE.md), the same as the iPhone's CloudLink.swift: the phone calls the owner's host and stays on the
 *  line. Off until the owner turns it on, and of no use without a pairing code made on the host's Mac. This side has the switch, the key and the line; what a
 *  question means is the page's. Only while the app is in front, and only in the dev version: the store's has the empty one (src/release). No log. */
final class CloudLink {
    /** Android's page: a question of an AI's with a number below 0 (RemoteBridge's own are above), 「something changed」, and an answer that was waited for. */
    interface Page { void ask(int number, String request); void changed(); void later(int number, String answer); }
    /** The host's one address that never changes (report-server/README.md). */
    private static final String HOST = "https://clad-unreached-thrill.ngrok-free.dev";
    private static final int TOGETHER = 8, ASK_MOST = 1_200_000;
    private static final long ANSWER = 23, QUESTION = 30; // seconds
    private static final int[] AGAIN = {1, 2, 5, 10, 30};
    private final String base; private final File wish, keyFile; private final Page page;
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor(work -> { Thread t = new Thread(work, "yoga2-cloud"); t.setDaemon(true); return t; });
    // All under this object's lock.
    private HostLine line; private boolean front, up; private int tries, numbers; private ScheduledFuture<?> again;
    private String key, problem, code, url = ""; private long codeUntil; private JSONArray ais = new JSONArray(); private Boolean mac;
    private final Map<String, Integer> asks = new HashMap<>();       // what the person said, on its way to the Mac and back → the page's number for it
    private final Map<Integer, String> questions = new HashMap<>();  // an AI's question in the page → the host's name for it

    CloudLink(File folder, String test, Page page) {
        // A test's host on this phone's own 127.0.0.1 (adb reverse) has a switch and a key of its own: the real key never goes to it.
        String name = test.isEmpty() ? "cloud" : "cloud-test"; base = test.isEmpty() ? HOST : "http://" + test;
        this.page = page; wish = new File(folder, name + ".on." + RemoteGuard.AGREED); keyFile = new File(folder, name + ".key");
        try { String had = new String(Files.readAllBytes(keyFile.toPath()), StandardCharsets.UTF_8); if (isKey(had)) key = had; } catch (IOException none) { /* never paired */ }
    }
    private static boolean isKey(String text) { return text != null && text.matches("[!-~]{16,200}"); }

    /** What the menu asks: → the state as JSON; {"later":true} when the answer comes by page.later(number, …). */
    synchronized String ask(String what, String typed, int number) {
        switch (what) {
            case "cloud-on": if (RemoteGuard.AGREED.equals(typed) && write(wish, "")) { problem = null; tries = 0; call(); } break;
            case "cloud-off": wish.delete(); hangUp(); problem = code = null; break;
            case "cloud-pair": pair(typed == null ? "" : typed, number); return "{\"later\":true}";
            case "cloud-code": code = null; send(say("do", "code")); break;
            case "cloud-new-key": code = null; if (up) send(say("do", "new-key")); else problem = "連上主機才能換 key。"; break;
            case "cloud-ask": return askMac(typed == null ? "" : typed, number);
            case "cloud-now": break; // after `changed`: asking the host here would change it again, without an end
            default: if (up) send(say("do", "state")); else if (line == null) call(); // the menu opened: tried now, not at its next turn
        }
        return state();
    }
    private boolean on() { return wish.exists(); }
    private String state() {
        JSONObject now = say("offered", true, "on", on(), "paired", key != null, "up", up, "ais", ais, "url", url, "mac", mac, "problem", problem);
        long left = codeUntil - System.currentTimeMillis();
        return (code != null && left > 0 ? put(now, "code", code, "lasts", left / 1000) : now).toString();
    }

    private void pair(String typed, int number) {
        new Thread(() -> {
            int status = 0; String given = null;
            try {
                HttpURLConnection to = (HttpURLConnection) new URL(base + "/api/remote/pair").openConnection();
                to.setConnectTimeout(20_000); to.setReadTimeout(20_000); to.setInstanceFollowRedirects(false); to.setUseCaches(false); to.setRequestMethod("POST"); to.setDoOutput(true);
                to.setRequestProperty("Content-Type", "application/json"); to.setRequestProperty("ngrok-skip-browser-warning", "1");
                to.getOutputStream().write(say("code", typed.substring(0, Math.min(16, typed.length()))).toString().getBytes(StandardCharsets.UTF_8));
                status = to.getResponseCode();
                if (status == 200) try (InputStream in = to.getInputStream()) { given = new JSONObject(AppHead.text(in)).optString("key"); }
                to.disconnect();
            } catch (IOException | JSONException gone) { /* said below */ }
            paired(status, given, number);
        }, "yoga2-cloud-pair").start();
    }
    private synchronized void paired(int status, String given, int number) {
        if (status == 200 && isKey(given)) { keep(given); problem = null; tries = 0; hangUp(); call(); }
        else problem = status == 403 ? "配對碼不對，或過期了。配對碼是 Mac 產生的，不是登入碼；請在 Mac 上再產生一個。" : status == 429 ? "試太多次了，一小時後再試。" : status == 404 ? "主機沒有開這個功能。" : "連不到主機。";
        page.later(number, state());
    }

    // ---- the line

    private void call() {
        if (!on() || !front || key == null) return;
        if (again != null) again.cancel(false);
        drop();
        HostLine mine = line = new HostLine(base, HostLine.QUIET); String with = key;
        new Thread(() -> gone(mine.run("/api/remote/phone", with, text -> heard(text, mine)), mine), "yoga2-cloud-line").start();
    }
    private synchronized void heard(String text, HostLine from) {
        if (line != from) return;
        JSONObject said;
        try { said = new JSONObject(text); } catch (JSONException not) { return; }
        up = true; tries = 0; problem = null;
        if (said.has("id")) { question(said); return; }
        if (isKey(said.optString("key"))) keep(said.optString("key"));
        if (said.has("code")) { code = said.optString("code"); codeUntil = System.currentTimeMillis() + said.optLong("lasts", 300) * 1000; }
        JSONObject now = said.optJSONObject("state");
        if (now != null) { ais = now.optJSONArray("ais"); if (ais == null) ais = new JSONArray(); url = now.optString("url"); mac = now.has("mac") ? (Boolean) now.optBoolean("mac") : null; }
        if (said.has("asked")) { Integer number = asks.remove(said.optString("asked")); if (number != null) page.later(number, text); return; }
        page.changed();
    }
    /** The line broke: called again, each time a little later; not when the host says the key is no good. */
    private synchronized void gone(int status, HostLine from) {
        if (line != from) return;
        drop();
        if (status == 401) { keyFile.delete(); key = null; problem = "這支手機的配對取消了，要再配對一次。"; page.changed(); return; }
        problem = status == 404 ? "主機沒有開這個功能。" : "主機連不到，會自己再試。"; page.changed();
        if (on() && front) again = clock.schedule(this::callAgain, AGAIN[Math.min(tries++, AGAIN.length - 1)], TimeUnit.SECONDS);
    }
    private synchronized void callAgain() { if (line == null) call(); }
    private void drop() {
        HostLine was = line; line = null; up = false;
        if (was != null) new Thread(was::close, "yoga2-cloud-close").start();
        for (int number : asks.values()) page.later(number, "{\"failed\":\"away\"}");
        asks.clear(); questions.clear();
    }
    private void hangUp() { if (again != null) again.cancel(false); again = null; drop(); }
    private void send(JSONObject what) {
        HostLine to = line; if (to == null) return;
        String text = what.toString(); clock.execute(() -> { try { to.send(text); } catch (IOException broken) { to.close(); } });
    }

    // ---- what goes over it

    /** What the person said, to the LLM on the owner's Mac: the page's JSON goes as it is, and the answer comes back by its number. The page has the switch and
     *  asked for the consent; this only goes where the line goes, to the host this phone is paired with. */
    private String askMac(String typed, int number) {
        JSONObject asked = null;
        if (up && typed.length() <= ASK_MOST) try { asked = new JSONObject(typed); } catch (JSONException not) { /* away */ }
        if (asked == null) return "{\"failed\":\"away\"}";
        String id = UUID.randomUUID().toString(); asks.put(id, number); send(put(asked, "do", "ask", "ask", id));
        clock.schedule(() -> late(id), ANSWER, TimeUnit.SECONDS);
        return "{\"later\":true}";
    }
    private synchronized void late(String id) { Integer number = asks.remove(id); if (number != null) page.later(number, "{\"failed\":\"slow\"}"); }

    /** A question of an AI's, to the page. Only MCP comes this way. */
    private void question(JSONObject said) {
        String id = said.optString("id"), body = said.optString("body");
        if (!"/mcp".equals(said.optString("path")) || !"POST".equals(said.optString("method")) || body.getBytes(StandardCharsets.UTF_8).length > RemoteGuard.BODY_MOST || questions.size() >= TOGETHER) { loading(id); return; }
        int number = --numbers; questions.put(number, id);
        JSONObject headers = said.optJSONObject("headers"); if (headers != null) headers.remove("authorization");
        clock.schedule(() -> answer(number, null), QUESTION, TimeUnit.SECONDS);
        page.ask(number, say("method", "POST", "path", "/mcp", "headers", headers == null ? new JSONObject() : headers, "body", body).toString());
    }
    /** The page's answer to it; null: the page does not know it yet, or was too late. */
    synchronized void answer(int number, String text) {
        String id = questions.remove(number); if (id == null) return;
        try { JSONObject had = new JSONObject(text == null ? "" : text); send(say("id", id, "status", had.getInt("status"), "type", had.optString("type", "application/json"), "body", had.getString("body"))); }
        catch (JSONException not) { loading(id); }
    }
    private void loading(String id) { send(say("id", id, "status", 503, "type", "application/json", "body", "{\"error\":\"the app is loading; ask again in a few seconds\"}")); }
    /** Another page: what the one before was asked gets no answer from it. */
    synchronized void pageGone() { for (String id : questions.values()) loading(id); questions.clear(); asks.clear(); }

    synchronized void front() { front = true; if (line == null) { tries = 0; call(); } }
    synchronized void back() { front = false; hangUp(); }

    private void keep(String given) { key = given; write(keyFile, given); }
    private static boolean write(File file, String text) { try { Files.write(file.toPath(), text.getBytes(StandardCharsets.UTF_8)); return true; } catch (IOException full) { return false; } }
    private static JSONObject say(Object... pairs) { return put(new JSONObject(), pairs); }
    private static JSONObject put(JSONObject to, Object... pairs) {
        try { for (int i = 0; i < pairs.length; i += 2) if (pairs[i + 1] != null) to.put((String) pairs[i], pairs[i + 1]); } catch (JSONException never) { /* the names are ours */ }
        return to;
    }
}
