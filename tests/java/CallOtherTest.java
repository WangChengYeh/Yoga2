package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.os.Looper;

/** Another app's call (LINE, or an AI talked to by voice) and the app's listening, on one phone: the real CallAudio over a small Android
 *  (tests/call-release.test.js). */
public final class CallOtherTest {
    static final int COMMUNICATION = 3, MIC = 1, RECOGNITION = 6, CALL = 7;
    static String told = "";
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what + " (told: " + told + ")"); }
    static CallAudio on(Context phone) { told = ""; CallAudio c = new CallAudio(phone); c.onCall(taken -> told += taken ? "taken " : "back "); return c; }
    /** Past the moment the phone is given to change its mode. */
    static void later(CallAudio c) throws Exception { Thread.sleep(CallAudio.letGoMs + 50); c.look(); Looper.run(); }

    public static void main(String[] args) throws Exception {
        CallAudio.letGoMs = 150;
        // Listening in our own call mode with our own recorder: no call.
        Context phone = new Context(); CallAudio c = on(phone); c.enter(); CallAudio.OURS.add(11); phone.audio.records(CALL, 11, true); Looper.run(); later(c);
        check(told.isEmpty() && !c.callBusy() && c.active(), "our own microphone is not a call");
        // Another app records, in no call (an AI talked to by voice, a voice note): Yoga's recorder would leave it with silence. It is theirs, and its pauses too.
        OtherRecorders.lingerMs = 80; CallAudio.serviceEndsMs = 80;
        for (int source : new int[] { RECOGNITION, MIC }) {
            phone.audio.records(source, 21, true); Looper.run(); check(told.equals("taken ") && c.callBusy() && !c.active() && phone.audio.getMode() == 0, "another app's microphone, " + source + ": ours shut, no call mode");
            phone.audio.records(CALL, 11, false); phone.audio.records(source, 21, false); Looper.run(); check(told.equals("taken ") && c.callBusy(), "it talks now, and listens again in a moment");
            phone.audio.records(source, 23, true); Looper.run(); phone.audio.records(source, 23, false); Looper.run(); check(told.equals("taken "), "once for all its turns");
            Thread.sleep(100); c.look(); Looper.run(); check(told.equals("taken back ") && !c.callBusy(), "it is over");
            told = ""; c.enter(); phone.audio.records(CALL, 11, true); Looper.run(); check(told.isEmpty() && c.active(), "listening again");
        }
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

        // The app is opened while the person talks to an AI: no microphone of ours, from the first moment.
        phone = new Context(); phone.audio.records(RECOGNITION, 30, true); c = on(phone); check(c.callBusy(), "recording from before"); c.enter(); check(!c.active() && phone.audio.getMode() == 0, "left alone"); c.release();

        // The phone's recognition service has the microphone itself, or may have: its recorder is no other app's, nor what is left of it as it ends.
        for (int kind : new int[] { OtherRecorders.ITS_OWN, OtherRecorders.UNSURE }) {
            phone = new Context(); c = on(phone); CallAudio.service(kind); phone.audio.records(RECOGNITION, 31, true); Looper.run(); check(told.isEmpty(), "the recognizer's own");
            CallAudio.service(OtherRecorders.NOT_ON); c.look(); Looper.run(); check(told.isEmpty(), "on its way out"); phone.audio.records(RECOGNITION, 31, false); Looper.run(); Thread.sleep(120); c.look(); Looper.run(); check(told.isEmpty() && !c.callBusy(), "gone");
            // One that is still there then is another app's.
            CallAudio.service(kind); phone.audio.records(RECOGNITION, 32, true); Looper.run(); check(told.isEmpty(), "not known yet"); CallAudio.service(OtherRecorders.NOT_ON); Thread.sleep(120); c.look(); Looper.run(); check(told.equals("taken "), "still there: another app's"); c.release();
        }
        // It is known to read the sound we record: then the recorder is another app's at once.
        phone = new Context(); c = on(phone); CallAudio.service(OtherRecorders.UNSURE); phone.audio.records(RECOGNITION, 33, true); Looper.run(); check(told.isEmpty(), "not known yet"); CallAudio.serviceReadsOurs(); c.look(); Looper.run(); check(told.equals("taken "), "not the service's"); c.release();

        // The page itself opens the microphone (the phone's own question, the self-test's measuring): ours, though its session is not told. Another app's from before, or the next one, is still theirs.
        phone = new Context(); c = on(phone); CallAudio.pageOpens(); phone.audio.records(MIC, 41, true); Looper.run(); check(told.isEmpty() && !c.callBusy(), "the page's own");
        phone.audio.records(MIC, 42, true); Looper.run(); check(told.equals("taken "), "one more is another app's"); c.release();
        phone = new Context(); phone.audio.records(MIC, 43, true); c = on(phone); CallAudio.pageOpens(); phone.audio.records(MIC, 44, true); Looper.run(); check(c.callBusy(), "one from before is not the page's"); c.release();

        check(PhoneCall.page(true).equals("window.__yoga2Call=true;window.dispatchEvent(new CustomEvent('app-call',{detail:{on:true}}))"), "what the page gets");
        System.out.println("ok");
    }
}
