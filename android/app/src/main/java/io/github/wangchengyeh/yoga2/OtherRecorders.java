package io.github.wangchengyeh.yoga2;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Does another app use the microphone (an AI talked to by voice, a call, a voice note)? Then it is theirs (ChengYeh, 2026-12-26, 2027-01-01): Android gives two
 * apps' recorders sound one at a time, and ours, made for calls, goes before any other kind, so the other app heard nothing at all.
 * https://developer.android.com/media/platform/sharing-audio-input
 *
 * The one recorder that is neither ours nor another app's is the phone's own recognition service working for us. It is told apart without a name, which Android
 * does not give: a recorder seen while that service is not on, or while it is known to read our sound, is another app's; so is one of two.
 * Plain Java, tested alone (tests/java/OtherRecordersTest.java).
 */
final class OtherRecorders {
    /** The recognition service: not on, or it reads the sound we record; on, and not known yet whether it reads ours; records by itself. */
    static final int NOT_ON = 0, UNSURE = 1, ITS_OWN = 2;
    /** MediaRecorder.AudioSource: the ones that are the microphone. Not a call's two sides, the phone's own sound or its wake word. */
    private static final int DEFAULT = 0, MIC = 1, CAMCORDER = 5, RECOGNITION = 6, CALL = 7, UNPROCESSED = 9, PERFORMANCE = 10;
    static boolean microphone(int source) { return source == DEFAULT || source == MIC || source == CAMCORDER || source == RECOGNITION || source == CALL || source == UNPROCESSED || source == PERFORMANCE; }
    /** An AI that listens by turns shuts its recorder while it talks: it stays theirs so long after. A call needs none: the phone's mode tells its end. */
    static long lingerMs = 8000;

    private final Set<Integer> theirs = new HashSet<>();
    private boolean was;
    private long until = Long.MIN_VALUE;

    /** others: { source, session } of every recorder that is not ours. → is the microphone another app's? */
    boolean look(List<int[]> others, int service, long now) {
        Set<Integer> here = new HashSet<>();
        for (int[] r : others) if (microphone(r[0])) here.add(r[1]);
        theirs.retainAll(here);
        // It had it a moment ago and nobody of ours has listened since: what is there is theirs.
        if (was || service == NOT_ON || here.size() > 1) theirs.addAll(here);
        else if (service == UNSURE) for (int[] r : others) if (r[0] == CALL) theirs.add(r[1]);   // the service does not record as a call does
        for (int[] r : others) if (theirs.contains(r[1]) && r[0] != CALL) until = now + lingerMs;
        return was = !theirs.isEmpty() || now < until;
    }
    /** So long until it is worth looking again though no recorder comes or goes; 0: no need. */
    long again(long now) { return was && theirs.isEmpty() && now < until ? until - now + 50 : 0; }
}
