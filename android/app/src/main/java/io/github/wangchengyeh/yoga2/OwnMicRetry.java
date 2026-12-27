package io.github.wangchengyeh.yoga2;

/**
 * #1670 (4), #1627: when the recognizer would not read the app's own (echo-cancelled) sound, listen the old way
 * for a few rounds, then try the app's sound again. One 4 s misjudgement no longer lasts until the app is closed.
 * Each refusal in a row doubles the rounds (4, 8, 16 … at most 64); a round the app's sound worked, or the app
 * leaving the front, starts over. Plain Java so tests/java/OwnMicRetryTest.java can run it.
 */
final class OwnMicRetry {
    static final int FIRST = 4, MOST = 64;
    static final int STUMBLES = 3;
    private int wait, next = FIRST, stumbles;

    /** At the start of each round: may the recognizer be given the app's sound this round? */
    boolean tryOwn() {
        if (wait == 0) return true;
        wait--;
        return false;
    }

    /** The recognizer did not read the app's sound: the old way for the next rounds. */
    void refused() { wait = next; next = Math.min(next * 2, MOST); }

    /** #2893: the service was gone or still at the round before, and refused nothing: the app's sound once more, a moment later. Three times in a row, and it counts as refused.
     *  The service opening the microphone itself takes the phone's sound for itself: the show's music stopped for seconds, with its beep at every round. */
    boolean onceMore() { if (++stumbles > STUMBLES) { stumbles = 0; return false; } return true; }
    /** How long a moment is, in ms. */
    int pause() { return 150 * stumbles; }
    /** The recognizer listens. */
    void ready() { stumbles = 0; }

    /** The app's sound reached the recognizer (it heard something). */
    void worked() { next = FIRST; }

    /** The app left the front: try the app's sound again on the next round. */
    void reset() { wait = stumbles = 0; next = FIRST; }

    boolean waiting() { return wait > 0; }
}
