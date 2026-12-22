package io.github.wangchengyeh.yoga2;

/**
 * #1635: is a call (ringing, answered, or another app's) using the phone's audio? Follows the phone's audio mode
 * (AudioManager.OnModeChangedListener). Our own call mode while listening (CallAudio) is not a call. A ringing call
 * shown as a banner does not take the app out of the front, so the page does not go quiet by itself: CallAudio and
 * SpeechBridge hear it from here. Plain Java, tested alone (tests/java/PhoneCallTest.java).
 *
 * #1744: when a call rings, CallAudio lets its state go but keeps its request for call mode (setting the mode then would
 * fight the phone app). When the call ends, Android gives the mode back to the request still held: ours. So whether our
 * request is held is kept here, not only whether we are listening: our own call mode coming back is the call's end.
 */
final class PhoneCall {
    static final int TAKEN = 1, GIVEN_BACK = -1, SAME = 0;
    private final int normal, communication;
    private boolean busy, held;

    /** normal, communication: AudioManager.MODE_NORMAL and MODE_IN_COMMUNICATION. */
    PhoneCall(int normal, int communication) { this.normal = normal; this.communication = communication; }

    /** The phone's mode is now mode; ours: the app itself put the phone in call mode for listening.
     *  TAKEN when a call starts using the audio, GIVEN_BACK when it is over, SAME otherwise. */
    int modeChanged(int mode, boolean ours) {
        if (mode == normal) held = false;          // the phone is in no call mode: no request of ours is on it
        boolean now = mode != normal && !(mode == communication && ours);
        if (now == busy) return SAME;
        busy = now;
        return now ? TAKEN : GIVEN_BACK;
    }

    /** #1744: as above, ours known from our request for call mode (held), whether or not we are listening now. */
    int modeChanged(int mode) { return modeChanged(mode, held && mode == communication); }

    /** Our request for call mode: made (CallAudio.enter) or let go (CallAudio set the mode back to normal). */
    void held(boolean held) { this.held = held; }
    boolean held() { return held; }

    /** #1744: the call gave the audio back and our request still holds call mode, but we are not listening (listening): the
     *  phone must be put back to normal by us, or it stays in call mode (volume keys on the call volume) until the app closes. */
    boolean letGoAfterCall(boolean listening) { return held && !busy && !listening; }

    boolean busy() { return busy; }
}
