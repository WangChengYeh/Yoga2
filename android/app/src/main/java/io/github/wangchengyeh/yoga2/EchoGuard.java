package io.github.wangchengyeh.yoga2;

/**
 * #1629 / #1630: when are words heard while the coach speaks most likely her own? Only when her voice can reach the
 * microphone uncancelled: no echo canceller on the sound (the recognizer's own microphone) and no headphones. Then a short
 * command (「暫停」「繼續」, in her own lines) is dropped; longer sentences go to the page's echo filter. With headphones on
 * her voice cannot reach the microphone, so the person's own 「暫停」 is kept (before, it was dropped). Plain Java, tested
 * alone (tests/java/EchoGuardTest.java).
 */
final class EchoGuard {
    static final int SHORT = 4;
    private EchoGuard() { }

    /** echoCancelled: the app records with the echo canceller (or its own recognizer listens); headphones: on at the round's start. */
    static boolean drop(boolean echoCancelled, boolean headphones, boolean coachSpeaking, String text) {
        return !echoCancelled && !headphones && coachSpeaking && text.replaceAll("\\s", "").length() <= SHORT;
    }
}
