package io.github.wangchengyeh.yoga2;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.IDN;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONException;
import org.json.JSONObject;

/** A relay the person installed on a computer of their own (issue 2808), the same as the iPhone's OwnRelay.swift; the protocol: MCPTunnelKit docs/PROTOCOL.md, 1. Its page shows
 *  an address and a pairing code of twelve letters. The code is never sent: each side proves that it knows it, the relay first, and an address that does not is told nothing more.
 *  No log. */
final class OwnRelay {
    /** odd: letters that look like others may be in it (xn--): it is shown as it is, and asked once more. */
    record Place(String origin, String host, boolean odd, String code) { }
    enum Wrong { ADDRESS, HTTPS, PUBLIC, CODE }
    static final class NotTaken extends Exception { final Wrong why; NotTaken(Wrong why) { super(why.name()); this.why = why; } }
    /** key, or why there is none, in words. */
    record Paired(String key, String why) { }

    private static final Pattern BARE = Pattern.compile("[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)+/?"), WHOLE = Pattern.compile("([A-Za-z][A-Za-z0-9+.-]*)://([^/?#]*)([^?#]*)([?#].*)?"), AT = Pattern.compile("(.*?)(?::([0-9]{1,5}))?");
    private static final String KEY = "[A-Za-z0-9_-]{22}\\.[A-Za-z0-9_-]{43}", NONCE = "[A-Za-z0-9_-]{43}";
    private static final SecureRandom RANDOM = new SecureRandom();
    private OwnRelay() { }

    static boolean isKey(String text) { return text != null && text.matches(KEY); }

    /** What was typed or pasted: 「https://… ABCD-EFGH-JKMN」. Looked at before anything is sent: https and a public name, nothing else. tests: also http://127.0.0.1:port. */
    static Place read(String words, boolean tests) throws NotTaken {
        String[] parts = words.trim().split("\\s+", 2);
        Matcher at = WHOLE.matcher(BARE.matcher(parts[0]).matches() ? "https://" + parts[0] : parts[0]); if (!at.matches()) throw new NotTaken(Wrong.ADDRESS);
        String scheme = at.group(1).toLowerCase(Locale.ROOT), named = at.group(2); Matcher place = AT.matcher(named); place.matches();
        String name; try { name = IDN.toASCII(place.group(1)).toLowerCase(Locale.ROOT); } catch (IllegalArgumentException not) { throw new NotTaken(Wrong.ADDRESS); }
        int port = place.group(2) == null ? 0 : Integer.parseInt(place.group(2)); boolean clean = !named.contains("@") && at.group(4) == null && at.group(3).matches("|/|/mcp") && port < 65536 && (place.group(2) == null || port > 0);
        String code = (parts.length > 1 ? parts[1] : "").replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (tests && scheme.equals("http") && name.equals("127.0.0.1") && port > 0 && clean) return coded("http://127.0.0.1:" + port, name + ":" + port, false, code);
        if (!scheme.equals("https")) throw new NotTaken(Wrong.HTTPS);
        if (!clean) throw new NotTaken(Wrong.ADDRESS);
        // An AI in the cloud has to reach it too: no number, no name of a home network.
        if (!name.matches("([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z][a-z0-9-]*[a-z0-9]") || name.matches("(.*\\.)?(localhost|local|internal|lan|home|arpa|test|invalid|example)")) throw new NotTaken(Wrong.PUBLIC);
        String shown = name + (port == 0 || port == 443 ? "" : ":" + port);
        return coded("https://" + shown, shown, name.contains("xn--"), code);
    }
    private static Place coded(String origin, String host, boolean odd, String code) throws NotTaken {
        if (!code.matches("[A-HJKMNP-Z2-9]{12}")) throw new NotTaken(Wrong.CODE);
        return new Place(origin, host, odd, code);
    }

    static String nonce() { byte[] some = new byte[32]; RANDOM.nextBytes(some); return text(some); }
    /** who: 「relay」 shows it first, then 「device」. The address is in it: passed on to the real relay by somebody between, it is no proof. */
    static String proof(String who, String code, String origin, String first, String second) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(code.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return text(mac.doFinal((who + "\n" + origin + "\n" + first + "\n" + second).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException never) { throw new IllegalStateException(never); }
    }
    static boolean shows(String given, String code, String origin, String first, String second) {
        return MessageDigest.isEqual(proof("relay", code, origin, first, second).getBytes(StandardCharsets.UTF_8), given.getBytes(StandardCharsets.UTF_8));
    }
    private static String text(byte[] bytes) { return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }

    /** The steps, one after the other; takes seconds. Follows no other address it is sent to. */
    static Paired pair(Place place, String name) {
        try {
            String first = nonce(); Said hello = post(place, "/api/remote/pair/hello", new JSONObject().put("nonce", first));
            String second = hello.words.optString("nonce"), given = hello.words.optString("proof");
            if (hello.status != 200 || !second.matches(NONCE) || given.isEmpty()) return new Paired(null, hello.status == 409 ? "那台電腦現在沒有在等配對。請在電腦上按「顯示配對碼」，再貼一次。"
                : hello.status == 429 ? "試太多次了，一小時後再試。" : hello.status == 0 ? "連不到這個網址，請看網路和電腦上的程式。" : "這個網址不是中轉站。");
            if (!shows(given, place.code, place.origin, first, second)) return new Paired(null, "這不是你那台電腦，已經停下來，什麼都沒有給它。請照電腦上顯示的再貼一次。");
            Said said = post(place, "/api/remote/pair", new JSONObject().put("nonce", second).put("proof", proof("device", place.code, place.origin, first, second)).put("name", name));
            String key = said.words.optString("key");
            if (said.status != 200 || !isKey(key) || !said.words.optString("url").equals(place.origin + "/mcp")) return new Paired(null, said.status == 403 ? "配對碼不對，或過期了。請在電腦上再產生一個。" : "沒有配對成，請再試一次。");
            return new Paired(key, null);
        } catch (JSONException never) { throw new IllegalStateException(never); }
    }
    private record Said(int status, JSONObject words) { }
    private static Said post(Place to, String path, JSONObject what) {
        int status = 0; JSONObject words = new JSONObject();
        try {
            HttpURLConnection call = (HttpURLConnection) new URL(to.origin + path).openConnection();
            call.setConnectTimeout(15_000); call.setReadTimeout(15_000); call.setInstanceFollowRedirects(false); call.setUseCaches(false); call.setRequestMethod("POST"); call.setDoOutput(true);
            call.setRequestProperty("Content-Type", "application/json"); if (HostLine.ngrok(to.host.replaceAll(":.*", ""))) call.setRequestProperty("ngrok-skip-browser-warning", "1");
            call.getOutputStream().write(what.toString().getBytes(StandardCharsets.UTF_8));
            status = call.getResponseCode();
            if (status == 200) try (InputStream in = call.getInputStream()) { words = new JSONObject(AppHead.text(in)); }
            call.disconnect();
        } catch (IOException | JSONException gone) { /* the one who asked says it */ }
        return new Said(status, words);
    }
}
