package io.github.wangchengyeh.yoga2;

import android.content.Intent;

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
    /** --es query '?…': added to the page's address. */
    static String query(Intent i) { String q = i.getStringExtra("query"); return q == null ? "" : q; }
}
