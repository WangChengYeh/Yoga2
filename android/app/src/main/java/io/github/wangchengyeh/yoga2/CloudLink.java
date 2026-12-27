package io.github.wangchengyeh.yoga2;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 「讓雲端的 AI 操作」 (issues 2297, 2808, docs/REMOTE.md), the same as the iPhone's CloudLink.swift: the phone calls out and stays on the line, so an AI in the cloud can
 *  work the app through it. Off until the person turns it on. This side has the switch, the key and the line; what a question means is the page's. Only while the app is in
 *  front. No log. Through one of three places, one at a time, each with a switch and a key of its own, and the key goes to no other address:
 *    relay  the developer's relay on Cloudflare (the repository MCPTunnelKit): for everybody; this copy of the app gets its key there by itself
 *    own    a relay the person installed on a computer of their own, whose address and pairing code they paste (OwnRelay)
 *    host   the owner's own host: of no use without a pairing code made on the host's Mac. Only in the dev version (OwnHost) */
final class CloudLink {
    /** Android's page: a question of an AI's with a number below 0 (RemoteBridge's own are above), 「something changed」, and an answer that was waited for. */
    interface Page { void ask(int number, String request); void changed(); void later(int number, String answer); }
    /** The relay's address: empty until it is open to everybody, and then no version offers it. */
    private static final String RELAY = "https://relay.yoga3dcity.workers.dev";
    private static final int TOGETHER = 8, REMEMBERED = 200;
    private static final long QUESTION = 30; // seconds
    private static final int[] AGAIN = {1, 2, 5, 10, 30}; // seconds
    /** Milliseconds; shorter in a test only. */
    static int second = 1000;

    /** One of the three places: its address, its switch and its key. relay: the relay's rules hold there, the developer's or one's own. offered: this version has it. */
    private static final class Way {
        final String name; final boolean own, relay, offered; final File wish, keyFile; String base, key;
        // A test's place on this phone's own 127.0.0.1 (adb reverse) has a switch and a key of its own: the real key never goes to it.
        Way(File folder, String name, String real, String test) {
            this.name = name; own = false; relay = "relay".equals(name); base = test.isEmpty() ? real : "http://" + test; offered = !base.isEmpty();
            String file = (relay ? "relay" : "cloud") + (test.isEmpty() ? "" : "-test"); wish = new File(folder, file + ".on." + RemoteGuard.AGREED); keyFile = new File(folder, file + ".key");
            String had = read(keyFile); if (isKey(had)) key = had;
        }
        /** One's own relay: its address is what the person gave, and stands in one file with the key that is for it alone. */
        Way(File folder, boolean offered, boolean test) {
            name = "own"; own = relay = true; this.offered = offered; base = "";
            String file = "own" + (test ? "-test" : ""); wish = new File(folder, file + ".on." + RemoteGuard.AGREED); keyFile = new File(folder, file + ".key");
            String[] had = read(keyFile).split(" "); if (had.length == 2 && isKey(had[1])) { base = had[0]; key = had[1]; }
        }
        boolean on() { return wish.exists(); }
        void off() { wish.delete(); }
        /** false: it could not be written, and the one before stays. */
        boolean keep(String given) { if (!write(keyFile, own ? base + " " + given : given)) return false; key = given; return true; }
        void forget() { keyFile.delete(); key = null; if (own) base = ""; }
        String mcp() { return base + "/mcp"; }
        String lost() { return own ? "這個連線不能用了，要再貼一次電腦上顯示的網址和配對碼。" : relay ? "這個連線不能用了。再打開一次，會給一把新的 key，AI 要重新登入。" : "這支手機的配對取消了，要再配對一次。"; }
    }
    /** An AI's question while the page has it: the relay's name for it and its words. */
    private record Question(String id, String body) { }

    private final Way relay, own, host; private final File picked; private final boolean test; private final Page page;
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor(work -> { Thread t = new Thread(work, "yoga2-cloud"); t.setDaemon(true); return t; });
    // All under this object's lock.
    private Way way; private HostLine line; private boolean front, up, enrolling; private int tries, numbers; private ScheduledFuture<?> again;
    /** 「刪掉這個連線」 is under way: this phone keeps its key till the relay says that all is gone (#2898). undeleted: it did not say so. */
    private boolean leaving, toldToForget, undeleted; private ScheduledFuture<?> patience;
    private String problem, code, odd, url = ""; private long codeUntil; private JSONArray ais = new JSONArray();
    private final Map<Integer, Question> questions = new HashMap<>();
    /** What was asked by its name at the relay, the last of them: the same one is never done twice. The relay's clock when it said it, and this phone's then (which nobody sets). */
    private final Set<String> had = new LinkedHashSet<>(); private long theirs = -1, theirsAt;

    CloudLink(File folder, String testHost, String testRelay, Page page) {
        this.page = page; relay = new Way(folder, "relay", RELAY, testRelay); host = new Way(folder, "host", OwnHost.AT, testHost);
        test = !testHost.isEmpty() || !testRelay.isEmpty(); own = new Way(folder, !RELAY.isEmpty() || !OwnHost.AT.isEmpty(), test); /* to everybody together with the developer's */ picked = new File(folder, "cloud.way");
        String kept = read(picked);
        // A test means the one it names. Whoever used the host before there was a choice stays with it.
        way = !testRelay.isEmpty() ? relay : !testHost.isEmpty() ? host : relay.offered && relay.name.equals(kept) ? relay : own.offered && own.name.equals(kept) ? own : host.offered && (host.name.equals(kept) || host.key != null || !relay.offered) ? host : relay;
    }
    private static boolean isKey(String text) { return text != null && text.matches("[!-~]{16,200}"); }

    /** What the menu asks: → the state as JSON; {"later":true} when the answer comes by page.later(number, …). */
    synchronized String ask(String what, String typed, int number) {
        if (!way.offered) return "{\"offered\":false}";
        switch (what) {
            case "cloud-on": if (RemoteGuard.AGREED.equals(typed) && write(way.wish, "")) { problem = null; undeleted = false; tries = 0; open(); } break;
            case "cloud-way": choose("relay".equals(typed) ? relay : "own".equals(typed) ? own : "host".equals(typed) ? host : way); break;
            case "cloud-forget": forget(); break;
            case "cloud-off": way.off(); if (!leaving) hangUp(); problem = code = null; break;
            case "cloud-pair": if (way.own) { if (!pairOwn(typed == null ? "" : typed, number)) break; return "{\"later\":true}"; } if (way.relay) break; pair(typed == null ? "" : typed, number); return "{\"later\":true}";
            case "cloud-code": code = null; send(say("do", "code")); break;
            case "cloud-new-key": code = null; if (up) send(say("do", "new-key")); else problem = "連上主機才能換 key。"; break;
            case "cloud-now": break; // after `changed`: asking the host here would change it again, without an end
            default: if (up) send(say("do", "state")); else if (line == null) open(); // the menu opened: tried now, not at its next turn
        }
        return state();
    }
    private String state() {
        JSONArray ways = new JSONArray(); for (Way one : new Way[] {relay, own, host}) if (one.offered) ways.put(one.name);
        JSONObject now = say("offered", true, "way", way.name, "ways", ways, "on", way.on(), "paired", way.key != null, "up", up, "ais", ais, "url", url, "problem", undeleted ? "還沒刪掉：連不到中轉站。連上網路，再按一次「刪掉這個連線」。" : problem, "leaving", leaving);
        long left = codeUntil - System.currentTimeMillis();
        return (code != null && left > 0 ? put(now, "code", code, "lasts", left / 1000) : now).toString();
    }
    /** The one before is off first; to open the other is the person's own press. */
    private void choose(Way to) {
        if (to == way || !to.offered || leaving) return;
        way.off(); hangUp(); clear(); problem = null; undeleted = false; way = to; if (!test) write(picked, to.name);
    }
    /** The relay forgets this phone whole; it says so, and only then the phone drops its key (refused): without the key nobody could ask for it again. Off or away from the line it calls for this alone. */
    private void forget() {
        if (leaving) return;
        undeleted = false; problem = code = null;
        if (way.key == null) { way.off(); hangUp(); way.forget(); clear(); return; } // it never had anything there
        leaving = true; toldToForget = false; patience = clock.schedule(this::notForgotten, 10L * second, TimeUnit.MILLISECONDS);
        if (up) tellToForget(); else { if (again != null) again.cancel(false); tries = 0; call(); }
    }
    private void tellToForget() { toldToForget = true; send(say("do", "forget")); }
    private void forgotten() { leaving = false; if (patience != null) patience.cancel(false); patience = null; }
    private synchronized void notForgotten() {
        if (!leaving) return;
        forgotten(); clear();
        // One's own relay may be gone with its computer: this phone lets go of it, and says where the rest is.
        if (way.own) { hangUp(); way.forget(); problem = "這支手機忘掉了，但連不到你的電腦。電腦上的要在那裡的頁面刪掉。"; } else { undeleted = true; if (!way.on()) hangUp(); }
        page.changed();
    }
    private void clear() { code = null; ais = new JSONArray(); url = ""; }

    /** What was asked of the place itself: the status it answered with (0: not reached) and what it said. */
    private record Said(int status, JSONObject words) { }
    private static Said post(Way to, String path, JSONObject what) {
        int status = 0; JSONObject words = new JSONObject();
        try {
            HttpURLConnection call = (HttpURLConnection) new URL(to.base + path).openConnection();
            call.setConnectTimeout(20_000); call.setReadTimeout(20_000); call.setInstanceFollowRedirects(false); call.setUseCaches(false); call.setRequestMethod("POST"); call.setDoOutput(true);
            call.setRequestProperty("Content-Type", "application/json"); if (!to.relay) call.setRequestProperty("ngrok-skip-browser-warning", "1");
            call.getOutputStream().write(what.toString().getBytes(StandardCharsets.UTF_8));
            status = call.getResponseCode();
            if (status == 200) try (InputStream in = call.getInputStream()) { words = new JSONObject(AppHead.text(in)); }
            call.disconnect();
        } catch (IOException | JSONException gone) { /* the one who asked says it */ }
        return new Said(status, words);
    }
    private void pair(String typed, int number) {
        new Thread(() -> paired(post(host, "/api/remote/pair", say("code", typed.substring(0, Math.min(16, typed.length())))), number), "yoga2-cloud-pair").start();
    }
    private synchronized void paired(Said said, int number) {
        String given = said.words().optString("key"); int status = said.status();
        if (status == 200 && isKey(given)) { if (!host.keep(given)) host.key = given; if (way == host) { problem = null; tries = 0; hangUp(); call(); } }
        else problem = status == 403 ? "配對碼不對，或過期了。配對碼是 Mac 產生的，不是登入碼；請在 Mac 上再產生一個。" : status == 429 ? "試太多次了，一小時後再試。" : status == 404 ? "主機沒有開這個功能。" : "連不到主機。";
        page.later(number, state());
    }
    /** The address and the twelve letters, as the computer shows them. → false: not even tried, and the menu says why. */
    private boolean pairOwn(String typed, int number) {
        OwnRelay.Place place;
        try { place = OwnRelay.read(typed, test); } catch (OwnRelay.NotTaken not) {
            problem = switch (not.why) { case HTTPS -> "網址要是 https 開頭的。"; case PUBLIC -> "這是家裡的網址，雲端的 AI 連不到。請貼電腦上顯示的那一個。"; case CODE -> "配對碼是 12 個字，接在網址後面。請把電腦上顯示的整串貼上。"; case ADDRESS -> "看不懂這個網址，請把電腦上顯示的整串貼上。"; };
            return false;
        }
        if (place.odd() && !place.origin().equals(odd)) { odd = place.origin(); problem = "網址裡有看起來像別的字的字：{0}。確定是你電腦上顯示的，就再按一次「連上」。".replace("{0}", place.host()); return false; }
        new Thread(() -> pairedOwn(place, OwnRelay.pair(place, "Android"), number), "yoga2-cloud-pair").start();
        return true;
    }
    private synchronized void pairedOwn(OwnRelay.Place place, OwnRelay.Paired said, int number) {
        if (way == own) {
            if (said.key() == null) problem = said.why();
            else { hangUp(); clear(); own.base = place.origin(); if (!own.keep(said.key())) own.key = said.key(); odd = problem = null; tries = 0; call(); }
        }
        page.later(number, state());
    }
    /** The relay gives this copy of the app a key of its own: nothing to type, no account. */
    private void enrol() {
        if (enrolling || relay.key != null) return; enrolling = true;
        new Thread(() -> enrolled(post(relay, "/api/remote/enrol", say("name", "Android"))), "yoga2-cloud-enrol").start();
    }
    private synchronized void enrolled(Said said) {
        enrolling = false; if (way != relay || !relay.on()) return;
        String given = said.words().optString("key"); int status = said.status();
        // The address for the AI is the relay's own: another one is not taken.
        if (status == 200 && given.matches("[\\w-]{22}\\.[\\w-]{43}") && relay.mcp().equals(said.words().optString("url"))) { if (!relay.keep(given)) relay.key = given; problem = null; tries = 0; call(); }
        else { problem = status == 403 ? "現在不收新的連線，晚一點再試。" : status == 429 ? "試太多次了，一小時後再試。" : "連不到中轉站，請看網路，再打開一次。"; relay.off(); }
        page.changed();
    }

    // ---- the line

    private void open() { if (!way.on()) return; if (way.key != null) call(); else if (way == relay) enrol(); }
    private void call() {
        if (!way.on() && !leaving || !front || way.key == null) return;
        if (again != null) again.cancel(false);
        drop();
        HostLine mine = line = new HostLine(way.base, HostLine.QUIET, way.relay); String with = way.key;
        new Thread(() -> gone(mine.run("/api/remote/phone", with, text -> heard(text, mine)), mine), "yoga2-cloud-line").start();
    }
    private synchronized void heard(String text, HostLine from) {
        if (line != from) return;
        JSONObject said;
        try { said = new JSONObject(text); } catch (JSONException not) { return; }
        if (said.has("refused")) { refused(said); return; }
        up = true; tries = 0; problem = null; if (leaving && !toldToForget) tellToForget();
        if (said.has("id")) { question(said); return; }
        if (isKey(said.optString("key")) && way.keep(said.optString("key"))) send(say("do", "has-key")); // kept, and only then the old one may end
        if (said.has("code")) { code = said.optString("code"); codeUntil = System.currentTimeMillis() + said.optLong("lasts", 300) * 1000; }
        JSONObject now = said.optJSONObject("state");
        if (now != null) {
            if (now.has("now")) { theirs = now.optLong("now"); theirsAt = passed(); }
            ais = now.optJSONArray("ais"); if (ais == null) ais = new JSONArray(); url = now.optString("url");
            if (way.relay && !url.equals(way.mcp())) { way.off(); hangUp(); clear(); problem = "中轉站的網址不對，已經關掉。"; }
        }
        page.changed();
    }
    /** Not called again: two phones with one key took the line from each other for ever (#2808). */
    private void refused(JSONObject said) {
        boolean asked = leaving; forgotten(); hangUp(); clear();
        if ("moved".equals(said.optString("refused"))) { way.off(); problem = "另一支手機接手了，這裡關掉了。"; }
        else { way.forget(); problem = said.has("forgotten") || asked ? null : way.lost(); if (way.relay) way.off(); }
        page.changed();
    }
    /** The line broke: called again, each time a little later; not when the host says the key is no good. */
    private synchronized void gone(int status, HostLine from) {
        if (line != from) return;
        drop();
        if (status == 401) { boolean asked = leaving; forgotten(); way.forget(); problem = asked ? null : way.lost(); /* unknown there: nothing of it is left */ if (way.relay) way.off(); page.changed(); return; }
        if (!way.on() && !leaving) { page.changed(); return; }
        toldToForget = false; problem = way.relay ? "中轉站連不到，會自己再試。" : status == 404 ? "主機沒有開這個功能。" : "主機連不到，會自己再試。"; page.changed();
        if (front) again = clock.schedule(this::callAgain, (long) AGAIN[Math.min(tries++, AGAIN.length - 1)] * second, TimeUnit.MILLISECONDS);
    }
    private synchronized void callAgain() { if (line == null) call(); }
    private void drop() {
        HostLine was = line; line = null; up = false;
        if (was != null) new Thread(was::close, "yoga2-cloud-close").start();
        questions.clear();
    }
    private void hangUp() { if (again != null) again.cancel(false); again = null; drop(); }
    private void send(JSONObject what) {
        HostLine to = line; if (to == null) return;
        String text = what.toString(); clock.execute(() -> { try { to.send(text); } catch (IOException broken) { to.close(); } });
    }
    /** Milliseconds of this phone's own, which no clock setting changes. */
    private static long passed() { return System.nanoTime() / 1_000_000; }

    // ---- what goes over it

    /** A question of an AI's, to the page. Only MCP comes this way. What is not done is said with its reason: 503 alone tells the AI to ask again and again. */
    private void question(JSONObject said) {
        String id = said.optString("id"), body = said.optString("body");
        if (!had.add(id)) return;
        if (had.size() > REMEMBERED) { Iterator<String> oldest = had.iterator(); oldest.next(); oldest.remove(); }
        if (!"/mcp".equals(said.optString("path")) || !"POST".equals(said.optString("method")) || body.getBytes(StandardCharsets.UTF_8).length > RemoteGuard.BODY_MOST) { no(id, body, "This app does not take such a request."); return; }
        if (leaving) { no(id, body, "The person is deleting this connection."); return; }
        if (theirs >= 0 && said.has("expiresAt") && theirs + passed() - theirsAt > said.optLong("expiresAt")) { no(id, body, "This came too late and was not done. Ask again if it is still wanted."); return; }
        if (!way.on()) { no(id, body, "The person has turned off “Let an AI in the cloud operate the app”."); return; }
        if (questions.size() >= TOGETHER) { no(id, body, "The app is busy with other requests; this one was not done. Try again in a few seconds."); return; }
        int number = --numbers; questions.put(number, new Question(id, body));
        JSONObject headers = said.optJSONObject("headers"); if (headers != null) headers.remove("authorization");
        clock.schedule(() -> late(number), QUESTION, TimeUnit.SECONDS);
        page.ask(number, say("method", "POST", "path", "/mcp", "headers", headers == null ? new JSONObject() : headers, "body", body, "relay", true).toString());
    }
    /** Not answered in time: nothing is said, and the relay tells the AI that it may have been done. An error here, and the AI would do it twice. */
    private synchronized void late(int number) { questions.remove(number); }
    /** The page's answer to it; null: the page does not know it yet. */
    synchronized void answer(int number, String text) {
        Question asked = questions.remove(number); if (asked == null) return;
        try { JSONObject had = new JSONObject(text == null ? "" : text); send(say("id", asked.id(), "status", had.getInt("status"), "type", had.optString("type", "application/json"), "body", had.getString("body"))); }
        catch (JSONException not) { send(say("id", asked.id(), "status", 503, "type", "application/json", "body", "{\"error\":\"the app is loading; ask again in a few seconds\"}")); }
    }
    /** Another page: what the one before was asked had begun, and gets no answer from it. */
    synchronized void pageGone() { for (Question asked : questions.values()) no(asked.id(), asked.body(), "The app went to another page; this may have been done already. Look with get_state first."); questions.clear(); }

    /** A reason as MCP has it (web-line.js refusal): a tool's own answer, marked as an error, which the AI reads to its person; an error for anything else; nothing for what
     *  waits for no answer. */
    private void no(String id, String body, String why) {
        JSONObject asked; try { asked = new JSONObject(body); } catch (JSONException not) { asked = null; }
        if (asked != null && asked.isNull("id")) { send(say("id", id, "status", 202, "type", "application/json", "body", "")); return; }
        JSONObject answer = say("jsonrpc", "2.0", "id", asked == null ? JSONObject.NULL : asked.opt("id"));
        if (asked != null && "tools/call".equals(asked.optString("method"))) {
            JSONObject given = asked.optJSONObject("params"), meta = given == null ? null : given.optJSONObject("_meta");
            put(answer, "result", say("content", new JSONArray().put(say("type", "text", "text", why)), "isError", true, "resultType", meta != null && meta.has("io.modelcontextprotocol/protocolVersion") ? "complete" : null));
        } else put(answer, "error", say("code", -32000, "message", why));
        send(say("id", id, "status", 200, "type", "application/json", "body", answer.toString()));
    }

    synchronized void front() { front = true; if (line == null) { tries = 0; call(); } }
    synchronized void back() { front = false; hangUp(); }

    /** What the file says; 「」: there is none. */
    private static String read(File file) { try (InputStream in = new FileInputStream(file)) { return AppHead.text(in); } catch (IOException none) { return ""; } }
    private static boolean write(File file, String text) { try { Files.write(file.toPath(), text.getBytes(StandardCharsets.UTF_8)); return true; } catch (IOException full) { return false; } }
    private static JSONObject say(Object... pairs) { return put(new JSONObject(), pairs); }
    private static JSONObject put(JSONObject to, Object... pairs) {
        try { for (int i = 0; i < pairs.length; i += 2) if (pairs[i + 1] != null) to.put((String) pairs[i], pairs[i + 1]); } catch (JSONException never) { /* the names are ours */ }
        return to;
    }
}
