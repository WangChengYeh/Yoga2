package io.github.wangchengyeh.yoga2;

import android.content.Intent;
import android.webkit.WebView;

/** The store's version: no recording can take the microphone's place (the dev version's is in src/debug). */
final class TestSound {
    private TestSound() { }
    static boolean on() { return false; }
    static void attach(WebView webView, Intent intent) { }
    static int read(byte[] buffer) { return -1; }
    static int read(short[] samples) throws InterruptedException { return -1; }
}
