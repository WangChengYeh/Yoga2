package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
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
        try { audio.registerAudioRecordingCallback(recorders, main); } catch (Exception ignored) { }
        // A call that was on before the app was opened: no change of the mode will tell of it.
        try { call.modeChanged(audio.getMode()); call.otherRecords(otherRecords()); } catch (Exception ignored) { }
    }

    /** Our own recorders, by session (never used again by the phone while it is on): OURS.add before each starts. */
    static final java.util.Set<Integer> OURS = java.util.concurrent.ConcurrentHashMap.newKeySet();
    /** The phone's recognition service (OtherRecorders): on, and how it gets its sound. Off, its recorder may stay a moment: it is still taken for the service's so long. */
    static long serviceEndsMs = 1500;   // a test makes it shorter, as OtherRecorders.lingerMs
    private static volatile int service = OtherRecorders.NOT_ON, serviceWas = OtherRecorders.NOT_ON;
    private static volatile long serviceEnded;
    static void service(int now) { if (now == OtherRecorders.NOT_ON && service != OtherRecorders.NOT_ON) { serviceWas = service; serviceEnded = clock(); } service = now; }
    /** It is known to read our sound: no recorder is its own, not even one that is still there. */
    static void serviceReadsOurs() { service = serviceWas = OtherRecorders.NOT_ON; }
    private static long clock() { return System.nanoTime() / 1_000_000L; }
    private static int serviceNow() { return service == OtherRecorders.NOT_ON && serviceWas != OtherRecorders.NOT_ON && clock() - serviceEnded < serviceEndsMs ? serviceWas : service; }
    private final OtherRecorders others = new OtherRecorders();
    private final Runnable lookLater = this::look;
    private final AudioManager.AudioRecordingCallback recorders = new AudioManager.AudioRecordingCallback() {
        @Override public void onRecordingConfigChanged(java.util.List<AudioRecordingConfiguration> all) { look(); }
    };
    /** The page was just allowed the microphone (MainActivity.answer): WebView opens that recorder, and its session is not told. The next new one is it. */
    static void pageOpens() { pageUntil = clock() + 2000; }
    private static volatile long pageUntil = Long.MIN_VALUE;
    private java.util.Set<Integer> seen = new java.util.HashSet<>();
    /** Another app has the microphone: a call, or an AI talked to by voice, however it records. */
    private boolean otherRecords() {
        java.util.List<int[]> all = new java.util.ArrayList<>();
        long now = clock(); java.util.Set<Integer> here = new java.util.HashSet<>();
        for (AudioRecordingConfiguration r : audio.getActiveRecordingConfigurations()) {
            int session = r.getClientAudioSessionId(); here.add(session);
            if (now < pageUntil && !OURS.contains(session) && !seen.contains(session)) { OURS.add(session); pageUntil = Long.MIN_VALUE; }
            if (!OURS.contains(session)) all.add(new int[] { r.getClientAudioSource(), session });
        }
        seen = here; boolean theirs = others.look(all, serviceNow(), now);
        long wait = serviceNow() != service ? serviceEndsMs + 50 : others.again(now);
        main.removeCallbacks(lookLater); if (wait > 0) main.postDelayed(lookLater, wait);
        return theirs;
    }
    /** The recognition service is off: whose recorder is still there is looked at once its own is surely gone. */
    void lookSoon() { main.removeCallbacks(lookLater); main.postDelayed(lookLater, serviceEndsMs + 50); }

    private final Runnable lookAgain = this::look;
    /** So long the phone may take to leave our own call mode; a test makes it shorter. */
    static long letGoMs = 1200;
    private long letGoAt = System.nanoTime() - 10_000_000_000L;
    /** The phone's calls as they are now, not only as they change: a page asks, the app is back in front, a recorder came or went. */
    void look() {
        if (released) return;
        main.removeCallbacks(lookAgain);
        try {
            int change = call.otherRecords(otherRecords());
            call.apply(change, steps);
            // Another app's call came up under our own call mode: ours is let go, so that the mode left is theirs and says when they end.
            if (change == PhoneCall.TAKEN && call.held() && audio.getMode() == AudioManager.MODE_IN_COMMUNICATION) normalMode();
            int mode = audio.getMode();
            // We asked for call mode and the phone is not in it: some (Pixel 7) go into it only once our recorder is on. Nobody's call, and still our request.
            if (mode == AudioManager.MODE_NORMAL && call.held() && !call.busy()) return;
            // Just let go: the phone takes a moment to leave it, and until then our own would read as another app's.
            if (mode == AudioManager.MODE_IN_COMMUNICATION && !call.held() && System.nanoTime() - letGoAt < letGoMs * 1_000_000L) { main.postDelayed(lookAgain, letGoMs + 50); return; }
            // #1744: ours is our request, held through a call, not only while listening. #1785: the steps and their order are
            // PhoneCall.apply's, tested alone.
            call.apply(call.modeChanged(mode), steps);
        } catch (Exception ignored) { }
    }
    /** The phone keeps this until it is taken off, also after the screen it was made for is gone: a screen made again has a
     *  CallAudio of its own, and the old one would take the new one's call mode for a phone call and put `on` out. */
    private final AudioManager.OnModeChangedListener watch = this::modeChanged;
    private boolean released;
    /** The screen is closed: the phone gets its own sound back, and its calls are not followed here any more. */
    void release() {
        leaveNow(); released = true;
        main.removeCallbacks(lookAgain); main.removeCallbacks(lookLater);
        try { audio.removeOnModeChangedListener(watch); } catch (Exception ignored) { }
        try { audio.unregisterAudioRecordingCallback(recorders); } catch (Exception ignored) { }
    }

    void onCall(java.util.function.Consumer<Boolean> then) { onCall = then; }
    /** A call is using the phone's audio: no listening and no call mode of ours until it ends. */
    boolean callBusy() { return call.busy(); }

    /** #1635: a call rang (a banner: the app stays in front and the page goes on), was answered, or another app called. Our
     *  call mode is the phone app's now: our state and volume are let go without touching the mode, and listening waits;
     *  when the call is over, listening comes back (as the iPhone app does after an interruption). */
    private void modeChanged(int reported) { look(); }   // the mode now, not the one reported: the report is posted, and may be of our own call mode, left meanwhile
    /** What the last call was told by, for the voice log. */
    String why() { return call.why(); }
    private final PhoneCall.Steps steps = new PhoneCall.Steps() {
        @Override public void letStateGo() { let(false); }
        @Override public void tell(boolean taken) { onCall.accept(taken); }
        @Override public boolean listening() { return active; }
        @Override public void normalMode() { CallAudio.this.normalMode(); }
    };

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
    void leaveAfterSentence() { main.removeCallbacks(leave); if (CallMode.waitToLeave(TtsBridge.speaking)) { main.postDelayed(leave, 1000); return; } leaveNow(); }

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
        try { audio.setMode(AudioManager.MODE_NORMAL); call.held(false); letGoAt = System.nanoTime(); } catch (Exception ignored) { }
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
