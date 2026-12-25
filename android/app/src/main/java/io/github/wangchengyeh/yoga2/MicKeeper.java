package io.github.wangchengyeh.yoga2;

import android.annotation.SuppressLint;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.os.Handler;
import android.os.Looper;

/**
 * #1632: one recorder (call mode with its echo canceller) for a run of listening rounds, instead of a new one each
 * round. Between rounds the page waits ~150 ms and a new recorder took ~80 ms more to start, and the canceller
 * learned the room again each time: a word begun then lost its start (「插話只聽到後半句」). Now the sound keeps
 * coming into a ring, and a round starts with what came since the last one ended (at most PREROLL_MS).
 * The microphone is let go KEEP_MS after the last round, and at once when the app leaves the front.
 */
final class MicKeeper {
    static final int RATE = 16000;
    static final long KEEP_MS = 3000;
    static final int PREROLL_MS = 1000;
    /** What a round after a silent one hears again, and how soon it must follow (PcmRing.afterQuiet). */
    static final int AGAIN_MS = 1200, AGAIN_WITHIN_MS = 500;
    private static final MicGate MIC = new MicGate();   // issue 677: never two of these recorders at once

    private final PcmRing ring = new PcmRing(RATE * 2);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable closeLater = this::close;
    private AudioRecord record;
    private AcousticEchoCanceler canceller;
    private Thread pump;
    private volatile boolean pumping;
    private long lastEnd = -1;
    private boolean quiet;
    private int rounds;
    /** "echo-cancel", "call-mode" (no canceller) or "recognition": how the recorder was opened. */
    volatile String mode = "recognition";

    /** A round begins: the recorder is open after this (or an exception). Returns where the round reads from. */
    @SuppressLint("MissingPermission")  // SpeechBridge checks the microphone first
    synchronized long begin(long waitMs) throws Exception {
        main.removeCallbacks(closeLater);
        if (pump != null && !pumping) close();   // its sound stopped by itself (read failed): held on to, it stayed silent for good
        if (pump == null) open(waitMs);
        rounds++;
        int most = RATE * PREROLL_MS / 1000;
        return quiet ? ring.afterQuiet(lastEnd, RATE * AGAIN_MS / 1000, RATE * AGAIN_WITHIN_MS / 1000, most) : ring.roundStart(lastEnd, most);
    }

    /** Waits for sound from `at[0]`; see PcmRing.read. Zero when the recorder stopped. */
    int read(long[] at, short[] to, long waitMs) throws InterruptedException {
        return pumping ? ring.read(at, to, waitMs) : 0;
    }

    boolean open() { return pumping; }

    /** The round ended at `at`: the next one starts after it, or a little before when nothing was said (`silent`). The recorder stays a little for the next round. */
    synchronized void end(long at, boolean silent) {
        lastEnd = Math.max(lastEnd, at); quiet = silent;
        if (rounds > 0) rounds--;
        if (rounds == 0) { main.removeCallbacks(closeLater); main.postDelayed(closeLater, KEEP_MS); }
    }

    /** Let the microphone go now (the app left the front, or nobody listens any more). */
    synchronized void close() {
        main.removeCallbacks(closeLater);
        if (pump == null) return;
        pumping = false;
        Thread t = pump; pump = null;
        t.interrupt(); try { t.join(500); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
        if (canceller != null) { canceller.release(); canceller = null; }
        if (record != null) { try { record.stop(); } catch (Exception ignored) { } record.release(); record = null; }
        lastEnd = -1; quiet = false; rounds = 0;
        MIC.letGo();
        synchronized (ring) { ring.notifyAll(); }
    }

    @SuppressLint("MissingPermission")
    private void open(long waitMs) throws Exception {
        if (!MIC.hold(waitMs)) throw new IllegalStateException("busy");
        try {
            if (TestSound.on()) { mode = "recording"; startPump(null); return; }   // the dev version's test only: no microphone
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            // Call mode with the echo canceller: the speaker plays the coach next to the microphone,
            // and without it the coach's own 「繼續」 was heard as the person's command.
            AudioRecord r = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE / 5));
            if (r.getState() == AudioRecord.STATE_INITIALIZED) {
                canceller = AcousticEchoCanceler.isAvailable() ? AcousticEchoCanceler.create(r.getAudioSessionId()) : null;
                if (canceller != null) canceller.setEnabled(true);
                mode = canceller != null && canceller.getEnabled() ? "echo-cancel" : "call-mode";
            } else {
                r.release();
                r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE / 5));
                mode = "recognition";
            }
            if (r.getState() != AudioRecord.STATE_INITIALIZED) { r.release(); if (canceller != null) { canceller.release(); canceller = null; } throw new IllegalStateException("audio-capture"); }
            CallAudio.OURS.add(r.getAudioSessionId());   // before it starts: not another app's call
            r.startRecording();
            record = r; startPump(r);
        } catch (Exception e) {
            if (pump == null) MIC.letGo();
            throw e;
        }
    }

    /** The sound into the ring: from the microphone, or (null) from the dev version's recording. */
    private void startPump(AudioRecord rec) {
        pumping = true; lastEnd = -1; quiet = false;
        pump = new Thread(() -> {
            short[] buf = new short[RATE / 20];
            while (pumping) {
                int n; try { n = rec == null ? TestSound.read(buf) : rec.read(buf, 0, buf.length); } catch (InterruptedException e) { break; }
                if (n <= 0) { if (n < 0) break; continue; }
                int top = SpeechBridge.peak(); for (int i = 0; i < n; i++) { int v = Math.abs(buf[i]); if (v > top) top = v; } SpeechBridge.heard(top);   // #1628
                ring.write(buf, n);
            }
            pumping = false;
            synchronized (ring) { ring.notifyAll(); }
        }, "yoga2-mic");
        pump.start();
    }
}
