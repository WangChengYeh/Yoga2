package io.github.wangchengyeh.yoga2;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * #1657: how the page learns it is in the app. Each page the app serves gets one classic script as the first thing in its
 * head, before the import map and every module: window.__yoga2App and the speech, voice and AI shims are then there before
 * any of the page's code runs, on every WebView (before, an old WebView without document-start scripts got them only as
 * the page started, which could come after src/app.js, and the app then acted as the web version). Plain Java, tested
 * alone (tests/java/AppHeadTest.java).
 */
final class AppHead {
    /** Where the page's first script is served (same origin, so no inline script and no escaping of the shims). */
    static final String SCRIPT = "/__yoga2-app.js";
    static final String TAG = "<script src=\"" + SCRIPT + "\"></script>";

    private AppHead() { }

    /** The asset path (as the loader gives it, without the leading slash) is a page that must get the script. */
    static boolean isPage(String path) {
        return path.isEmpty() || path.endsWith("/") || path.toLowerCase(Locale.ROOT).endsWith(".html");
    }

    /** The page with the app's script first in its head (no head tag: after the html tag or doctype, else at the start). */
    static String withAppScript(String html) {
        String lower = html.toLowerCase(Locale.ROOT);
        int at = -1;
        for (int from = 0; (from = lower.indexOf("<head", from)) >= 0; from += 5) {
            char next = from + 5 < lower.length() ? lower.charAt(from + 5) : '>';
            if (next == '>' || Character.isWhitespace(next)) { at = lower.indexOf('>', from); break; }   // not <header>
        }
        if (at < 0) at = tagEnd(lower, "<html");       // no head: after <html ...>, or after the doctype (never before it:
        if (at < 0) at = tagEnd(lower, "<!doctype");   // a script before the doctype puts the page in quirks mode)
        return html.substring(0, at + 1) + TAG + html.substring(at + 1);
    }

    /** A stream to its end, as UTF-8 text. Read in a loop: InputStream.readAllBytes() is only there from Android 13 (API 33),
     *  and on Android 12, the oldest the app runs on, it ended the app as it started. */
    static String text(InputStream in) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) >= 0; ) all.write(part, 0, n);
        return new String(all.toByteArray(), StandardCharsets.UTF_8);
    }

    private static int tagEnd(String lower, String open) {
        int from = lower.indexOf(open);
        return from < 0 ? -1 : lower.indexOf('>', from);
    }
}
