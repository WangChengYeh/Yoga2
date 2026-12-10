package io.github.wangchengyeh.yoga2;

import android.annotation.SuppressLint;
import android.content.Context;
import android.icu.text.Transliterator;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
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

    static final String MODEL = "asr/model.int8.onnx", TOKENS = "asr/tokens.txt";
    private static final int RATE = 16000;
    /** Nothing said for this long: no-speech, like the system recognizer. */
    private static final long SILENCE_MS = 8000;
    private static OnlineRecognizer recognizer;
    private static Transliterator toTraditional;
    private volatile boolean running;
    private Thread thread;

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
            recognizer = new OnlineRecognizer(context.getAssets(), config);
            toTraditional = Transliterator.getInstance("Hans-Hant");
        }
        return recognizer;
    }

    static String traditional(String text) { return toTraditional == null ? text : toTraditional.transliterate(text); }

    @SuppressLint("MissingPermission")  // SpeechBridge checks the microphone first
    void start(Context context, Listener listener) {
        stop();
        running = true;
        thread = new Thread(() -> {
            AudioRecord record = null; OnlineStream stream = null;
            try {
                OnlineRecognizer r = recognizer(context);
                int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                // Call mode with the echo canceller: the speaker plays the coach next to the microphone,
                // and without it the coach's own 「繼續」 was heard as the person's command.
                record = new AudioRecord(Experiment.source == 0 ? MediaRecorder.AudioSource.VOICE_RECOGNITION : MediaRecorder.AudioSource.VOICE_COMMUNICATION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE / 5));
                if (record.getState() == AudioRecord.STATE_INITIALIZED) {
                    canceller = Experiment.source == 0 ? null : AcousticEchoCanceler.isAvailable() ? AcousticEchoCanceler.create(record.getAudioSessionId()) : null;
                    if (canceller != null) canceller.setEnabled(true);
                    mode = canceller != null && canceller.getEnabled() ? "echo-cancel" : "call-mode";
                } else {
                    record.release();
                    record = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE / 5));
                    mode = "recognition";
                }
                if (record.getState() != AudioRecord.STATE_INITIALIZED) { listener.onError("audio-capture"); return; }
                stream = r.createStream("");
                record.startRecording();
                listener.onStart();
                short[] buf = new short[RATE / 10]; float[] samples = new float[buf.length];
                String last = ""; long began = System.currentTimeMillis();
                while (running) {
                    int n = record.read(buf, 0, buf.length);
                    if (n <= 0) continue;
                    float[] chunk = n == buf.length ? samples : new float[n];
                    for (int i = 0; i < n; i++) chunk[i] = buf[i] / 32768f;
                    stream.acceptWaveform(chunk, RATE);
                    while (r.isReady(stream)) r.decode(stream);
                    String text = traditional(r.getResult(stream).getText().replace("<unk>", "").trim());
                    if (!text.isEmpty() && !text.equals(last)) {
                        if (last.isEmpty()) listener.onSpeech();
                        last = text; listener.onPartial(text);
                    }
                    if (r.isEndpoint(stream) && !last.isEmpty()) { listener.onFinal(last); return; }
                    if (last.isEmpty() && System.currentTimeMillis() - began > SILENCE_MS) { listener.onError("no-speech"); return; }
                }
                if (!last.isEmpty()) listener.onFinal(last); else listener.onError("no-speech");
            } catch (Throwable e) {
                listener.onError("audio-capture");
            } finally {
                running = false;
                if (canceller != null) { canceller.release(); canceller = null; }
                if (record != null) { try { record.stop(); } catch (Exception ignored) { } record.release(); }
                if (stream != null) stream.release();
            }
        }, "yoga2-local-speech");
        thread.start();
    }

    private AcousticEchoCanceler canceller;
    /** How the microphone was opened last: "echo-cancel", "call-mode" (no canceller) or "recognition". */
    static volatile String mode = "recognition";

    /** Stop listening: whatever was heard is delivered as the final text. */
    void stop() { running = false; }
}
