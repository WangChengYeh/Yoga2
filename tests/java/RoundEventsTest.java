package io.github.wangchengyeh.yoga2;

/** Issue 1745: a listening round's start and audiostart go to the page once (run by tests/android-voice.test.js with javac). */
public final class RoundEventsTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        RoundEvents r = new RoundEvents();
        check(r.first("start", 1), "issue 1745: asking for the microphone starts round 1");
        check(!r.first("start", 1), "issue 1745: allowed, the recognizer ready: no second start");
        check(r.first("audiostart", 1) && !r.first("audiostart", 1), "issue 1745: audiostart once");
        check(!r.first("start", 1) && !r.first("audiostart", 1), "issue 1745: held for a call and started again: nothing again");
        check(r.first("start", 2) && r.first("audiostart", 2), "issue 1745: the next round starts afresh");
        System.out.println("ok");
    }
}
