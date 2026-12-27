package io.github.wangchengyeh.yoga2;

import android.app.Activity;
import android.content.Intent;
import android.webkit.WebView;

/** The store's version: however another app starts it, it opens as from its icon (#2084). The tests use the dev version. */
final class TestStart {
    private TestStart() { }
    static boolean inspect(Intent i) { return false; }
    static boolean skipSystemAI(Intent i) { return false; }
    static String query(Intent i) { return ""; }
    static String cloudHost(Intent i) { return ""; }
    static String relay(Intent i) { return ""; }
    static void turns(Activity app, WebView page, Intent i) { }
}
