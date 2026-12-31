package io.github.wangchengyeh.yoga2;

import android.app.ActivityManager;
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
    private final ActivityManager memory;

    HeatBridge(Context context, WebView webView) {
        this.webView = webView;
        memory = context.getSystemService(ActivityManager.class);
        power = context.getSystemService(PowerManager.class);
        if (power != null) power.addThermalStatusListener(context.getMainExecutor(), this);   // minSdk 31: always there
    }

    /** The level now, for a page that has just loaded. */
    @JavascriptInterface public String level() { return power == null ? null : HeatLevel.of(power.getCurrentThermalStatus()); }

    /** How many bytes the phone still has free, for the page's memory samples (src/devices/platform/free-memory.js); -1: not known. */
    @JavascriptInterface public double freeMemory() {
        if (memory == null) return -1;
        ActivityManager.MemoryInfo now = new ActivityManager.MemoryInfo();
        memory.getMemoryInfo(now);
        return now.availMem;
    }

    @Override public void onThermalStatusChanged(int status) {
        String now = level.changed(status);
        if (now != null) webView.evaluateJavascript(HeatLevel.tell(now), null);
    }

    void release() { if (power != null) power.removeThermalStatusListener(this); }
}
