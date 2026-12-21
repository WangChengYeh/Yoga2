package io.github.wangchengyeh.yoga2;

/** Issue 1635: a call rings, is answered or declined, or another app calls: the app knows when the audio is taken and
 *  given back, and its own call mode for listening is not a call (run by tests/phone-call.test.js with javac). */
public final class PhoneCallTest {
    // AudioManager's modes.
    static final int NORMAL = 0, RINGTONE = 1, IN_CALL = 2, IN_COMMUNICATION = 3, CALL_SCREENING = 4;
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        PhoneCall call = new PhoneCall(NORMAL, IN_COMMUNICATION);
        // The app listens: its own call mode, then back to normal: never a call.
        check(call.modeChanged(IN_COMMUNICATION, true) == PhoneCall.SAME && !call.busy(), "our call mode is not a call");
        check(call.modeChanged(NORMAL, false) == PhoneCall.SAME, "leaving it is nothing");
        // A call rings while the app listens (a banner: the app stays in front), is declined.
        call.modeChanged(IN_COMMUNICATION, true);
        check(call.modeChanged(RINGTONE, true) == PhoneCall.TAKEN && call.busy(), "ringing takes the audio");
        check(call.modeChanged(NORMAL, false) == PhoneCall.GIVEN_BACK && !call.busy(), "declined: given back");
        // Screened, rings, answered, hung up: taken once, given back once.
        check(call.modeChanged(CALL_SCREENING, false) == PhoneCall.TAKEN, "screening");
        check(call.modeChanged(RINGTONE, false) == PhoneCall.SAME, "then ringing: still the same call");
        check(call.modeChanged(IN_CALL, false) == PhoneCall.SAME, "answered: still the same call");
        check(call.modeChanged(NORMAL, false) == PhoneCall.GIVEN_BACK, "hung up");
        // Another app's call (LINE, WhatsApp): call mode that is not ours.
        check(call.modeChanged(IN_COMMUNICATION, false) == PhoneCall.TAKEN, "another app's call");
        check(call.modeChanged(NORMAL, false) == PhoneCall.GIVEN_BACK, "its end");
        System.out.println("ok");
    }
}
