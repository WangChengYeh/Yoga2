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
 * Yoga2 for Android: the page, 3D coach, pose model and AI model all come from
 * the app (assets/web, the AI from the install-time asset pack), served on the
 * secure origin https://appassets.androidplatform.net. Full screen, camera and
 * voice on; every sentence goes to the AI (window.__yoga2AIControl).
 */
public class MainActivity extends Activity {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String AI_MODEL = "1.5B";
    private WebView webView;
    private SpeechBridge speech;
    private PermissionRequest pendingMedia;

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
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) { return loader.shouldInterceptRequest(request.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ORIGIN.equals(url.getScheme() + "://" + url.getHost())) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, url)); return true;   // other sites open in the browser
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!ORIGIN.equals(request.getOrigin().getScheme() + "://" + request.getOrigin().getHost())) { request.deny(); return; }
                if (hasCamera() && hasMicrophone()) request.grant(request.getResources());
                else { pendingMedia = request; requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 1); }
            }
        });

        speech = new SpeechBridge(this, webView);
        webView.addJavascriptInterface(speech, "Yoga2SpeechNative");
        String flags = "window.__yoga2AIControl=true;window.__yoga2AIModel='" + AI_MODEL + "';window.__yoga2LocalAI='./ai/';window.__yoga2App='android';";
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(webView, flags + asset("speech-shim.js"), Collections.singleton(ORIGIN));
        }
        if (!hasCamera() || !hasMicrophone()) requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 2);
        webView.loadUrl(ORIGIN + "/" + (getIntent().getStringExtra("query") == null ? "" : getIntent().getStringExtra("query")));
    }

    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) { return new String(in.readAllBytes(), "UTF-8"); } catch (Exception e) { return ""; }
    }

    boolean hasCamera() { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
    boolean hasMicrophone() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
    void askMicrophone() { if (!hasMicrophone()) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 3); }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (pendingMedia != null) {
            if (hasCamera() && hasMicrophone()) pendingMedia.grant(pendingMedia.getResources()); else pendingMedia.deny();
            pendingMedia = null;
        }
    }

    private void immersive() {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) immersive(); }
    @Override public void onBackPressed() { if (webView.canGoBack()) webView.goBack(); else super.onBackPressed(); }
    @Override protected void onPause() { super.onPause(); webView.onPause(); }
    @Override protected void onResume() { super.onResume(); webView.onResume(); }
    @Override protected void onDestroy() { speech.release(); webView.destroy(); super.onDestroy(); }
}
