package io.github.wangchengyeh.yoga2;

import android.annotation.SuppressLint;
import android.content.Context;
import android.icu.text.Transliterator;
import com.k2fsa.sherpa.onnx.OnlineCtcFstDecoderConfig;
import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineRecognizer;
import com.k2fsa.sherpa.onnx.OnlineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;
import com.k2fsa.sherpa.onnx.OnlineZipformer2CtcModelConfig;

/**
 * Chinese speech recognition inside the app (sherpa-onnx, a small streaming model in assets/asr),
 * for phones with no recognition service at all (Chinese ROMs without Google, e.g. OnePlus ColorOS).
 * The model writes Simplified Chinese; the page's phrases are Traditional, so text is converted.
 */
final class LocalSpeech {
    interface Listener { void onStart(); void onSpeech(); void onPartial(String text); void onFinal(String text); void onError(String code); }

    static final String MODEL = "asr/model.int8.onnx", TOKENS = "asr/tokens.txt", COMMANDS = "asr/commands.fst";
    private static final int RATE = 16000;
    /** Nothing said for this long: no-speech, like the system recognizer. */
    private static final long SILENCE_MS = 8000;
    private static OnlineRecognizer recognizer;
    private static Transliterator toTraditional;
    // Each round has its own flag (issue 677). SpeechBridge makes a new LocalSpeech for every round, so the round
    // before is another object: a round waits for the one before to finish before it reads, so two never hear the
    // same sound. The microphone itself is the class's: one recorder kept open across rounds (MicKeeper, #1632).
    private java.util.concurrent.atomic.AtomicBoolean live = new java.util.concurrent.atomic.AtomicBoolean(false);
    private Thread thread;
    private static Thread previous;
    static final MicKeeper KEEPER = new MicKeeper();
    /** How long a round waits for the last one to finish (a read waits at most READ_MS). */
    private static final long LET_GO_MS = 1500, READ_MS = 200;

    /** The app left the front: the microphone is let go now, not after MicKeeper.KEEP_MS. */
    static void closeMicrophone() { KEEPER.close(); }

    static boolean available(Context context) {
        try { context.getAssets().open(MODEL).close(); return true; } catch (Exception e) { return false; }
    }

    private static synchronized OnlineRecognizer recognizer(Context context) {
        if (recognizer == null) {
            OnlineModelConfig model = new OnlineModelConfig();
            model.setZipformer2Ctc(new OnlineZipformer2CtcModelConfig(MODEL));
            model.setTokens(TOKENS); model.setNumThreads(2); model.setProvider("cpu"); model.setDebug(false);
            OnlineRecognizerConfig config = new OnlineRecognizerConfig();
            config.setModelConfig(model); config.setEnableEndpoint(true); config.setDecodingMethod("greedy_search");
            // The short commands count more when one is all that is said (issue 2110; android/speech-commands.mjs).
            // The library reads the graph from a file only; without it the words are taken as they come, as before.
            String commands = commandsFile(context);
            if (commands != null) config.setCtcFstDecoderConfig(new OnlineCtcFstDecoderConfig(commands, 3000));
            recognizer = new OnlineRecognizer(context.getAssets(), config);
            toTraditional = Transliterator.getInstance("Hans-Hant");
        }
        return recognizer;
    }

    /** The commands' graph as a file; null when it cannot be written. Written again in every process: an update brings another. */
    private static String commandsFile(Context context) {
        java.io.File file = new java.io.File(context.getNoBackupFilesDir(), "speech-commands.fst");
        try (java.io.InputStream in = context.getAssets().open(COMMANDS); java.io.OutputStream out = new java.io.FileOutputStream(file)) {
            byte[] part = new byte[1 << 14]; for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
        } catch (java.io.IOException e) { return null; }
        return file.getPath();
    }

    /** What is said in a recording (16 kHz), as a round of listening writes it; for the tests of the dev version (TestSound). */
    static String heardIn(Context context, short[] sound) {
        OnlineRecognizer r = recognizer(context); OnlineStream stream = r.createStream("");
        try {
            String last = "";
            for (int at = 0; at < sound.length; at += RATE / 10) {
                float[] chunk = new float[Math.min(RATE / 10, sound.length - at)];
                for (int i = 0; i < chunk.length; i++) chunk[i] = sound[at + i] / 32768f;
                stream.acceptWaveform(chunk, RATE);
                while (r.isReady(stream)) r.decode(stream);
                String text = textOf(r, stream); if (!text.isEmpty()) last = text;
                if (r.isEndpoint(stream) && !last.isEmpty()) break;
            }
            return last;
        } finally { stream.release(); }
    }

    private static String textOf(OnlineRecognizer r, OnlineStream stream) { return traditional(r.getResult(stream).getText().replaceAll("<?unk>", "").trim()); }

    static String traditional(String text) { return toTraditional == null ? text : toTraditional.transliterate(text); }

    void start(Context context, Listener listener) {
        stop();
        final java.util.concurrent.atomic.AtomicBoolean running = new java.util.concurrent.atomic.AtomicBoolean(true);
        live = running;
        final Thread before;
        synchronized (LocalSpeech.class) { before = previous; }
        thread = new Thread(() -> {
            // Waited here, not on the caller's (main) thread: the screen never stops for it. The last round still
            // running after LET_GO_MS: this one does not listen, and ends as "aborted", which the page takes as an
            // empty round and listens again (src/devices/mic/listener.js).
            boolean free = true;
            if (before != null) { try { before.join(LET_GO_MS); } catch (InterruptedException e) { running.set(false); } free = !before.isAlive(); }
            if (!free || !running.get()) { running.set(false); listener.onError(free ? "no-speech" : "aborted"); return; }
            OnlineStream stream = null; long[] at = { -1 }; boolean begun = false, quiet = false;
            try {
                OnlineRecognizer r = recognizer(context);
                try { at[0] = KEEPER.begin(LET_GO_MS); begun = true; } catch (Exception e) { listener.onError("audio-capture"); return; }
                mode = KEEPER.mode;
                stream = r.createStream("");
                listener.onStart();
                short[] buf = new short[RATE / 10]; float[] samples = new float[buf.length];
                String last = ""; long began = System.currentTimeMillis();
                while (running.get() && KEEPER.open()) {
                    int n = KEEPER.read(at, buf, READ_MS);
                    if (n <= 0) continue;
                    float[] chunk = n == buf.length ? samples : new float[n];
                    for (int i = 0; i < n; i++) chunk[i] = buf[i] / 32768f;
                    stream.acceptWaveform(chunk, RATE);
                    while (r.isReady(stream)) r.decode(stream);
                    String text = textOf(r, stream);
                    if (!text.isEmpty() && !text.equals(last)) {
                        if (last.isEmpty()) listener.onSpeech();
                        last = text; listener.onPartial(text);
                    }
                    if (r.isEndpoint(stream) && !last.isEmpty()) { listener.onFinal(last); return; }
                    if (last.isEmpty() && System.currentTimeMillis() - began > SILENCE_MS) { quiet = true; listener.onError("no-speech"); return; }
                }
                if (!last.isEmpty()) listener.onFinal(last); else listener.onError("no-speech");   // also when the app left the front: an empty round
            } catch (Throwable e) {
                listener.onError("audio-capture");
            } finally {
                running.set(false);
                if (begun) KEEPER.end(at[0], quiet);   // the next round starts after what this one read; after a silent one a little before (a word just begun)
                if (stream != null) stream.release();
            }
        }, "yoga2-local-speech");
        synchronized (LocalSpeech.class) { previous = thread; }
        thread.start();
    }

    /** How the microphone was opened last: "echo-cancel", "call-mode" (no canceller) or "recognition". */
    static volatile String mode = "recognition";

    /** Stop listening: whatever was heard is delivered as the final text. */
    void stop() { live.set(false); }
}
