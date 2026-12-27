package io.github.wangchengyeh.yoga2;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * What a test may ask when it starts the app (adb shell am start …): the dev version only (android/package.sh --dev). The
 * launcher's screen is open to every app on the phone, so the store's version has the other TestStart (src/release), which
 * reads nothing (#2084).
 */
final class TestStart {
    private TestStart() { }
    /** --ez selftest true: the page can be inspected over USB debugging (android/test.sh and the other phone tests). */
    static boolean inspect(Intent i) { return i.getBooleanExtra("selftest", false); }
    /** --ez noSystemAI true: Gemma 4 even on a phone with Gemini Nano (the self-test's second pass). */
    static boolean skipSystemAI(Intent i) { return i.getBooleanExtra("noSystemAI", false); }
    /** --es query '?…': added to the page's address. With selftest the page is in Chinese, whatever language the phone is in: the tests read and speak Chinese. */
    static String query(Intent i) { String q = i.getStringExtra("query"); if (q == null) q = ""; return !inspect(i) || q.contains("lang=") ? q : q + (q.isEmpty() ? "?" : "&") + "lang=zh"; }
    /** --es cloudHost 127.0.0.1:<port>, --es relay 127.0.0.1:<port> (with selftest): a host or a relay on this Mac, over adb reverse, in place of the real one (CloudLink). Only this phone's own address. */
    static String cloudHost(Intent i) { String at = i.getStringExtra("cloudHost"); return at != null && inspect(i) && at.matches("127\\.0\\.0\\.1:[0-9]{2,5}") ? at : ""; }
    static String relay(Intent i) { String at = i.getStringExtra("relay"); return at != null && inspect(i) && at.matches("127\\.0\\.0\\.1:[0-9]{2,5}") ? at : ""; }
    /** window.Yoga2TestTurn.turn('landscape' | 'landscape-back' | 'portrait' | ''): the app asks for its own screen that way round, and the phone turns it
     *  (#2293), with no phone setting changed; '' and the end of the app give it back to the phone. */
    static void turns(Activity app, WebView page, Intent i) { if (inspect(i)) page.addJavascriptInterface(new Turn(app), "Yoga2TestTurn"); }
    private static final class Turn {
        private final Activity app;
        Turn(Activity app) { this.app = app; }
        @JavascriptInterface public void turn(String way) {
            int to = switch (way == null ? "" : way) {
                case "landscape" -> ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
                case "landscape-back" -> ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE;
                case "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                default -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            };
            app.runOnUiThread(() -> app.setRequestedOrientation(to));
        }
    }
}
