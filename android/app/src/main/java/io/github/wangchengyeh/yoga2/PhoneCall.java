package io.github.wangchengyeh.yoga2;

/**
 * #1635: is a call (ringing, answered, or another app's) using the phone's audio? Follows the phone's audio mode
 * (AudioManager.OnModeChangedListener). Our own call mode while listening (CallAudio) is not a call. A ringing call
 * shown as a banner does not take the app out of the front, so the page does not go quiet by itself: CallAudio and
 * SpeechBridge hear it from here. Plain Java, tested alone (tests/java/PhoneCallTest.java).
 */
final class PhoneCall {
    static final int TAKEN = 1, GIVEN_BACK = -1, SAME = 0;
    private final int normal, communication;
    private boolean busy;

    /** normal, communication: AudioManager.MODE_NORMAL and MODE_IN_COMMUNICATION. */
    PhoneCall(int normal, int communication) { this.normal = normal; this.communication = communication; }

    /** The phone's mode is now mode; ours: the app itself put the phone in call mode for listening.
     *  TAKEN when a call starts using the audio, GIVEN_BACK when it is over, SAME otherwise. */
    int modeChanged(int mode, boolean ours) {
        boolean now = mode != normal && !(mode == communication && ours);
        if (now == busy) return SAME;
        busy = now;
        return now ? TAKEN : GIVEN_BACK;
    }

    boolean busy() { return busy; }
}
