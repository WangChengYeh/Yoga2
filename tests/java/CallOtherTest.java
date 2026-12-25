package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.os.Looper;

/** Another app's call (LINE, or an AI talked to by voice) and the app's listening, on one phone: the real CallAudio over a small Android
 *  (tests/call-release.test.js). */
public final class CallOtherTest {
    static final int COMMUNICATION = 3, RECOGNITION = 6, CALL = 7;
    static String told = "";
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what + " (told: " + told + ")"); }
    static CallAudio on(Context phone) { told = ""; CallAudio c = new CallAudio(phone); c.onCall(taken -> told += taken ? "taken " : "back "); return c; }
    /** Past the moment the phone is given to change its mode. */
    static void later(CallAudio c) throws Exception { Thread.sleep(1250); c.look(); Looper.run(); }

    public static void main(String[] args) throws Exception {
        // Listening in our own call mode with our own recorder: no call.
        Context phone = new Context(); CallAudio c = on(phone); c.enter(); CallAudio.OURS.add(11); phone.audio.records(CALL, 11, true); Looper.run(); later(c);
        check(told.isEmpty() && !c.callBusy() && c.active(), "our own microphone is not a call");
        // Another app only takes notes, or listens for its own command: no call.
        phone.audio.records(RECOGNITION, 21, true); Looper.run(); check(told.isEmpty(), "a recorder that is no call"); phone.audio.records(RECOGNITION, 21, false);
        // LINE is answered: the mode was call mode already, so nothing but its recorder tells.
        phone.audio.theirCallMode(true); Looper.run(); check(told.isEmpty(), "no change of the mode to go by");
        phone.audio.records(CALL, 22, true); Looper.run();
        check(told.equals("taken ") && c.callBusy() && !c.active() && !CallAudio.on, "the call has the microphone, and call mode is no longer ours");
        phone.audio.records(CALL, 11, false); Looper.run(); later(c);
        // Muted in LINE: its recorder stops, the call goes on.
        phone.audio.records(CALL, 22, false); Looper.run(); check(told.equals("taken ") && c.callBusy(), "muted is not hung up");
        phone.audio.theirCallMode(false); Looper.run(); check(told.equals("taken back ") && !c.callBusy(), "hung up: once, and listening may come back");
        c.enter(); Looper.run(); check(c.active() && !c.callBusy(), "listening again"); c.release(); Looper.run();
        check(phone.audio.watchers() == 0 && phone.audio.recorderWatchers() == 0, "closed: nothing followed any more");

        // The phone goes into call mode only once our recorder is on, later than any wait (Pixel 7): still our own.
        phone = new Context(); c = on(phone); phone.audio.slow = true; c.enter(); CallAudio.OURS.add(12); phone.audio.records(CALL, 12, true); Looper.run(); later(c);
        phone.audio.arrive(); Looper.run(); check(told.isEmpty() && !c.callBusy() && c.active(), "our own call mode, come late, is no call"); c.release();

        // Listening is let go and the phone still reads call mode for a moment (Pixel 7): our own, not another app's.
        phone = new Context(); c = on(phone); c.enter(); Looper.run(); phone.audio.slow = true; c.leaveNow(); Looper.run();
        check(told.isEmpty() && !c.callBusy(), "our own call mode, on its way out, is no call");
        phone.audio.arrive(); Looper.run(); later(c); check(told.isEmpty() && !c.callBusy(), "and gone"); c.release();

        // In a call already when the app is opened.
        phone = new Context(); phone.audio.theirCallMode(true); c = on(phone); check(c.callBusy(), "a call from before");
        c.enter(); check(!c.active(), "no call mode of ours in it"); phone.audio.theirCallMode(false); Looper.run(); check(told.equals("back ") && !c.callBusy(), "its end is told"); c.release();

        // The recognition service has the microphone itself: its recorder is no call.
        phone = new Context(); c = on(phone); CallAudio.serviceRecords = true; phone.audio.records(CALL, 31, true); Looper.run(); check(told.isEmpty(), "the recognizer's own"); CallAudio.serviceRecords = false; c.release();

        check(PhoneCall.page(true).equals("window.__yoga2Call=true;window.dispatchEvent(new CustomEvent('app-call',{detail:{on:true}}))"), "what the page gets");
        System.out.println("ok");
    }
}
