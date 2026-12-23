package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;

/**
 * Call mode while the app listens. A phone cancels its own speaker from the microphone fully only
 * in a call: with the call microphone alone, the coach's voice still leaked in garbled and ran
 * commands (OnePlus: 3 of 3 sentences heard; in call mode with the coach played as call audio: 0).
 * So while listening the phone is put in MODE_IN_COMMUNICATION on the speaker and the coach's voice
 * plays as call audio (TtsBridge). The volume keys then change the call volume, which is the
 * coach's volume here: the app keeps its own level for it and puts the phone's back on leaving.
 */
final class CallAudio {
    private static final String PREFS = "yoga2.audio", KEY = "coachCallVolume";
    private final Context context;
    private final AudioManager audio;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable leave = this::leaveAfterSentence;
    private final Runnable level = this::setCoachLevel;
    private void setCoachLevel() {
        if (!active || phoneVolume >= 0) return;
        try {
            int max = audio.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
            phoneVolume = audio.getStreamVolume(AudioManager.STREAM_VOICE_CALL);
            // The coach's level: what the person last set here; the first time, as loud as the media
            // volume is, and not under two thirds (a phone's call volume on the speaker is often low).
            int media = Math.round(max * (float) audio.getStreamVolume(AudioManager.STREAM_MUSIC) / Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)));
            int coach = prefs().getInt(KEY, Math.max(media, Math.round(max * 2 / 3f)));
            audio.setStreamVolume(AudioManager.STREAM_VOICE_CALL, Math.max(1, Math.min(max, coach)), 0);
        } catch (Exception ignored) { }
    }
    private boolean active;
    private int phoneVolume = -1;
    /** True while the coach's voice must play as call audio. */
    static volatile boolean on;

    /** #1635: the phone's calls (ringing, answered, another app's), from its audio mode. */
    private final PhoneCall call = new PhoneCall(AudioManager.MODE_NORMAL, AudioManager.MODE_IN_COMMUNICATION);
    /** Told on the main thread when a call takes the audio (true) and when it gives it back (false): SpeechBridge. */
    private java.util.function.Consumer<Boolean> onCall = taken -> { };

    CallAudio(Context context) {
        this.context = context.getApplicationContext(); audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        try { audio.addOnModeChangedListener(this.context.getMainExecutor(), watch); } catch (Exception ignored) { }
    }
    /** The phone keeps this until it is taken off, also after the screen it was made for is gone: a screen made again has a
     *  CallAudio of its own, and the old one would take the new one's call mode for a phone call and put `on` out. */
    private final AudioManager.OnModeChangedListener watch = this::modeChanged;
    private boolean released;
    /** The screen is closed: the phone gets its own sound back, and its calls are not followed here any more. */
    void release() {
        leaveNow(); released = true;
        try { audio.removeOnModeChangedListener(watch); } catch (Exception ignored) { }
    }

    void onCall(java.util.function.Consumer<Boolean> then) { onCall = then; }
    /** A call is using the phone's audio: no listening and no call mode of ours until it ends. */
    boolean callBusy() { return call.busy(); }

    /** #1635: a call rang (a banner: the app stays in front and the page goes on), was answered, or another app called. Our
     *  call mode is the phone app's now: our state and volume are let go without touching the mode, and listening waits;
     *  when the call is over, listening comes back (as the iPhone app does after an interruption). */
    private void modeChanged(int reported) {
        if (released) return;   // posted before it was taken off
        // The mode now, not the one reported: the report is posted, and our own call mode left meanwhile must not read as a call.
        int mode = audio.getMode();
        // #1744: ours is our request, held through a call, not only while listening. #1785: the steps and their order are
        // PhoneCall.apply's, tested alone.
        call.apply(call.modeChanged(mode), new PhoneCall.Steps() {
            @Override public void letStateGo() { let(false); }
            @Override public void tell(boolean taken) { onCall.accept(taken); }
            @Override public boolean listening() { return active; }
            @Override public void normalMode() { CallAudio.this.normalMode(); }
        });
    }

    /** Listening starts (or goes on): enter call mode, or stay in it. */
    void enter() {
        main.removeCallbacks(leave);
        if (released || !CallMode.enter(active, call.busy())) return;
        try {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION); call.held(true);
            // Out loud unless something is plugged in or paired: only replace the earpiece.
            AudioDeviceInfo now = audio.getCommunicationDevice();
            if (CallMode.toSpeaker(now == null ? CallMode.NONE : now.getType()))
                for (AudioDeviceInfo d : audio.getAvailableCommunicationDevices())
                    if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) { audio.setCommunicationDevice(d); break; }
            // The call volume is kept per output: set the coach's level once the speaker is the output.
            main.postDelayed(level, 500);
            active = true; on = true;
        } catch (Exception e) { leaveNow(); }
    }

    /** A sentence ended: the page usually listens again at once, so wait a moment before leaving. */
    void leaveSoon() { main.removeCallbacks(leave); main.postDelayed(leave, 4000); }
    /** #1634: the sentence being said was started as call audio; leaving now would move it to the earpiece or make it quiet on
     *  some phones. Wait for its end (looked at again each second), then leave. */
    private void leaveAfterSentence() { if (CallMode.waitToLeave(TtsBridge.speaking)) { main.postDelayed(leave, 1000); return; } leaveNow(); }

    /** Listening is over (off, in the background, closed): the phone gets its own sound back. */
    void leaveNow() { let(true); }

    /** Our call mode let go: the coach's level kept, the phone's call volume put back; normal: also the phone's mode
     *  (not while a call has it). */
    private void let(boolean normal) {
        if (released) return;   // `on` is the next screen's now
        main.removeCallbacks(leave); main.removeCallbacks(level);
        on = false;
        if (!active) return;
        active = false;
        try {
            if (phoneVolume >= 0) {
                prefs().edit().putInt(KEY, audio.getStreamVolume(AudioManager.STREAM_VOICE_CALL)).apply();
                audio.setStreamVolume(AudioManager.STREAM_VOICE_CALL, phoneVolume, 0);
            }
            audio.clearCommunicationDevice();
            if (CallMode.backToNormal(normal, call.busy())) normalMode();
        } catch (Exception ignored) { }
        phoneVolume = -1;
    }

    /** The phone's mode back to normal: our request for call mode let go. */
    private void normalMode() {
        try { audio.setMode(AudioManager.MODE_NORMAL); call.held(false); } catch (Exception ignored) { }
    }

    boolean active() { return active; }

    /** #1630 / #1660: are headphones on (CallMode.worn says which outputs count)? */
    boolean headphones() {
        try {
            AudioDeviceInfo[] outs = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            int[] types = new int[outs.length];
            for (int i = 0; i < outs.length; i++) types[i] = outs[i].getType();
            return CallMode.headphones(types);
        } catch (Exception ignored) { return false; }
    }
    private SharedPreferences prefs() { return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
