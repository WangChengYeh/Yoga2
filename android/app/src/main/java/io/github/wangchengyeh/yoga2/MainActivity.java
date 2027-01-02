package io.github.wangchengyeh.yoga2;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import java.io.InputStream;

/**
 * Yoga2 for Android: the page, 3D coach and pose model come from the app (assets/web),
 * served on the secure origin https://appassets.androidplatform.net. The local AI runs
 * in native code (NativeLLM, LiteRT-LM); its model is downloaded on first use (or put in
 * the model folder by hand). Full screen, camera and voice on; every sentence goes to the
 * AI (window.__yoga2AIControl).
 */
public class MainActivity extends Activity {
    /** #1657: the app's flags and shims, served as the first script of each page (AppHead). */
    private byte[] appScript = new byte[0];
    static final String ORIGIN = "https://appassets.androidplatform.net";
    /** When the page's process was last found gone; kept over the new screen. */
    private static long pageGoneAt;
    private WebView webView;
    private SpeechBridge speech;
    private TtsBridge tts;
    private NativeLLM llm;
    private HeatBridge heat;
    private RemoteBridge remote;
    /** #1658: one permission request at a time, each answered by its own code. */
    private final PermissionQueue permissions = new PermissionQueue((list, code) -> requestPermissions(list, code));
    /** Refused in this run: not asked again by itself (a second no in a row is 「don't ask again」), only for the person's own press (issue 2797). */
    private final java.util.Set<String> refused = new java.util.HashSet<>();
    private volatile long touchedAt, refusedAt;
    /** A press forgets the noes before it: with both devices asked for, the second question may come long after the press. */
    private java.util.Set<String> refused() { if (PagePermission.pressedAgain(touchedAt, refusedAt, android.os.SystemClock.uptimeMillis())) refused.clear(); return refused; }
    @Override public boolean dispatchTouchEvent(android.view.MotionEvent event) { touchedAt = android.os.SystemClock.uptimeMillis(); return super.dispatchTouchEvent(event); }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // What the phone tests ask of the app when they start it: the dev version only, the store's reads none of it (TestStart, #2084).
        if (TestStart.inspect(getIntent())) WebView.setWebContentsDebuggingEnabled(true);
        webView = new AppWebView(this);   // #1663: the screen stays on only when the page asks
        setContentView(webView);
        immersive();

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        WebViewAssetLoader.AssetsPathHandler assets = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", path -> {
                if (("/" + path).equals(AppHead.SCRIPT)) return new WebResourceResponse("text/javascript", "UTF-8", new java.io.ByteArrayInputStream(appScript));
                String file = "web/" + (path.isEmpty() || path.endsWith("/") ? path + "index.html" : path);
                if (AppHead.isPage(path)) {
                    String html = asset(file);
                    return html == null ? null : new WebResourceResponse("text/html", "UTF-8", new java.io.ByteArrayInputStream(AppHead.withAppScript(html).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                }
                WebResourceResponse r = assets.handle(file);
                if (r != null && path.endsWith(".mjs")) r.setMimeType("text/javascript");
                if (r != null && path.endsWith(".wasm")) r.setMimeType("application/wasm");
                return r;
            }).build();
        webView.setWebViewClient(new WebViewClient() {
            // The page's process was ended (the phone short of memory, or a crash): unanswered, Android ends the whole app. The screen is
            // made again with a new page, as the iPhone app reloads. Gone again within 10 s: Android's own way, not round and round.
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                long now = android.os.SystemClock.elapsedRealtime(), last = pageGoneAt; pageGoneAt = now;
                android.util.Log.w("Yoga2", "the page's process is gone, crashed " + detail.didCrash());
                if (last != 0 && now - last < 10_000) return false;
                recreate();
                return true;
            }
            // #1787: a new page (a reload, another course) asks for its main document: the old page's permission requests are forgotten, none
            // left blocking the queue. (Not the page-start callback: the page's scripts have one way in, #1637. Not doUpdateVisitedHistory: the
            // page marks its own address once a course has begun, and a question on the screen just then went unanswered.)
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame()) runOnUiThread(permissions::clear);
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) { followBack(); }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ORIGIN.equals(url.getScheme() + "://" + url.getHost())) return false;
                if (!request.isForMainFrame() && "about".equals(url.getScheme())) return false; // a frame the page writes itself (造型編輯)
                // Other sites open in the browser: web addresses only (issue 680, as the Windows app); another scheme is
                // not opened, and a browser that is missing does not stop the app.
                String scheme = url.getScheme() == null ? "" : url.getScheme().toLowerCase(java.util.Locale.ROOT);
                if (scheme.equals("http") || scheme.equals("https")) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); } catch (android.content.ActivityNotFoundException ignored) { }
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!PagePermission.fromApp(ORIGIN, request.getOrigin().getScheme(), request.getOrigin().getHost())) { request.deny(); return; }
                // Each asked for on its own: a person who allows the camera and not the microphone keeps the camera
                // (before, either one refused took both away). The decisions run in tests/java/PagePermissionTest.java.
                String[] need = PagePermission.need(request.getResources(), hasCamera(), hasMicrophone(), refused());
                if (need.length == 0) { answer(request); return; }
                permissions.ask(need, () -> answer(request));
            }
            // The page's <input type="file"> (coach GLB, course pack, picture, AI model file): Android's own picker;
            // without this WebView opens nothing. The callback is always answered, also on cancel, so the input works again.
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (choosing != null) choosing.onReceiveValue(null);
                choosing = callback;
                String[] types = FileChoice.mimeTypes(params.getAcceptTypes());
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(types.length == 1 ? types[0] : "*/*");
                if (types.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types);
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(i, PICK_FILES); } catch (Exception e) { choosing = null; callback.onReceiveValue(null); }
                return true;
            }
        });

        speech = new SpeechBridge(this, webView);
        webView.addJavascriptInterface(speech, "Yoga2SpeechNative");
        webView.addJavascriptInterface(new SoundBridge(this, speech), "Yoga2SoundNative");
        TestStart.turns(this, webView, getIntent());   // the dev version's tests turn the screen (#2293); empty in the store's version
        TestSound.attach(webView, getIntent());   // the dev version's silent voice test; empty in the store's version
        tts = new TtsBridge(this, webView);
        webView.addJavascriptInterface(tts, "Yoga2TtsNative");
        // The self-test's Gemma 4 pass (scripts/android-self-test.mjs): skip the phone's own AI.
        NativeLLM.Companion.setSkipSystem(TestStart.skipSystemAI(getIntent()));
        llm = new NativeLLM(this, webView);
        webView.addJavascriptInterface(llm, "Yoga2LLMNative");
        // Files the page saves (debug pack, course pack) go to the phone's 下載 folder.
        webView.addJavascriptInterface(new FileBridge(this), "Yoga2FileNative");
        // A refused camera or microphone: the app's page in the phone's settings (src/devices/platform/permission-help.js, #1588).
        webView.addJavascriptInterface(new SettingsBridge(this), "Yoga2SettingsNative");
        // #1663: the screen stays on only while a lesson or a show plays (the page's wake lock), not all the time.
        webView.addJavascriptInterface(new AwakeBridge(this), "Yoga2AwakeNative");
        // #2262: how hot the phone is, so the page does less before it gets slow (heat-shim.js, the 'app-heat' event).
        heat = new HeatBridge(this, webView);
        webView.addJavascriptInterface(heat, "Yoga2HeatNative");
        // #2271: 「讓 AI 操作」, a small server on the phone's Wi-Fi; off until the person turns it on in the menu (docs/REMOTE.md).
        remote = new RemoteBridge(this, webView, TestStart.relay(getIntent()), this::scan);
        webView.addJavascriptInterface(remote, "Yoga2RemoteNative");
        // __yoga2LLMPicks: this app has a picker for a model file on the phone (NativeLLM.kt "pick"; llm-shim.js offers it only then).
        String flags = "window.__yoga2AIControl=true;window.__yoga2App='android';window.__yoga2LLMPicks=true;";
        // The phone's own languages in the person's order, for the page's first visit (src/index.html, id="language"). The app's list is put in another order when the app has no words in one of them.
        flags += "window.__yoga2Languages='" + android.content.res.Resources.getSystem().getConfiguration().getLocales().toLanguageTags() + "'.split(',');";
        // #1657: one way on every WebView: the page's first script (AppHead), so the page knows it is the app before any of
        // its code runs. Before, a WebView without document-start scripts (#1637) got them as the page started, sometimes
        // after src/app.js, and the app then offered the web version's host features.
        // fresh(): #2271, a page has begun, so what an AI asked the one before is answered 「loading」 at once (RemoteBridge).
        appScript = ("window.Yoga2RemoteNative.fresh();" + flags + nonNull(asset("speech-shim.js")) + nonNull(asset("tts-shim.js")) + nonNull(asset("llm-shim.js")) + nonNull(asset("wakelock-shim.js")) + nonNull(asset("heat-shim.js"))).getBytes(java.nio.charset.StandardCharsets.UTF_8);
        // #1581: nothing asked for at the start; the page asks when the person starts a lesson or taps the camera or
        // microphone (onPermissionRequest above, src/flow/default-media.js), and a refusal leads to the settings (SettingsBridge).
        webView.loadUrl(ORIGIN + "/" + TestStart.query(getIntent()));
    }

    /** An asset as text; null when it is not there. */
    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) { return AppHead.text(in); } catch (Exception e) { return null; }
    }
    private static String nonNull(String text) { return text == null ? "" : text; }

    /** The page gets what the person allowed: the camera, the microphone, both, or neither. */
    private void answer(PermissionRequest request) {
        String[] ok = PagePermission.grant(request.getResources(), hasCamera(), hasMicrophone());
        if (java.util.Arrays.asList(ok).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) CallAudio.pageOpens();   // its recorder is ours, not another app's
        try { if (ok.length == 0) request.deny(); else request.grant(ok); } catch (RuntimeException gone) { /* the page left meanwhile */ }
    }

    boolean hasCamera() { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
    boolean hasMicrophone() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
    /** The microphone for listening: then runs once the person answered (at once when it is already allowed). */
    void askMicrophone(Runnable then) { if (hasMicrophone() || refused().contains(Manifest.permission.RECORD_AUDIO)) then.run(); else permissions.ask(new String[]{Manifest.permission.RECORD_AUDIO}, then); }

    /** 「掃 QR code」 (issue 2808): the camera screen over the page, one at a time; the camera is asked for at this press if it was not. */
    private QrScanner scanner;
    private void scan(boolean english, java.util.function.BiConsumer<String, String> then) {
        if (hasCamera() || refused().contains(Manifest.permission.CAMERA)) scanAllowed(english, then); else permissions.ask(new String[]{Manifest.permission.CAMERA}, () -> scanAllowed(english, then));
    }
    private void scanAllowed(boolean english, java.util.function.BiConsumer<String, String> then) {
        if (!hasCamera()) { then.accept(null, "相機沒有允許，掃不了 QR code。可以到設定打開，或把網址和配對碼整串貼上。"); return; }
        if (scanner != null || !started) { then.accept(null, null); return; }
        scanner = new QrScanner(this, english, (text, why) -> { scanner = null; then.accept(text, why); }); scanner.show();
    }
    private boolean started;

    // The AI model picked from the phone's own files (NativeLLM.pickModel): Android's file picker,
    // then the chosen file back to NativeLLM.
    static final int PICK_MODEL = 41;
    private java.util.function.Consumer<Uri> picked;
    void pickFile(java.util.function.Consumer<Uri> then) {
        picked = then;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, PICK_MODEL); } catch (Exception e) { picked = null; then.accept(null); }
    }
    static final int PICK_FILES = 42;
    private ValueCallback<Uri[]> choosing;
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK_FILES) {
            ValueCallback<Uri[]> then = choosing; choosing = null;
            if (then != null) then.onReceiveValue(result == RESULT_OK && data != null ? chosen(data) : null);
            return;
        }
        if (code != PICK_MODEL || picked == null) return;
        java.util.function.Consumer<Uri> then = picked; picked = null;
        then.accept(result == RESULT_OK && data != null ? data.getData() : null);
    }

    private static Uri[] chosen(Intent data) {
        if (data.getClipData() != null) {
            Uri[] all = new Uri[data.getClipData().getItemCount()];
            for (int k = 0; k < all.length; k++) all[k] = data.getClipData().getItemAt(k).getUri();
            return all;
        }
        return data.getData() == null ? null : new Uri[]{data.getData()};
    }

    @Override public void onRequestPermissionsResult(int code, String[] asked, int[] results) {
        PagePermission.refusedIn(asked, results, refused); refusedAt = android.os.SystemClock.uptimeMillis();   // an empty answer is Android cancelling the request, not a no
        permissions.answered(code);
    }

    private void immersive() {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) immersive(); }
    @Override public void onBackPressed() { if (webView.canGoBack()) webView.goBack(); else super.onBackPressed(); }   // Android 12 to 15
    // Android 16 and later does not call onBackPressed in an app made for it (targetSdk 36): back left the app also where the page had
    // a page before. It asks who registered instead, so the app does while there is one; with none, back leaves by Android's own way.
    private Object backToPage;
    private void followBack() {
        if (android.os.Build.VERSION.SDK_INT < 36 || webView.canGoBack() == (backToPage != null)) return;
        if (backToPage == null) {
            android.window.OnBackInvokedCallback back = () -> { if (webView.canGoBack()) webView.goBack(); };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, back); backToPage = back;
        } else { getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback) backToPage); backToPage = null; }
    }
    @Override protected void onPause() { super.onPause(); speech.pause(); webView.onPause(); }
    @Override protected void onResume() { super.onResume(); webView.onResume(); speech.resume(); }
    @Override protected void onStart() { super.onStart(); llm.back(); remote.front(); started = true; }
    @Override protected void onStop() { super.onStop(); llm.leaving(); remote.back(); started = false; if (scanner != null) scanner.cancel(); }
    @Override protected void onDestroy() { permissions.clear(); speech.release(); tts.release(); llm.release(); remote.release(); heat.release(); webView.destroy(); super.onDestroy(); }
}
