package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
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
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.function.BiConsumer;
import javax.net.ssl.SSLContext;
import org.json.JSONException;
import org.json.JSONObject;

/** 「讓 AI 操作」 (issue 2271, docs/REMOTE.md) between the page and the server: the switch and the key for the menu (window.Yoga2RemoteNative), the
 *  requests to window.__yoga2Remote and its answers back. Off until the person turns it on; it listens only while the app is on the screen. */
final class RemoteBridge {
    private static final long LONGEST = 30_000;
    private final WebView webView;
    /** Where Android's backup and a move to another phone never look: the key stays on this phone. A file there is the switch on; its name changes with
     *  the words agreed to, so whoever had it on before them starts with it off. */
    private final File wish, keyFile, signerFile;
    private final RemoteServer server = new RemoteServer(RemoteBridge::wifi, this::shown, this::key, this::askPage, LONGEST);
    /** The line to the relay, or in the dev version to the owner's host, for an AI in the cloud. */
    private final CloudLink cloud;
    private boolean front, released;
    private String kept, problem;
    // The certificates have a lock of their own: the first ones take a moment, and the screen must not wait for them.
    private final Object certificates = new Object();
    private X509Certificate signer;
    private SSLContext shown;
    private String shownAt;
    private long shownUntil;

    /** scan: the app's camera screen (MainActivity), in English or not; on the main thread. */
    RemoteBridge(Context context, WebView webView, String relay, BiConsumer<Boolean, BiConsumer<String, String>> scan) {
        this.webView = webView;
        wish = new File(context.getNoBackupFilesDir(), "remote.on." + RemoteGuard.AGREED);
        keyFile = new File(context.getNoBackupFilesDir(), "remote.key");
        signerFile = new File(context.getNoBackupFilesDir(), "remote.ca");
        cloud = new CloudLink(context.getNoBackupFilesDir(), relay, new CloudLink.Page() {
            public void ask(int number, String request) { toPage(number, request); }
            public void changed() { run("window.dispatchEvent(new Event('app-cloud'))"); }
            public void later(int number, String answer) { run("window.__yoga2Remote?.later?.(" + number + "," + answer + ")"); }
            public boolean scans() { return QrScanner.can(context); }
            public void scan(BiConsumer<String, String> then) { run("document.documentElement.lang", lang -> scan.accept(lang != null && lang.startsWith("\"en"), then)); } // the screen's few words are in the page's language
        });
    }

    /** The page's menu: look, on, off, new-key → { on, address, key, certificate, problem } as JSON; cloud-… → CloudLink's, where {"later":true} says that the answer
     *  comes by this number (window.__yoga2Remote.later). */
    @JavascriptInterface public String ask(String what, String typed, int number) throws JSONException { return what != null && what.startsWith("cloud-") ? cloud.ask(what, typed, number) : wifiAsk(what, typed); }
    private String wifiAsk(String what, String typed) throws JSONException {
        boolean on = "on".equals(what) ? RemoteGuard.AGREED.equals(typed) : !"off".equals(what) && wish.exists();
        return wifiAsk(what, typed, on ? certificate() : null);
    }
    private synchronized String wifiAsk(String what, String typed, String certificate) throws JSONException {
        switch (what == null ? "" : what) {
            case "on": if (RemoteGuard.AGREED.equals(typed) && write(wish, "")) listen(); break;
            case "off": wish.delete(); problem = null; server.stop(); break;
            case "new-key": kept = null; keyFile.delete(); break;
            default: listen();
        }
        JSONObject now = new JSONObject().put("on", wish.exists());
        if (!wish.exists()) return now.toString();
        RemoteGuard.Net net = wifi(); int port = server.port();
        if (certificate == null) return now.put("key", key()).put("address", "").put("problem", "憑證做不出來，請重新開啟 App 再試。").toString();
        now.put("key", key()).put("certificate", certificate).put("address", net == null || port == 0 ? "" : "https://" + net.text() + ":" + port);
        if (net == null) now.put("problem", "手機沒有連上 Wi-Fi，AI 連不進來。連上和 AI 同一個 Wi-Fi，再打開選單，就會有位置。");
        else if (port == 0) now.put("problem", problem == null ? "還沒開好，等一下再看。" : problem);
        return now.toString();
    }

    /** The page's answer to request number: { status, type, body, base64?, headers? } as JSON. */
    @JavascriptInterface public void answer(int number, String text) {
        if (number < 0) { cloud.answer(number, text); return; } // the cloud's questions count down from 0, the Wi-Fi's up: an answer never goes to the other one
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
    @JavascriptInterface public void fresh() { server.pageGone(); cloud.pageGone(); }

    synchronized void front() { front = true; listen(); cloud.front(); }
    synchronized void back() { front = false; server.stop(); cloud.back(); }
    synchronized void release() { released = true; back(); }

    private void listen() { if (front && wish.exists()) problem = server.start(RemoteServer.PORTS) ? null : "打不開，請重新開啟 App 再試。"; }

    /** To the page, without the key. A page that loads or does not know it yet: 503, ask again. */
    private void askPage(int number, RemoteGuard.Request request, String body) {
        Map<String, String> headers = new HashMap<>(request.headers()); headers.remove("authorization");
        try {
            toPage(number, new JSONObject().put("method", request.method()).put("path", request.path()).put("headers", new JSONObject(headers)).put("body", body).toString());
        } catch (JSONException wrong) { server.loading(number); }
    }
    private void toPage(int number, String asked) {
        run("window.__yoga2Remote?.handleFor?(window.__yoga2Remote.handleFor(" + number + "," + asked + "),true):false", done -> { if ("true".equals(done)) return; if (number < 0) cloud.answer(number, null); else server.loading(number); });
    }
    private void run(String script) { run(script, null); }
    private void run(String script, ValueCallback<String> done) {
        webView.post(() -> { synchronized (this) { if (released) return; } webView.evaluateJavascript(script, done); });
    }

    /** The certificate the person's computer is to trust, as text; made the first time. null: this phone could not. */
    private String certificate() {
        try { RemoteGuard.Net net = wifi(); if (net != null) shown(net); synchronized (certificates) { return PhoneCertificate.pem(signer()); } }
        catch (GeneralSecurityException | IOException | RuntimeException cannot) { return null; }
    }
    /** What the server shows at the address the Wi-Fi has now: signed again when that is another one, or a month before it ends. */
    private SSLContext shown(RemoteGuard.Net net) throws GeneralSecurityException, IOException {
        synchronized (certificates) { try {
            X509Certificate by = signer();
            if (!net.text().equals(shownAt) || System.currentTimeMillis() > shownUntil) {
                shown = PhoneCertificate.at(net.address(), by, signs()); shownAt = net.text(); shownUntil = System.currentTimeMillis() + 300L * 86_400_000;
            }
            return shown;
        } catch (RuntimeException store) { throw new GeneralSecurityException(store); } // the key store's own way to say no: it would close the app
        }
    }
    /** The one that signs. Its key is made in Android's key store and cannot be taken out of it; what it says is public, in a file beside the switch. The two
     *  belong together: one without the other, or at its end, and both are made anew (then the computer has to trust the new one). */
    private X509Certificate signer() throws GeneralSecurityException, IOException {
        if (signer != null) return signer;
        try (InputStream in = new FileInputStream(signerFile)) {
            X509Certificate had = PhoneCertificate.read(in); had.checkValidity();
            Certificate held = keys().getCertificate(SIGNS);
            if (held != null && Arrays.equals(held.getPublicKey().getEncoded(), had.getPublicKey().getEncoded())) return signer = had;
        } catch (IOException | GeneralSecurityException none) { /* the first time */ }
        KeyPairGenerator makes = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE);
        makes.initialize(new KeyGenParameterSpec.Builder(SIGNS, KeyProperties.PURPOSE_SIGN).setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1")).setDigests(KeyProperties.DIGEST_SHA256).build());
        KeyPair pair = makes.generateKeyPair(); shownAt = null;
        X509Certificate made = PhoneCertificate.authority(pair.getPublic(), pair.getPrivate());
        Files.write(signerFile.toPath(), made.getEncoded());
        return signer = made;
    }
    private static final String STORE = "AndroidKeyStore", SIGNS = "yoga2-remote-ca";
    private static KeyStore keys() throws GeneralSecurityException, IOException { KeyStore store = KeyStore.getInstance(STORE); store.load(null); return store; }
    private static PrivateKey signs() throws GeneralSecurityException, IOException { return (PrivateKey) keys().getKey(SIGNS, null); }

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
