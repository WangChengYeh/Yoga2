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
        List<String> tags = Arrays.asList("en-US", "zh-TW", "zh-CN", "zh-TW");
        check(VoicePick.onPhone("zh-TW", tags, Arrays.asList(false, true, false, false)) == 3, "issue 2774: the one on the phone, not the one on the network");
        check(VoicePick.onPhone("zh-TW", tags, Arrays.asList(false, true, false, true)) == 2, "issue 2774: else another Chinese one on the phone");
        check(VoicePick.onPhone("zh-TW", tags, Arrays.asList(false, true, true, true)) == -1, "issue 2774: only on the network: none");
        check(VoicePick.onPhone("zh-TW", Arrays.asList("en-US", "cmn-Hans-CN"), Arrays.asList(false, false)) == 1, "Chinese by its other name");
        check(VoicePick.onPhone("en-US", Arrays.asList("zh-TW", "en-US", "en-GB"), Arrays.asList(false, true, false)) == 2, "issue 2834: English: another English one on the phone, never a Chinese one");
        check(VoicePick.onPhone("en-US", Arrays.asList("zh-TW"), Arrays.asList(false)) == -1, "issue 2834: no English: the page is told");
        System.out.println("ok");
    }
}
