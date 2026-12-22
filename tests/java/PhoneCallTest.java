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
        // Issue 1744: a call rings while we listen; we let our state go but keep our request for call mode; the call ends
        // and Android gives call mode back to our request: that is the call's end, not another call.
        PhoneCall c = new PhoneCall(NORMAL, IN_COMMUNICATION);
        c.held(true); check(c.modeChanged(IN_COMMUNICATION) == PhoneCall.SAME && !c.busy(), "issue 1744: our call mode while listening");
        check(c.modeChanged(RINGTONE) == PhoneCall.TAKEN && c.busy(), "issue 1744: the call rings");
        check(c.modeChanged(IN_CALL) == PhoneCall.SAME, "issue 1744: answered");
        check(c.modeChanged(IN_COMMUNICATION) == PhoneCall.GIVEN_BACK && !c.busy(), "issue 1744: hung up, our call mode given back: listening comes back");
        check(!c.letGoAfterCall(true), "issue 1744: listening took it up again: keep call mode");
        check(c.letGoAfterCall(false), "issue 1744: not listening (paused): the phone is put back to normal by us");
        c.held(false); check(!c.letGoAfterCall(false), "issue 1744: once let go, nothing more to do");
        // Another app's call mode while ours is not held is still a call; the phone back to normal clears any stale request.
        check(c.modeChanged(IN_COMMUNICATION) == PhoneCall.TAKEN, "issue 1744: another app's call mode, ours not held");
        c.held(true); check(c.modeChanged(NORMAL) == PhoneCall.GIVEN_BACK && c.held(), "issue 1785: normal mode reported as a call ends: our request is still held");
        c.held(true); check(c.modeChanged(NORMAL) == PhoneCall.SAME && !c.held(), "issue 1744: normal mode outside a call: no request of ours left on it");

        // Issue 1785: a phone that reports normal mode first when the call ends, then puts our still-held call mode back.
        PhoneCall d = new PhoneCall(NORMAL, IN_COMMUNICATION);
        d.held(true); d.modeChanged(IN_COMMUNICATION);
        check(d.modeChanged(RINGTONE) == PhoneCall.TAKEN, "issue 1785: the call rings");
        check(d.modeChanged(NORMAL) == PhoneCall.GIVEN_BACK && d.held(), "issue 1785: normal first: the call is over, our request still held");
        check(d.modeChanged(IN_COMMUNICATION) == PhoneCall.SAME && !d.busy(), "issue 1785: our call mode put back is ours, not another app's call");
        // The same, and this round does not take call mode (headphones on, or paused): our request is let go at the end of the
        // call, so the phone has nothing of ours to put back.
        Log log = new Log(false);
        PhoneCall e = new PhoneCall(NORMAL, IN_COMMUNICATION);
        e.held(true); e.modeChanged(IN_COMMUNICATION);
        e.apply(e.modeChanged(RINGTONE), log); check(log.said.equals("let tell:taken "), "issue 1785: taken: our state let go first, then the page told: " + log.said);
        log.said = ""; e.apply(e.modeChanged(NORMAL), log);
        check(log.said.equals("tell:back normal "), "issue 1785: given back, listening not in call mode: told, then our request let go: " + log.said);
        e.held(false);   // what CallAudio.normalMode does
        check(e.modeChanged(IN_COMMUNICATION) == PhoneCall.TAKEN, "issue 1785: after that, call mode is another app's");
        // Given back and listening takes call mode up again while being told: the mode is kept (told first, then asked).
        Log back = new Log(true);
        PhoneCall f = new PhoneCall(NORMAL, IN_COMMUNICATION);
        f.held(true); f.modeChanged(IN_COMMUNICATION); f.apply(f.modeChanged(RINGTONE), back);
        back.said = ""; f.apply(f.modeChanged(IN_COMMUNICATION), back);
        check(back.said.equals("tell:back "), "issue 1785: listening came back in call mode: our request kept: " + back.said);
        back.said = ""; f.apply(f.modeChanged(IN_COMMUNICATION), back); check(back.said.isEmpty(), "issue 1785: nothing changed: nothing done");
        System.out.println("ok");
    }

    /** CallAudio's steps written down in order; listening: whether telling the page starts listening in call mode. */
    static final class Log implements PhoneCall.Steps {
        final boolean startsInCallMode; boolean listening; String said = "";
        Log(boolean startsInCallMode) { this.startsInCallMode = startsInCallMode; }
        public void letStateGo() { said += "let "; listening = false; }
        public void tell(boolean taken) { said += taken ? "tell:taken " : "tell:back "; if (!taken) listening = startsInCallMode; }
        public boolean listening() { return listening; }
        public void normalMode() { said += "normal "; }
    }
}
