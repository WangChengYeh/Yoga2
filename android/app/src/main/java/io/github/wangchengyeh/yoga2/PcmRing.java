package io.github.wangchengyeh.yoga2;

/**
 * #1632: the last seconds of the microphone, for listening rounds that start after the sound did. Positions count
 * every sample written since the ring was made; a reader asks from a position and gets what is still kept.
 * Plain Java so tests/java/PcmRingTest.java can run it.
 */
final class PcmRing {
    private final short[] data;
    private long end;

    PcmRing(int capacity) { data = new short[capacity]; }

    /** Where the oldest kept sample is. */
    synchronized long start() { return Math.max(0, end - data.length); }
    /** Where the next sample will be written. */
    synchronized long end() { return end; }

    synchronized void write(short[] from, int n) {
        for (int i = 0; i < n; i++) data[(int) ((end + i) % data.length)] = from[i];
        end += n;
        notifyAll();
    }

    /**
     * Copies samples from at[0] (moved up to the oldest kept one when the reader fell behind) into `to`, waiting up
     * to `waitMs` when none are there yet. Moves at[0] past what was copied and returns how many.
     */
    synchronized int read(long[] at, short[] to, long waitMs) throws InterruptedException {
        long until = System.currentTimeMillis() + waitMs;
        while (end <= at[0]) {
            long left = until - System.currentTimeMillis();
            if (left <= 0) return 0;
            wait(left);
        }
        long from = Math.max(at[0], start());
        int n = (int) Math.min(to.length, end - from);
        for (int i = 0; i < n; i++) to[i] = data[(int) ((from + i) % data.length)];
        at[0] = from + n;
        return n;
    }

    /**
     * Where a new listening round starts reading: what came since the last round ended (nothing it already heard),
     * at most `most` samples back, never before the oldest kept one. lastEnd < 0: no round since the microphone opened.
     */
    synchronized long roundStart(long lastEnd, int most) {
        long from = Math.max(start(), end - most);
        return lastEnd >= 0 ? Math.max(from, lastEnd) : from;
    }

    /**
     * After a round that ended because nothing was said: its last `again` samples once more, when the next round starts at
     * most `gap` samples later. A word begun just then was in the old round's sound, but not yet in its text, and lost its start.
     */
    synchronized long afterQuiet(long lastEnd, int again, int gap, int most) {
        return lastEnd >= 0 && end - lastEnd <= gap ? Math.max(start(), lastEnd - again) : roundStart(lastEnd, most);
    }
}
