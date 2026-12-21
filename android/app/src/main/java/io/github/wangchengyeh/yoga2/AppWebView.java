package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.util.Log;
import android.webkit.WebView;

/** #1663: the page alone decides when the screen stays on (src/devices/display/awake.js → wakelock-shim.js → AwakeBridge).
 *  Chromium keeps the WebView's screen on by itself while any video plays, and the camera preview is a video that plays
 *  on the map too: the phone then never dimmed. Its requests are noted and not followed. */
final class AppWebView extends WebView {
    AppWebView(Context context) { super(context); }
    @Override public void setKeepScreenOn(boolean on) { if (on != lastAsked) Log.i("Yoga2Awake", "WebView asked to keep the screen on: " + on + " (the page decides)"); lastAsked = on; }
    private boolean lastAsked;
}
