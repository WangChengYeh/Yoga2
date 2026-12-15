package io.github.wangchengyeh.yoga2;

import java.util.concurrent.atomic.AtomicInteger;

/** Issue 677: rounds started over and over, one held far past the limit: never two recorders at once
 *  (run by tests/speech-gate.test.js with javac). */
public final class MicGateTest {
    public static void main(String[] args) throws Exception {
        MicGate gate = new MicGate(); AtomicInteger open = new AtomicInteger(), most = new AtomicInteger(), refused = new AtomicInteger();
        Runnable round = () -> {
            try {
                if (!gate.hold(50)) { refused.incrementAndGet(); return; }
                try { most.accumulateAndGet(open.incrementAndGet(), Math::max); Thread.sleep(5); } finally { open.decrementAndGet(); gate.letGo(); }
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        };
        // An old round that lets go only after 300 ms, six times the limit.
        Thread slow = new Thread(() -> { try { gate.hold(0); most.accumulateAndGet(open.incrementAndGet(), Math::max); Thread.sleep(300); open.decrementAndGet(); gate.letGo(); } catch (InterruptedException e) { } });
        slow.start(); Thread.sleep(20);
        Thread late = new Thread(round); late.start(); late.join();
        if (refused.get() != 1) throw new AssertionError("the round after a slow one is refused, not opened alongside it");
        slow.join();
        Thread[] many = new Thread[40];
        for (int i = 0; i < many.length; i++) { many[i] = new Thread(round); many[i].start(); }
        for (Thread t : many) t.join();
        if (most.get() != 1) throw new AssertionError("at most one recorder at a time, saw " + most.get());
        if (!gate.hold(0)) throw new AssertionError("every round let go");
        System.out.println("ok");
    }
}
