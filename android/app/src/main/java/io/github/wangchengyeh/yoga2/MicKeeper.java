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
    private static final MicGate MIC = new MicGate();   // issue 677: never two of these recorders at once

    private final PcmRing ring = new PcmRing(RATE * 2);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable closeLater = this::close;
    private AudioRecord record;
    private AcousticEchoCanceler canceller;
    private Thread pump;
    private volatile boolean pumping;
    private long lastEnd = -1;
    private int rounds;
    /** "echo-cancel", "call-mode" (no canceller) or "recognition": how the recorder was opened. */
    volatile String mode = "recognition";

    /** A round begins: the recorder is open after this (or an exception). Returns where the round reads from. */
    @SuppressLint("MissingPermission")  // SpeechBridge checks the microphone first
    synchronized long begin(long waitMs) throws Exception {
        main.removeCallbacks(closeLater);
        if (record != null && !pumping) close();   // its sound stopped by itself (read failed): held on to, it stayed silent for good
        if (record == null) open(waitMs);
        rounds++;
        return ring.roundStart(lastEnd, RATE * PREROLL_MS / 1000);
    }

    /** Waits for sound from `at[0]`; see PcmRing.read. Zero when the recorder stopped. */
    int read(long[] at, short[] to, long waitMs) throws InterruptedException {
        return pumping ? ring.read(at, to, waitMs) : 0;
    }

    boolean open() { return pumping; }

    /** The round ended at `at`: the next one starts after it. The recorder stays a little for the next round. */
    synchronized void end(long at) {
        lastEnd = Math.max(lastEnd, at);
        if (rounds > 0) rounds--;
        if (rounds == 0) { main.removeCallbacks(closeLater); main.postDelayed(closeLater, KEEP_MS); }
    }

    /** Let the microphone go now (the app left the front, or nobody listens any more). */
    synchronized void close() {
        main.removeCallbacks(closeLater);
        if (record == null) return;
        pumping = false;
        Thread t = pump; pump = null;
        if (t != null) { t.interrupt(); try { t.join(500); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); } }
        if (canceller != null) { canceller.release(); canceller = null; }
        try { record.stop(); } catch (Exception ignored) { }
        record.release(); record = null;
        lastEnd = -1; rounds = 0;
        MIC.letGo();
        synchronized (ring) { ring.notifyAll(); }
    }

    @SuppressLint("MissingPermission")
    private void open(long waitMs) throws Exception {
        if (!MIC.hold(waitMs)) throw new IllegalStateException("busy");
        try {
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
            r.startRecording();
            record = r; pumping = true; lastEnd = -1;
            final AudioRecord rec = r;
            pump = new Thread(() -> {
                short[] buf = new short[RATE / 20];
                while (pumping) {
                    int n = rec.read(buf, 0, buf.length);
                    if (n <= 0) { if (n < 0) break; continue; }
                    int top = SpeechBridge.peak(); for (int i = 0; i < n; i++) { int v = Math.abs(buf[i]); if (v > top) top = v; } SpeechBridge.heard(top);   // #1628
                    ring.write(buf, n);
                }
                pumping = false;
                synchronized (ring) { ring.notifyAll(); }
            }, "yoga2-mic");
            pump.start();
        } catch (Exception e) {
            if (record == null) MIC.letGo();
            throw e;
        }
    }
}
