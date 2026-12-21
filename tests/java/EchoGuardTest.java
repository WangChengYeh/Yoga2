package io.github.wangchengyeh.yoga2;

/** Issues 1629 and 1630: short words while the coach speaks are dropped only when her voice can reach the microphone
 *  uncancelled; with headphones on, the person's 「暫停」 is kept (run by tests/echo-guard.test.js with javac). */
public final class EchoGuardTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        // #1629: the recognizer's own microphone, speaker out loud, the coach speaking: her 「暫停」 is dropped.
        check(EchoGuard.drop(false, false, true, "暫停"), "Android 12 out loud: dropped");
        check(EchoGuard.drop(false, false, true, " 繼 續 "), "spaces do not count");
        check(!EchoGuard.drop(false, false, true, "我想換一個姿勢"), "a longer sentence goes to the page's echo filter");
        check(!EchoGuard.drop(false, false, false, "暫停"), "the coach is quiet: kept");
        check(!EchoGuard.drop(true, false, true, "暫停"), "echo cancelled: kept");
        // #1630: headphones on: the coach cannot reach the microphone, so the person's 「暫停」 is kept.
        check(!EchoGuard.drop(false, true, true, "暫停"), "headphones: the person's 暫停 is kept");
        System.out.println("ok");
    }
}
