package io.github.wangchengyeh.yoga2;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * #1751: MainActivity's camera and microphone decisions, in plain Java so they run in tests (tests/java/PagePermissionTest.java,
 * tests/android-decisions.test.js). Only the app's own page may ask (#1581: and only when it needs them, never at the start);
 * the camera and the microphone are asked for each on their own, and one refused is not asked again; the page gets what
 * was allowed. The names are Android's (fixed by the API; the test compares them with the SDK when one is there).
 */
final class PagePermission {
    static final String VIDEO = "android.webkit.resource.VIDEO_CAPTURE", AUDIO = "android.webkit.resource.AUDIO_CAPTURE";
    static final String CAMERA = "android.permission.CAMERA", RECORD_AUDIO = "android.permission.RECORD_AUDIO";
    static final int GRANTED = 0;

    private PagePermission() { }

    /** Only the app's own page (MainActivity.ORIGIN) gets the camera or the microphone. */
    static boolean fromApp(String origin, String scheme, String host) { return origin.equals(scheme + "://" + host); }

    /** What Android must still be asked for the page's request: not what is allowed already, not what was refused. */
    static String[] need(String[] resources, boolean hasCamera, boolean hasMicrophone, Set<String> refused) {
        List<String> need = new ArrayList<>();
        for (String r : resources) {
            if (VIDEO.equals(r) && !hasCamera && !refused.contains(CAMERA) && !need.contains(CAMERA)) need.add(CAMERA);
            if (AUDIO.equals(r) && !hasMicrophone && !refused.contains(RECORD_AUDIO) && !need.contains(RECORD_AUDIO)) need.add(RECORD_AUDIO);
        }
        return need.toArray(new String[0]);
    }

    /** What the page is given: each allowed one on its own (empty: the request is denied). */
    static String[] grant(String[] resources, boolean hasCamera, boolean hasMicrophone) {
        List<String> ok = new ArrayList<>();
        for (String r : resources) {
            if (VIDEO.equals(r) && hasCamera) ok.add(r);
            if (AUDIO.equals(r) && hasMicrophone) ok.add(r);
        }
        return ok.toArray(new String[0]);
    }

    /** Android's answer: what the person refused. An empty answer is Android cancelling the request, not a no. */
    static void refusedIn(String[] asked, int[] results, Set<String> refused) {
        for (int i = 0; i < Math.min(asked.length, results.length); i++) if (results[i] != GRANTED) refused.add(asked[i]);
    }
}
