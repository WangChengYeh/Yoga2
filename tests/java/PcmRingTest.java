package io.github.wangchengyeh.yoga2;

/** #1632: the kept microphone's ring (run by tests/pcm-ring.test.js with javac). */
public final class PcmRingTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static short[] count(int from, int n) { short[] s = new short[n]; for (int i = 0; i < n; i++) s[i] = (short) (from + i); return s; }
    public static void main(String[] args) throws Exception {
        PcmRing ring = new PcmRing(100);
        check(ring.roundStart(-1, 50) == 0, "a fresh microphone: from the start");
        ring.write(count(0, 30), 30);
        long[] at = { ring.roundStart(-1, 50) }; short[] to = new short[20];
        check(at[0] == 0, "the first round hears everything so far");
        check(ring.read(at, to, 0) == 20 && to[0] == 0 && to[19] == 19 && at[0] == 20, "reads in order");
        check(ring.read(at, to, 0) == 10 && to[9] == 29 && at[0] == 30, "then the rest");
        check(ring.read(at, to, 30) == 0 && at[0] == 30, "nothing new: waits, then none");
        // The round ends at 30; 0.4 s of sound comes while the page starts the next round.
        ring.write(count(30, 40), 40);
        check(ring.roundStart(30, 50) == 30, "the next round starts where the last ended: the gap is heard, nothing twice");
        check(ring.roundStart(30, 25) == 45, "but at most `most` samples back");
        check(ring.roundStart(-1, 50) == 20, "no round before: the last `most` samples");
        // A reader that fell behind is moved up to the oldest kept sample.
        ring.write(count(70, 100), 100);
        at[0] = 10; check(ring.read(at, to, 0) == 20 && to[0] == 70 && at[0] == 90, "behind: from the oldest kept");
        check(ring.roundStart(5, 50) == 120, "a long-ago end: never before the oldest kept or `most` back");
        // A silent round ended at 170 (all read); 10 more came before the next round.
        ring.write(count(170, 10), 10);
        check(ring.afterQuiet(170, 40, 20, 50) == 130, "right after a silent round: its last sound again, a word begun there is whole");
        check(ring.afterQuiet(150, 40, 20, 25) == 155, "later than that: as after any round");
        check(ring.afterQuiet(170, 500, 20, 50) == 80, "never before the oldest kept");
        check(ring.afterQuiet(-1, 40, 20, 50) == 130, "no round before: the last `most`");
        // A reader waiting is woken by a write.
        long[] w = { ring.end() }; short[] got = new short[5];
        Thread t = new Thread(() -> { try { Thread.sleep(50); } catch (InterruptedException ignored) { } ring.write(count(500, 5), 5); });
        t.start(); long t0 = System.currentTimeMillis();
        check(ring.read(w, got, 2000) == 5 && got[0] == 500, "woken by new sound");
        check(System.currentTimeMillis() - t0 < 1500, "without waiting the whole time");
        t.join();
        System.out.println("ok");
    }
}
