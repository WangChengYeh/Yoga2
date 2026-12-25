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
 *
 * #1785: some phones report normal mode first when a call ends, then put our still-held call mode back. Normal mode during a
 * call is therefore not the end of our request: only normal mode outside a call is (and our own normalMode). Otherwise
 * our own call mode coming back after that report would read as another app's call, and listening would wait for ever.
 * What CallAudio does on a change, and in which order, is here too (apply), tested alone.
 *
 * Another app's call can start while our own call mode is on: the mode stays 「communication」 and nothing is reported. What tells
 * then is another recorder with the call microphone (otherRecords). Either of the two is a call; it is over when both are gone.
 */
final class PhoneCall {
    static final int TAKEN = 1, GIVEN_BACK = -1, SAME = 0;
    private final int normal, communication;
    private boolean busy, held, byMode, byRecorder;

    /** normal, communication: AudioManager.MODE_NORMAL and MODE_IN_COMMUNICATION. */
    PhoneCall(int normal, int communication) { this.normal = normal; this.communication = communication; }

    /** The phone's mode is now mode; ours: the app itself put the phone in call mode for listening.
     *  TAKEN when a call starts using the audio, GIVEN_BACK when it is over, SAME otherwise. */
    int modeChanged(int mode, boolean ours) {
        if (mode == normal && !busy) held = false;   // no call and no call mode: no request of ours is on it (#1785: during a call it still is)
        byMode = mode != normal && !(mode == communication && ours);
        return settle();
    }

    /** Another app records with the call microphone (true), or no longer does. */
    int otherRecords(boolean now) { byRecorder = now; return settle(); }

    private int settle() {
        boolean now = byMode || byRecorder;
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
    String why() { return byRecorder ? byMode ? "mode, microphone" : "microphone" : byMode ? "mode" : "none"; }

    /** What the page is told, as in every app: window.__yoga2Call, then the 'app-call' event (docs/VOICE.md). */
    static String page(boolean on) { return "window.__yoga2Call=" + on + ";window.dispatchEvent(new CustomEvent('app-call',{detail:{on:" + on + "}}))"; }

    /** #1785: what CallAudio does on a change, in this order. */
    interface Steps {
        /** Our state and volume let go, the mode untouched (it is the phone app's now). */
        void letStateGo();
        /** The page's listening told: held (taken) or started again (not taken); this can enter call mode at once. */
        void tell(boolean taken);
        /** Listening in call mode now (CallAudio.active). */
        boolean listening();
        /** The phone put back to normal by us, our request let go (CallAudio.normalMode). */
        void normalMode();
    }

    /** #1785: taken: let our state go, then tell. Given back: tell first (listening may take call mode up again), then, if it
     *  did not, let our request go (letGoAfterCall); in the other order the mode would be dropped under a listening round. */
    void apply(int change, Steps steps) {
        if (change == SAME) return;
        if (change == TAKEN) steps.letStateGo();
        steps.tell(change == TAKEN);
        if (change == GIVEN_BACK && letGoAfterCall(steps.listening())) steps.normalMode();
    }
}
