package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/** #2262: the phone's heat, told to the page (window.__yoga2Heat and the 'app-heat' event; a new page: assets/heat-shim.js). Only the level: what is drawn or
 *  read less often then, and what the person is told, is the shared page's to decide. */
final class HeatBridge implements PowerManager.OnThermalStatusChangedListener {
    private final PowerManager power;
    private final WebView webView;
    private final HeatLevel level = new HeatLevel();

    HeatBridge(Context context, WebView webView) {
        this.webView = webView;
        power = context.getSystemService(PowerManager.class);
        if (power != null) power.addThermalStatusListener(context.getMainExecutor(), this);   // minSdk 31: always there
    }

    /** The level now, for a page that has just loaded. */
    @JavascriptInterface public String level() { return power == null ? null : HeatLevel.of(power.getCurrentThermalStatus()); }

    @Override public void onThermalStatusChanged(int status) {
        String now = level.changed(status);
        if (now != null) webView.evaluateJavascript(HeatLevel.tell(now), null);
    }

    void release() { if (power != null) power.removeThermalStatusListener(this); }
}
