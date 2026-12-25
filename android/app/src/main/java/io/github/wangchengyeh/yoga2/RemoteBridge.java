package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** 「讓 AI 操作」 (issue 2271, docs/REMOTE.md) between the page and the server: the switch and the key for the menu (window.Yoga2RemoteNative), the
 *  requests to window.__yoga2Remote and its answers back. Off until the person turns it on; it listens only while the app is on the screen. */
final class RemoteBridge {
    private static final long LONGEST = 30_000;
    private final WebView webView;
    /** Where Android's backup and a move to another phone never look: the key stays on this phone. A file there is the switch on; its name changes with
     *  the words agreed to, so whoever had it on before them starts with it off. */
    private final File wish, keyFile;
    private final RemoteServer server = new RemoteServer(RemoteBridge::wifi, this::key, this::askPage, LONGEST);
    private boolean front, released;
    private String kept, problem;

    RemoteBridge(Context context, WebView webView) {
        this.webView = webView;
        wish = new File(context.getNoBackupFilesDir(), "remote.on." + RemoteGuard.AGREED);
        keyFile = new File(context.getNoBackupFilesDir(), "remote.key");
    }

    /** The page's menu: look, on, off, new-key → { on, address, key, problem } as JSON. */
    @JavascriptInterface public synchronized String ask(String what, String typed) throws JSONException {
        // The line for an AI in the cloud (issue 2297) is the iPhone's only; the menu asks for it over this one bridge.
        if (what != null && what.startsWith("cloud-")) return new JSONObject().put("offered", false).toString();
        switch (what == null ? "" : what) {
            case "on": if (RemoteGuard.AGREED.equals(typed) && write(wish, "")) listen(); break;
            case "off": wish.delete(); problem = null; server.stop(); break;
            case "new-key": kept = null; keyFile.delete(); break;
            default: listen();
        }
        JSONObject now = new JSONObject().put("on", wish.exists());
        if (!wish.exists()) return now.toString();
        RemoteGuard.Net net = wifi(); int port = server.port();
        now.put("key", key()).put("address", net == null || port == 0 ? "" : "http://" + net.text() + ":" + port);
        if (net == null) now.put("problem", "手機沒有連上 Wi-Fi，AI 連不進來。連上和 AI 同一個 Wi-Fi，再打開選單，就會有位置。");
        else if (port == 0) now.put("problem", problem == null ? "還沒開好，等一下再看。" : problem);
        return now.toString();
    }

    /** The page's answer to request number: { status, type, body, base64?, headers? } as JSON. */
    @JavascriptInterface public void answer(int number, String text) {
        try {
            JSONObject said = new JSONObject(text), more = said.optJSONObject("headers");
            String body = said.getString("body"); Map<String, String> headers = new HashMap<>();
            if (more != null) for (Iterator<String> names = more.keys(); names.hasNext(); ) { String name = names.next(); headers.put(name, more.getString(name)); }
            byte[] data = said.optBoolean("base64") ? Base64.decode(body, Base64.DEFAULT) : body.getBytes(StandardCharsets.UTF_8);
            server.answer(number, new RemoteServer.Answer(said.getInt("status"), said.optString("type", "text/plain"), data, headers));
        } catch (JSONException | IllegalArgumentException wrong) { server.loading(number); }
    }

    /** The first thing a new page says (MainActivity's first script). Said by the page itself: the one before still takes requests after the new one is
     *  asked for, and they are lost with it. */
    @JavascriptInterface public void fresh() { server.pageGone(); }

    synchronized void front() { front = true; listen(); }
    synchronized void back() { front = false; server.stop(); }
    synchronized void release() { released = true; back(); }

    private void listen() { if (front && wish.exists()) problem = server.start(RemoteServer.PORTS) ? null : "打不開，請重新開啟 App 再試。"; }

    /** To the page, without the key. A page that loads or does not know it yet: 503, ask again. */
    private void askPage(int number, RemoteGuard.Request request, String body) {
        Map<String, String> headers = new HashMap<>(request.headers()); headers.remove("authorization");
        try {
            String asked = new JSONObject().put("method", request.method()).put("path", request.path()).put("headers", new JSONObject(headers)).put("body", body).toString();
            webView.post(() -> {
                synchronized (this) { if (released) return; }
                webView.evaluateJavascript("window.__yoga2Remote?.handleFor?(window.__yoga2Remote.handleFor(" + number + "," + asked + "),true):false", done -> { if (!"true".equals(done)) server.loading(number); });
            });
        } catch (JSONException wrong) { server.loading(number); }
    }

    private synchronized String key() {
        if (kept != null) return kept;
        try (InputStream in = new FileInputStream(keyFile)) { String had = AppHead.text(in); if (RemoteGuard.isKey(had)) return kept = had; } catch (IOException none) { /* the first time */ }
        kept = RemoteGuard.newKey(); write(keyFile, kept);
        return kept;
    }
    private static boolean write(File file, String text) { try { Files.write(file.toPath(), text.getBytes(StandardCharsets.UTF_8)); return true; } catch (IOException full) { return false; } }

    /** The Wi-Fi's IPv4 address (wlan0): no permission is needed to read it. */
    private static RemoteGuard.Net wifi() {
        try {
            NetworkInterface wlan = NetworkInterface.getByName("wlan0");
            if (wlan != null && wlan.isUp()) for (InterfaceAddress at : wlan.getInterfaceAddresses())
                if (at.getAddress() instanceof Inet4Address) return new RemoteGuard.Net(at.getAddress().getAddress(), at.getNetworkPrefixLength());
        } catch (IOException gone) { /* the Wi-Fi went meanwhile */ }
        return null;
    }
}
