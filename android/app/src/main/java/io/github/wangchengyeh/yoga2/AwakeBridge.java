package io.github.wangchengyeh.yoga2;

import android.app.Activity;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

/** #1663: the screen stays on only while the page holds a wake lock (assets/wakelock-shim.js, driven by
 *  src/devices/display/awake.js: a lesson or a show playing); otherwise the phone dims and locks as usual. */
final class AwakeBridge {
    private final Activity activity;
    AwakeBridge(Activity activity) { this.activity = activity; }

    @JavascriptInterface public void keep(boolean on) {
        activity.runOnUiThread(() -> {
            if (on) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }
}
