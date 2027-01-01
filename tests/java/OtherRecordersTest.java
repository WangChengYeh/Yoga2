package io.github.wangchengyeh.yoga2;

import java.util.List;

/** Whose is a recorder that is not ours: another app's, or the phone's recognition service's (OtherRecorders.java)? */
public final class OtherRecordersTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static int[] r(int source, int session) { return new int[] { source, session }; }
    public static void main(String[] args) {
        final int MIC = 1, RECOGNITION = 6, CALL = 7, HOTWORD = 1999, SCREEN = 8, OFF = OtherRecorders.NOT_ON, UNSURE = OtherRecorders.UNSURE, OWN = OtherRecorders.ITS_OWN;
        OtherRecorders o = new OtherRecorders();
        check(!o.look(List.of(), OFF, 0), "nobody"); check(!o.look(List.of(r(HOTWORD, 1), r(SCREEN, 2), r(4, 3)), OFF, 0), "the wake word, the phone's own sound and a call's two sides are not the microphone");
        for (int source : new int[] { 0, MIC, 5, RECOGNITION, CALL, 9, 10 }) check(new OtherRecorders().look(List.of(r(source, 1)), OFF, 0), "another app's, source " + source);
        // The service listens: one recorder may be its own, a second is not; what was there before it is another app's.
        check(!o.look(List.of(r(RECOGNITION, 5)), OWN, 0) && !o.look(List.of(r(CALL, 5)), OWN, 0), "its own"); check(!o.look(List.of(r(RECOGNITION, 5)), UNSURE, 0), "may be its own"); check(o.look(List.of(r(CALL, 5)), UNSURE, 0), "a call's, and the service gets its sound from us: another app's");
        o = new OtherRecorders(); check(o.look(List.of(r(RECOGNITION, 5), r(MIC, 6)), OWN, 0), "two: one is another app's"); check(o.look(List.of(r(MIC, 6)), OWN, 10), "ours has stopped for it: the one left is theirs");
        o = new OtherRecorders(); o.look(List.of(r(RECOGNITION, 7)), OFF, 0); check(o.look(List.of(r(RECOGNITION, 7)), UNSURE, 1), "known from before");
        // By turns: between two of them it stays theirs; a call is over when its recorder is gone.
        o = new OtherRecorders(); o.look(List.of(r(MIC, 8)), OFF, 1000); check(o.look(List.of(), OFF, 1001) && o.again(1001) > 0, "it talks"); check(o.look(List.of(), OFF, 1000 + OtherRecorders.lingerMs - 1), "still"); check(!o.look(List.of(), OFF, 1000 + OtherRecorders.lingerMs), "over"); check(o.again(99999) == 0, "nothing to wait for");
        o = new OtherRecorders(); o.look(List.of(r(CALL, 9)), OFF, 0); check(!o.look(List.of(), OFF, 1), "a call's");
        System.out.println("ok");
    }
}
