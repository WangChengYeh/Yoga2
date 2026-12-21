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
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.InputStream;
import java.util.Collections;

/**
 * Yoga2 for Android: the page, 3D coach and pose model come from the app (assets/web),
 * served on the secure origin https://appassets.androidplatform.net. The local AI runs
 * in native code (NativeLLM, LiteRT-LM); its model is downloaded on first use (or put in
 * the model folder by hand). Full screen, camera and voice on; every sentence goes to the
 * AI (window.__yoga2AIControl).
 */
public class MainActivity extends Activity {
    /** #1637: the page scripts, put in as each page starts when the WebView cannot add them before it (null: it can). */
    private String lateShims;
    static final String ORIGIN = "https://appassets.androidplatform.net";
    private WebView webView;
    private SpeechBridge speech;
    private TtsBridge tts;
    private NativeLLM llm;
    private final java.util.List<PermissionRequest> pendingMedia = new java.util.ArrayList<>();   // the page's requests waiting for the person's answer

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // android/test.sh starts the app with --ez selftest true (only possible over USB debugging)
        // so its checks can read the page through the WebView inspector.
        if (getIntent().getBooleanExtra("selftest", false)) WebView.setWebContentsDebuggingEnabled(true);
        webView = new WebView(this);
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
                WebResourceResponse r = assets.handle("web/" + (path.isEmpty() || path.endsWith("/") ? path + "index.html" : path));
                if (r != null && path.endsWith(".mjs")) r.setMimeType("text/javascript");
                if (r != null && path.endsWith(".wasm")) r.setMimeType("application/wasm");
                return r;
            }).build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) { if (lateShims != null && url != null && url.startsWith(ORIGIN)) view.evaluateJavascript(lateShims, null); }
            @Override public void onPageCommitVisible(WebView view, String url) { if (lateShims != null && url != null && url.startsWith(ORIGIN)) view.evaluateJavascript(lateShims, null); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) { return loader.shouldInterceptRequest(request.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ORIGIN.equals(url.getScheme() + "://" + url.getHost())) return false;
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
                if (!ORIGIN.equals(request.getOrigin().getScheme() + "://" + request.getOrigin().getHost())) { request.deny(); return; }
                // Each asked for on its own: a person who allows the camera and not the microphone keeps the camera
                // (before, either one refused took both away).
                java.util.List<String> need = new java.util.ArrayList<>();
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && !hasCamera()) need.add(Manifest.permission.CAMERA);
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && !hasMicrophone()) need.add(Manifest.permission.RECORD_AUDIO);
                }
                if (need.isEmpty()) { answer(request); return; }
                pendingMedia.add(request);
                requestPermissions(need.toArray(new String[0]), 1);
            }
        });

        speech = new SpeechBridge(this, webView);
        webView.addJavascriptInterface(speech, "Yoga2SpeechNative");
        tts = new TtsBridge(this, webView);
        webView.addJavascriptInterface(tts, "Yoga2TtsNative");
        // The self-test's Gemma 4 pass (scripts/android-self-test.mjs): skip the phone's own AI.
        NativeLLM.Companion.setSkipSystem(getIntent().getBooleanExtra("noSystemAI", false));
        llm = new NativeLLM(this, webView);
        webView.addJavascriptInterface(llm, "Yoga2LLMNative");
        // Files the page saves (debug pack, course pack) go to the phone's 下載 folder.
        webView.addJavascriptInterface(new FileBridge(this), "Yoga2FileNative");
        // A refused camera or microphone: the app's page in the phone's settings (src/devices/permission-help.js, #1588).
        webView.addJavascriptInterface(new SettingsBridge(this), "Yoga2SettingsNative");
        String flags = "window.__yoga2AIControl=true;window.__yoga2App='android';";
        String shims = flags + asset("speech-shim.js") + asset("tts-shim.js") + asset("llm-shim.js");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(webView, shims, Collections.singleton(ORIGIN));
        } else {
            // #1637: an older system WebView (phones without Google Play): the same scripts as each page starts, before the
            // page's own modules run (they load after the HTML); without it the coach was only text and nothing said why.
            lateShims = "if(!window.__yoga2Shims){window.__yoga2Shims=true;" + shims + "}";
        }
        // #1581: nothing asked for at the start; the page asks when the person starts a lesson or taps the camera or
        // microphone (onPermissionRequest above, src/flow/default-media.js), and a refusal leads to the settings (SettingsBridge).
        webView.loadUrl(ORIGIN + "/" + (getIntent().getStringExtra("query") == null ? "" : getIntent().getStringExtra("query")));
    }

    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) { return new String(in.readAllBytes(), "UTF-8"); } catch (Exception e) { return ""; }
    }

    /** The page gets what the person allowed: the camera, the microphone, both, or neither. */
    private void answer(PermissionRequest request) {
        java.util.List<String> ok = new java.util.ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && hasCamera()) ok.add(r);
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && hasMicrophone()) ok.add(r);
        }
        try { if (ok.isEmpty()) request.deny(); else request.grant(ok.toArray(new String[0])); } catch (RuntimeException gone) { /* the page left meanwhile */ }
    }

    boolean hasCamera() { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
    boolean hasMicrophone() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
    void askMicrophone() { if (!hasMicrophone()) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 3); }

    // The AI model picked from the phone's own files (NativeLLM.pickModel): Android's file picker,
    // then the chosen file back to NativeLLM.
    static final int PICK_MODEL = 41;
    private java.util.function.Consumer<Uri> picked;
    void pickFile(java.util.function.Consumer<Uri> then) {
        picked = then;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, PICK_MODEL); } catch (Exception e) { picked = null; then.accept(null); }
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK_MODEL || picked == null) return;
        java.util.function.Consumer<Uri> then = picked; picked = null;
        then.accept(result == RESULT_OK && data != null ? data.getData() : null);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        java.util.List<PermissionRequest> waiting = new java.util.ArrayList<>(pendingMedia); pendingMedia.clear();
        for (PermissionRequest request : waiting) answer(request);
    }

    private void immersive() {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) immersive(); }
    @Override public void onBackPressed() { if (webView.canGoBack()) webView.goBack(); else super.onBackPressed(); }
    @Override protected void onPause() { super.onPause(); speech.pause(); webView.onPause(); }
    @Override protected void onResume() { super.onResume(); webView.onResume(); speech.resume(); }
    @Override protected void onDestroy() { speech.release(); tts.release(); llm.release(); webView.destroy(); super.onDestroy(); }
}
