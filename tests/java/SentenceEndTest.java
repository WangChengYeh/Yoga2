package io.github.wangchengyeh.yoga2;

/** #2860: the app ends a spoken sentence when the recognizer does not (run by tests/sentence-end.test.js with javac). */
public final class SentenceEndTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    public static void main(String[] args) {
        SentenceEnd s = new SentenceEnd();
        check(s.next(99999) == SentenceEnd.Step.WAIT, "nothing said: nothing ends");
        s.words(1000); s.words(1500);
        check(s.next(1500 + SentenceEnd.QUIET - 1) == SentenceEnd.Step.WAIT, "still speaking");
        check(s.until(1500) == SentenceEnd.QUIET, "looked at again when the quiet is long enough");
        check(s.next(1500 + SentenceEnd.QUIET) == SentenceEnd.Step.TELL, "the words stand still: the recognizer is told");
        long told = 1500 + SentenceEnd.QUIET;
        check(s.next(told + 1) == SentenceEnd.Step.WAIT, "told once, not again and again");
        s.words(told + 500);
        check(s.next(told + SentenceEnd.ANSWER) == SentenceEnd.Step.WAIT, "last words after it was told: a new wait for its answer");
        check(s.next(told + 500 + SentenceEnd.ANSWER) == SentenceEnd.Step.TAKE, "no answer: the words it wrote are taken");
        s.reset();
        check(s.next(told + 90000) == SentenceEnd.Step.WAIT, "a new round knows nothing of the last");
        s.words(100000);
        check(s.next(100000 + SentenceEnd.QUIET) == SentenceEnd.Step.TELL, "and ends its own sentence");
        System.out.println("ok");
    }
}
