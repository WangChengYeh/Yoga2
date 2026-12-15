package io.github.wangchengyeh.yoga2;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/** One recorder at a time (issue 677, second review). A round holds the gate from before it opens the microphone
 *  until it has released it; the next round waits up to a limit and, if the last one still holds it, does not open
 *  the microphone at all (it ends as a round the page starts again) instead of recording alongside it. Plain Java,
 *  tested alone (tests/java/MicGateTest.java). */
final class MicGate {
    private final Semaphore one = new Semaphore(1);

    /** True when this round may open the microphone; it must call letGo() once it has released it. */
    boolean hold(long waitMs) throws InterruptedException { return one.tryAcquire(waitMs, TimeUnit.MILLISECONDS); }

    void letGo() { one.release(); }
}
