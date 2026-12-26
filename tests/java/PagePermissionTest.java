package io.github.wangchengyeh.yoga2;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Issue 1751: MainActivity's camera and microphone decisions run for real (tests/android-decisions.test.js with javac). */
public final class PagePermissionTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static boolean same(String[] a, String... b) { return Arrays.equals(a, b); }
    static final String V = PagePermission.VIDEO, A = PagePermission.AUDIO, CAM = PagePermission.CAMERA, MIC = PagePermission.RECORD_AUDIO;

    public static void main(String[] args) {
        String origin = "https://appassets.androidplatform.net";
        check(PagePermission.fromApp(origin, "https", "appassets.androidplatform.net"), "the app's own page may ask");
        check(!PagePermission.fromApp(origin, "https", "example.com") && !PagePermission.fromApp(origin, "http", "appassets.androidplatform.net"), "another page may not");

        Set<String> none = new HashSet<>();
        // #1581: nothing is asked unless the page asks (the request is empty at the start).
        check(same(PagePermission.need(new String[0], false, false, none)), "issue 1581: nothing asked for nothing");
        check(same(PagePermission.need(new String[]{V, A}, false, false, none), CAM, MIC), "both asked, each on its own");
        check(same(PagePermission.need(new String[]{V, A}, true, false, none), MIC), "the camera allowed already: only the microphone");
        check(same(PagePermission.need(new String[]{A, A}, false, false, none), MIC), "asked once");
        check(same(PagePermission.need(new String[]{"android.webkit.resource.PROTECTED_MEDIA_ID"}, false, false, none)), "nothing else is asked for");
        Set<String> noCamera = new HashSet<>(Arrays.asList(CAM));
        check(same(PagePermission.need(new String[]{V, A}, false, false, noCamera), MIC), "a refused camera is not asked again");

        // Issue 2797: after a no the person's own press asks once more; nothing else does.
        check(!PagePermission.pressedAgain(1000, 2000, 2100), "a touch before the no is not a new press");
        check(PagePermission.pressedAgain(9000, 2000, 9200), "a press after the no asks again");
        check(!PagePermission.pressedAgain(3000, 2000, 60000), "a request long after a touch is the program's own");
        // The page gets what is allowed: the camera kept when the microphone is refused.
        check(same(PagePermission.grant(new String[]{V, A}, true, false), V), "the camera without the microphone");
        check(same(PagePermission.grant(new String[]{V, A}, true, true), V, A), "both");
        check(same(PagePermission.grant(new String[]{V}, false, true)), "nothing allowed: denied");

        Set<String> refused = new HashSet<>();
        PagePermission.refusedIn(new String[]{CAM, MIC}, new int[0], refused);
        check(refused.isEmpty(), "an empty answer is Android cancelling, not a no");
        PagePermission.refusedIn(new String[]{CAM, MIC}, new int[]{PagePermission.GRANTED, -1}, refused);
        check(refused.equals(new HashSet<>(Arrays.asList(MIC))), "only the refused one is kept as refused");
        System.out.println("ok");
    }
}
