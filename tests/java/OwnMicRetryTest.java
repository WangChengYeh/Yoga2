package io.github.wangchengyeh.yoga2;

/** #1670 (4): a refusal of the app's sound lasts some rounds, not until the app is closed
 *  (run by tests/own-mic-retry.test.js with javac). */
public final class OwnMicRetryTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static int oldRounds(OwnMicRetry r) { int n = 0; while (!r.tryOwn()) n++; return n; }
    public static void main(String[] args) {
        OwnMicRetry r = new OwnMicRetry();
        check(r.tryOwn() && r.tryOwn(), "the app's sound is tried while nothing was refused");
        r.refused();
        check(oldRounds(r) == OwnMicRetry.FIRST, "one refusal: the old way for " + OwnMicRetry.FIRST + " rounds, then the app's sound again");
        r.refused(); check(oldRounds(r) == 8, "refused again in a row: twice as many rounds");
        for (int i = 0; i < 10; i++) r.refused();
        check(oldRounds(r) == OwnMicRetry.MOST, "never more than " + OwnMicRetry.MOST + " rounds");
        r.worked(); r.refused();
        check(oldRounds(r) == OwnMicRetry.FIRST, "after a round the app's sound worked, a refusal starts over");
        r.refused(); r.refused(); r.reset();
        check(!r.waiting() && r.tryOwn(), "leaving the app: the app's sound is tried on the next round");
        r.refused(); check(oldRounds(r) == OwnMicRetry.FIRST, "and the rounds start over");
        // #2893: the service was only not there yet.
        for (int i = 1; i <= OwnMicRetry.STUMBLES; i++) check(r.onceMore() && r.tryOwn() && r.pause() == 150 * i, "a service that is gone or busy refused nothing: the app's sound once more");
        check(!r.onceMore(), "but not without end"); check(r.onceMore(), "and counted anew"); r.onceMore(); r.ready();
        for (int i = 0; i < OwnMicRetry.STUMBLES; i++) check(r.onceMore(), "a round that listened starts the count over");
        System.out.println("ok");
    }
}
