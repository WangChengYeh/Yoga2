package io.github.wangchengyeh.yoga2;

/**
 * #2860: when a spoken sentence is over, for a recognizer that reads the app's own sound and never says so itself (Google's on a Pixel 7,
 * Android 17: 17 s of quiet after 「slow down」, and still only half-heard words). The words have not changed for QUIET ms: its sound is
 * ended, so that it answers; it has not answered ANSWER ms later: the words it wrote are the sentence. A recognizer that ends a sentence by itself does it
 * sooner, and none of this happens. Plain Java so tests/java/SentenceEndTest.java can run it; times are milliseconds of one clock.
 */
final class SentenceEnd {
    /** Longer than the breath between two words, shorter than somebody waits for an answer. */
    static final long QUIET = 1200, ANSWER = 1500;
    enum Step { WAIT, TELL, TAKE }
    private long since = -1;
    private boolean told;

    /** New words were written at `now`. Words that still come after it was told are the end of the same sentence: its time to answer begins again. */
    void words(long now) { since = now; }

    /** What to do now; TELL once a sentence. */
    Step next(long now) {
        if (since < 0 || now - since < (told ? ANSWER : QUIET)) return Step.WAIT;
        if (told) return Step.TAKE;
        told = true; since = now; return Step.TELL;
    }

    /** How long until it is worth asking again. */
    long until(long now) { return since < 0 ? QUIET : Math.max(1, since + (told ? ANSWER : QUIET) - now); }

    boolean told() { return told; }

    void reset() { since = -1; told = false; }
}
