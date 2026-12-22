package io.github.wangchengyeh.yoga2;

import java.util.Arrays;
import java.util.List;

/** Issue 1751: TtsBridge's choices run for real (tests/android-decisions.test.js with javac). */
public final class VoicePickTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    // TextToSpeech's answers: country and variant available 2, country 1, language 0, missing data -1, not supported -2.
    static final int VARIANT = 2, COUNTRY = 1, LANGUAGE = 0, MISSING = -1, NOT = -2;

    public static void main(String[] args) {
        check(VoicePick.chinese(COUNTRY, NOT) && VoicePick.chinese(NOT, LANGUAGE) && VoicePick.chinese(VARIANT, VARIANT), "Taiwan or any Chinese");
        check(!VoicePick.chinese(MISSING, NOT), "issue 1631: no Chinese (data missing counts as none)");
        List<String> all = Arrays.asList("com.samsung.SMT", "com.google.android.tts", "com.samsung.SMT", "org.nobody");
        check(VoicePick.others(all, "com.samsung.SMT").equals(Arrays.asList("com.google.android.tts", "org.nobody")), "issue 1631: each other engine once, in order");
        check(VoicePick.others(Arrays.asList("only"), "only").isEmpty(), "only the default: nothing else to try");
        check(VoicePick.speakError(LANGUAGE, NOT) == null && VoicePick.speakError(NOT, COUNTRY) == null && VoicePick.speakError(NOT, LANGUAGE) == null, "a Chinese voice: no error");
        check(VoicePick.NO_CHINESE.equals(VoicePick.speakError(NOT, MISSING)), "issue 1631: no Chinese voice: the page is told");
        System.out.println("ok");
    }
}
