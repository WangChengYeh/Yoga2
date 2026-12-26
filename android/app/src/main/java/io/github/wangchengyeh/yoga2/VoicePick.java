package io.github.wangchengyeh.yoga2;

import java.util.ArrayList;
import java.util.List;

/**
 * #1751: TtsBridge's choices, in plain Java so they run in tests (tests/java/VoicePickTest.java): whether an engine has
 * Chinese, which other installed engines to try when the phone's default has none (#1631), and the page's error when no
 * voice speaks Chinese (speaker.js then says where to add one). Answers are TextToSpeech's LANG_* (fixed by the API).
 */
final class VoicePick {
    /** TextToSpeech.LANG_AVAILABLE: the language works (the country ones are above it, missing data and not supported below). */
    static final int LANG_AVAILABLE = 0;
    /** The page's words for it: speaker.js says how to add a Chinese voice. */
    static final String NO_CHINESE = "language-unavailable";

    private VoicePick() { }

    /** Taiwan Chinese or any Chinese works. */
    static boolean chinese(int taiwan, int anyChinese) { return taiwan >= LANG_AVAILABLE || anyChinese >= LANG_AVAILABLE; }

    /** #1631: the installed engines to try, in order, after the default one (each once). */
    static List<String> others(List<String> engines, String defaultEngine) {
        List<String> others = new ArrayList<>();
        for (String e : engines) if (!e.equals(defaultEngine) && !others.contains(e)) others.add(e);
        return others;
    }

    /** privacy.html: no sentence goes to a voice on the network. Of the voices (language tags, and whether each needs the network) the first of this very language
     *  that is on the phone, else any Chinese one; -1: none, and the page is told how to add one. */
    static int onPhone(String tag, List<String> tags, List<Boolean> network) {
        int chinese = -1;
        for (int i = 0; i < tags.size(); i++) {
            if (network.get(i)) continue;
            if (tags.get(i).equalsIgnoreCase(tag)) return i;
            if (chinese < 0 && (tags.get(i).startsWith("zh") || tags.get(i).startsWith("cmn"))) chinese = i;
        }
        return chinese;
    }

    /** A sentence's language could not be set (the asked one, then any Chinese): the page is told, not left silent. */
    static String speakError(int asked, int anyChinese) { return asked < LANG_AVAILABLE && anyChinese < LANG_AVAILABLE ? NO_CHINESE : null; }
}
