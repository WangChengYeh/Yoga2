package io.github.wangchengyeh.yoga2;

import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.util.Log;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;
import java.io.OutputStream;
import java.util.ArrayList;

/** Supplies webkitSpeechRecognition to the page from Android speech recognition (one page session = one recognizer run). */
final class SpeechBridge {
    private final MainActivity activity;
    private final WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    /** The app's own recognizer, for phones that have no recognition service (LocalSpeech). */
    private LocalSpeech local;
    private int sessionId;
    private String lastText = "";
    private boolean finished = true, heard, onDevice;
    /** The phone's on-device recognizer may not know the language (Pixel 4: zh-TW "Locale not supported"): then use the normal one. */
    private boolean onDeviceUnsupported;

    // Echo cancel. The phone's recognizer opens the microphone for speech recognition, which has no
    // echo cancel: it heard the coach's own 「繼續」 from the speaker as the person's command. On
    // Android 13+ the app records instead, in call mode (VOICE_COMMUNICATION) with the echo canceller
    // on, and hands the sound to the same recognizer through a pipe.
    private static final int RATE = MicSound.RATE;
    private AudioRecord mic;
    private AcousticEchoCanceler canceller;
    private Thread pump;
    private ParcelFileDescriptor[] pipe;
    private volatile boolean pumping;
    /** Bytes the recognizer took from the app's microphone this round (#1627: it accepted the sound but never read it). */
    private volatile long taken;
    /** The loudest sample the app's microphone has had since the app started (#1628: a dead microphone stays 0). */
    private static volatile int peak;
    @JavascriptInterface public int microphonePeak() { return peak; }
    static int peak() { return peak; }
    static void heard(int loudest) { if (loudest > peak) peak = loudest; }
    /** The recognizer would not take the app's sound: it opens the microphone itself for a few rounds, then the app tries again (#1670). */
    private final OwnMicRetry ownMicRetry = new OwnMicRetry();
    private boolean ownMic, ready;
    /** #2860: given the app's own sound, Google's recognizer writes the words and never says that the sentence is over: the app does. */
    private final SentenceEnd sentence = new SentenceEnd();
    private final Runnable sentenceLook = this::lookAtSentence;
    /** Headphones were on when this round started (#1630): the coach's voice cannot reach the microphone. */
    private boolean headphones;

    /** How the microphone is opened now: "echo-cancel" (the app records, canceller on), "call-mode" (no canceller), "recognizer" (the recognizer's own). */
    @JavascriptInterface public String microphone() { return usedLocal ? LocalSpeech.mode : mode; }
    private boolean usedLocal;
    /** What happened last with the microphone (for the self-test; ColorOS hides an app's own log). */
    @JavascriptInterface public String microphoneNote() { return note; }
    private volatile String note = "";
    private volatile String mode = "recognizer";

    private final CallAudio call;
    SpeechBridge(MainActivity activity, WebView webView) {
        this.activity = activity; this.webView = webView; call = new CallAudio(activity);
        call.onCall(taken -> { if (taken) callTook(); tellCall(); if (!taken) callGaveBack(); });
    }

    /** The page is told whether another app is in a call: the microphone is that call's (docs/VOICE.md). */
    private void tellCall() { webView.evaluateJavascript(PhoneCall.page(call.callBusy()), null); }
    /** The page asks (SoundBridge): look, tell it once more; off, the microphone let go now, also the one kept for the next round. */
    void sound(String cmd) {
        if ("look".equals(cmd)) { call.look(); tellCall(); }
        else if ("off".equals(cmd)) { finish(false, "aborted"); LocalSpeech.closeMicrophone(); call.leaveAfterSentence(); }
    }

    // #1635: while a call uses the phone's audio (ringing as a banner, answered, another app's), the round the page asked
    // for is held: the page is told it started (its 12 s start check), but no microphone opens and the phone stays the
    // call's. When the call is over, the held round really starts. One round at a time, as always.
    private int heldId;
    private String lang = "zh-TW";
    /** #1745: start (and audiostart) once a round, as a browser sends them: asking for the microphone, a call's wait and
     *  listening again after it, and the recognizer's own retry all start the same round. */
    private final RoundEvents round = new RoundEvents();
    private void begun(int id, boolean audio) {
        if (round.first("start", id)) emit("start", null);
        if (audio && round.first("audiostart", id)) emit("audiostart", null);
    }
    private void hold(int id) {
        heldId = id; note("a call has the phone's audio: listening waits");
        begun(id, true);
    }
    private void callTook() {
        if (finished || heldId == sessionId) return;
        note("a call took the phone's audio (" + call.why() + ")");
        readsOurs = false;   // found out anew after it: were it the service's own recorder after all, the next round does not stop for it
        LocalSpeech.closeMicrophone();   // #1632: the kept microphone goes to the call at once
        if (!lastText.isEmpty()) { finish(true, null); return; }   // words already heard: given to the page, not lost
        teardown(); hold(sessionId);
    }
    private void callGaveBack() {
        if (finished || heldId == 0 || heldId != sessionId || paused) return;   // not in the background: on resume()
        note("the call is over: listening again");
        int id = heldId; heldId = 0; start(id, lang);
    }
    /** The app left the front: give the phone its own sound back. */
    void pause() { paused = true; call.leaveNow(); ownMicRetry.reset(); LocalSpeech.closeMicrophone(); }   // #1632: the kept microphone is let go at once
    /** Back in front: a round held for a call that ended meanwhile starts now (#1635). */
    void resume() { paused = false; call.look(); if (!call.callBusy()) callGaveBack(); }
    private boolean paused;
    /** "call" while the phone is in call mode for listening (the coach's voice then plays as call audio). */
    @JavascriptInterface public String audioMode() { return call.active() ? "call" : "normal"; }

    @JavascriptInterface
    public void post(String json) {
        main.post(() -> {
            try {
                JSONObject body = new JSONObject(json);
                String cmd = body.optString("cmd"); int id = body.optInt("id");
                if ("start".equals(cmd)) start(id, body.optString("lang", "zh-TW"));
                else if ("stop".equals(cmd) && id == sessionId && recognizer != null) recognizer.stopListening();
                else if ("stop".equals(cmd) && id == sessionId && local != null) local.stop();
                else if ("stop".equals(cmd) && id == sessionId && heldId == id) finish(true, null);
                else if ("stop".equals(cmd) && id == sessionId && askingId == id) finish(true, null);   // still asking (#1658)
                else if ("abort".equals(cmd) && id == sessionId) finish(false, "aborted");
            } catch (Exception ignored) { }
        });
    }

    /** The round waiting for the person's answer to the microphone question (#1658). */
    private int askingId;

    private void start(int id, String lang) {
        teardown(); if (!lang.equals(this.lang)) onDeviceUnsupported = false;   // the page changed from Chinese to English, or back
        sessionId = id; lastText = ""; finished = false; heard = false; heldId = 0; askingId = 0; this.lang = lang;
        if (!activity.hasMicrophone()) {
            // #1658: asked in turn (after the camera, if the page asked for it); the round waits for the answer (the page sees
            // it start, for its 12 s check), then listens, or ends as not-allowed if the person said no.
            begun(id, false); askingId = id;
            activity.askMicrophone(() -> { if (finished || sessionId != id) return; if (activity.hasMicrophone()) start(id, lang); else fail("not-allowed"); });
            return;
        }
        if (call.callBusy()) { hold(id); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            if (lang.startsWith("zh") && LocalSpeech.available(activity)) startLocal(id); else   // the app's own model knows Chinese only
                fail(lang.startsWith("zh") ? "service-not-allowed" : "language-not-supported");   // #2871: the page says that this phone does not understand English, not that a permission is missing
            return;
        }
        onDevice = !onDeviceUnsupported && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);
        recognizer = onDevice ? SpeechRecognizer.createOnDeviceSpeechRecognizer(activity) : SpeechRecognizer.createSpeechRecognizer(activity);
        recognizer.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle params) {
                note("ready, microphone " + mode + ", on-device " + onDevice); ready = true; ownMicRetry.ready(); begun(id, true);
                // #1627: a service that took the app's sound but does not read it heard nothing, every round. The pipe fills
                // and the pump stops (about 2 s of sound); after 4 s with under 2.5 s taken, listen the old way from then on.
                if (ownMic) main.postDelayed(() -> {
                    if (finished || sessionId != id || !ownMic) return;
                    if (MicSound.readEnough(taken)) { readsOurSound(); return; }
                    note("recognizer did not read the app's sound (" + taken + " bytes): the old way");
                    readsOurs = false; ownMicRetry.refused(); mode = "recognizer"; teardown(); start(id, lang);
                }, 4000);
            }
            public void onBeginningOfSpeech() { if (!heard) { heard = true; emit("speechstart", null); } }
            public void onRmsChanged(float rms) { }
            public void onBufferReceived(byte[] buffer) { }
            public void onEndOfSpeech() { }
            public void onError(int error) {
                note("recognizer error " + error + ", microphone " + mode + ", ready " + ready + ", on-device " + onDevice);
                if (onDevice && !heard && lastText.isEmpty() && (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE)) {
                    onDeviceUnsupported = true; main.post(() -> { if (!finished && sessionId == id) start(id, lang); }); return;
                }
                // #2893: destroyed and made again at once, Google's service is at times not there yet (11) or still busy (8).
                if (ownMic && !ready && !heard && (error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) && ownMicRetry.onceMore()) {
                    teardown(); main.postDelayed(() -> { if (!finished && sessionId == id) start(id, lang); }, ownMicRetry.pause()); return;
                }
                // The recognizer would not read the app's sound: once, listen again the old way.
                if (ownMic && !ready && !heard && error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT && error != SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    readsOurs = false; ownMicRetry.refused(); mode = "recognizer"; main.post(() -> { if (!finished && sessionId == id) start(id, lang); }); return;
                }
                boolean silent = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
                if ((silent || sentence.told()) && !lastText.isEmpty()) finish(true, null);   // #2860: whatever it says to the end of its sound, the words stand
                else finish(false, silent ? "no-speech" : error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : error == SpeechRecognizer.ERROR_AUDIO ? "audio-capture" : error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ? "language-not-supported" : "network");
            }
            public void onResults(Bundle results) { String text = best(results); if (text != null) lastText = text; if (ownMic && !lastText.isEmpty()) ownMicRetry.worked(); readsOurs |= ownMic && !lastText.isEmpty(); finish(true, null); }
            public void onPartialResults(Bundle partial) { String text = best(partial); if (text != null && !text.equals(lastText)) { lastText = text; result(text, false); if (ownMic) { sentence.words(SystemClock.uptimeMillis()); lookAtSentence(); } } }
            public void onEvent(int type, Bundle params) { }
        });
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        // Offline only while the phone has this language; otherwise the normal (online) Google recognizer. The language pack
        // is not asked for (#2034): on a Pixel that opens the system's own download question over the app, unasked, and with the app
        // behind it the listening and the AI's loading stop. A person who wants it adds it in the phone's settings.
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, !onDeviceUnsupported);
        ready = false;
        headphones = call.headphones();   // #1630: one answer for the round, for the microphone and for EchoGuard
        ownMic = android.os.Build.VERSION.SDK_INT >= 33 && ownMicRetry.tryOwn() && openMicrophone();   // headphones too: a service that opens the microphone itself asks for the audio focus, and other apps' music stops at every round
        if (ownMic && readsOurs) CallAudio.serviceReadsOurs(); else CallAudio.service(ownMic ? OtherRecorders.UNSURE : OtherRecorders.ITS_OWN);
        if (ownMic && !headphones && !TestSound.on()) call.enter();   // a test's recording needs no echo cancel, and call mode would let the coach be heard
        if (ownMic) {
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0]);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
        }
        recognizer.startListening(intent);
    }

    /** Records in call mode with the echo canceller and pumps the sound into a pipe for the recognizer. */
    private boolean openMicrophone() {
        try {
            if (TestSound.on()) { pump(null); mode = "recording"; note("a test's recording in place of the microphone"); return true; }
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            AudioRecord record = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 4, RATE));
            if (record.getState() != AudioRecord.STATE_INITIALIZED) { note("call-mode recording not available"); record.release(); return false; }
            if (AcousticEchoCanceler.isAvailable()) {
                canceller = AcousticEchoCanceler.create(record.getAudioSessionId());
                if (canceller != null) canceller.setEnabled(true);
            }
            CallAudio.OURS.add(record.getAudioSessionId());   // before it starts: not another app's call
            pump(record);
            mode = canceller != null && canceller.getEnabled() ? "echo-cancel" : "call-mode";
            note("own microphone open: " + mode);
            return true;
        } catch (Exception e) { note("own microphone failed", e); closeMicrophone(); return false; }
    }

    /** The recognizer's sound, into a pipe: from the microphone, or (null, the dev version's test only) from TestSound. */
    private void pump(AudioRecord record) throws java.io.IOException {
        pipe = ParcelFileDescriptor.createPipe(); taken = 0;
        mic = record; if (record != null) record.startRecording();
        pumping = true;
        final ParcelFileDescriptor writeEnd = pipe[1];
        pump = new Thread(() -> {
            byte[] buffer = new byte[RATE / 10 * 2]; // 100 ms
            try (OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(writeEnd)) {
                while (pumping) {
                    int n = record == null ? TestSound.read(buffer) : record.read(buffer, 0, buffer.length);
                    if (n < 0) break; if (n == 0) continue;
                    peak = MicSound.loudest(buffer, n, peak);
                    out.write(buffer, 0, n); taken += n;
                }
            } catch (Exception ignored) { } // the recognizer closed its end
        }, "yoga2-mic");
        pump.start();
    }

    /** The recognition service is known to read the sound we record, so a recorder that is not ours is another app's (OtherRecorders). */
    private boolean readsOurs;
    private void readsOurSound() { if (readsOurs) return; readsOurs = true; CallAudio.serviceReadsOurs(); call.look(); }

    private void note(String text) { String all = note.isEmpty() ? text : note + " | " + text; note = all.length() > 600 ? all.substring(all.length() - 600) : all; Log.i("Yoga2Mic", text); }
    private void note(String text, Exception e) { note(text + ": " + e); }

    private void closeMicrophone() {
        pumping = false;
        if (mic != null) { try { mic.stop(); } catch (Exception ignored) { } mic.release(); mic = null; }
        if (canceller != null) { canceller.release(); canceller = null; }
        if (pump != null) { try { pump.join(300); } catch (InterruptedException ignored) { } pump = null; }
        if (pipe != null) { try { pipe[0].close(); } catch (Exception ignored) { } pipe = null; }
    }

    /** No recognition service on this phone: the app's own model listens (same events as the system one). */
    private void startLocal(int id) {
        usedLocal = true;
        // #1745: as with the system's recognizer (#1630, #1660): headphones on, no call mode (the volume keys stay on the music),
        // and EchoGuard told so.
        headphones = call.headphones();
        if (!headphones && !TestSound.on()) call.enter(); // before the microphone opens
        LocalSpeech own = new LocalSpeech();
        local = own;
        own.start(activity, new LocalSpeech.Listener() {
            // A round let go (a call took the audio, #1635) still ends on its own thread: not this round's end any more.
            boolean mine() { return !finished && sessionId == id && local == own; }
            public void onStart() { main.post(() -> { if (mine()) begun(id, true); }); }
            public void onSpeech() { main.post(() -> { if (mine() && !heard) { heard = true; emit("speechstart", null); } }); }
            public void onPartial(String text) { main.post(() -> { if (mine()) { lastText = text; result(text, false); } }); }
            public void onFinal(String text) { main.post(() -> { if (mine()) { lastText = text; finish(true, null); } }); }
            public void onError(String code) { main.post(() -> { if (mine()) finish(!lastText.isEmpty(), lastText.isEmpty() ? code : null); }); }
        });
    }

    /** #2860: the words stand still: the recognizer is told so by the end of its sound (it answers with onResults); no answer, and the words it wrote are taken. */
    private void lookAtSentence() {
        main.removeCallbacks(sentenceLook); if (finished || !ownMic || recognizer == null) return;
        long now = SystemClock.uptimeMillis();
        switch (sentence.next(now)) {
            case TELL: note("the words stand still: the sentence is over"); pumping = false; break;   // the pipe is closed: no more sound. Not stopListening(): it answers with an error at once, and the words are gone
            case TAKE: note("no answer to the end of the sentence: its words are taken"); finish(true, null); return;
            default: break;
        }
        main.postDelayed(sentenceLook, sentence.until(now));
    }

    private static String best(Bundle bundle) {
        ArrayList<String> list = bundle == null ? null : bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        String text = list == null || list.isEmpty() || list.get(0) == null ? "" : list.get(0).trim();   // the same words again with a space before them are no new words
        return text.isEmpty() ? null : text;
    }

    private void finish(boolean deliver, String error) {
        if (finished) return;
        finished = true; heldId = 0;
        // The page listens again right after a sentence (and after it stops to let the coach talk):
        // call mode is left only when nothing has listened for a moment.
        call.leaveSoon();
        if (deliver && !lastText.isEmpty()) result(lastText, true);
        teardown();
        if (error != null) emit("error", error); else if (lastText.isEmpty()) emit("error", "no-speech");
        emit("audioend", null); emit("end", null);
    }

    private void fail(String code) { finished = true; heldId = 0; call.leaveSoon(); teardown(); emit("error", code); emit("end", null); }

    private void teardown() {
        main.removeCallbacks(sentenceLook); sentence.reset();
        boolean own = recognizer != null; if (own) { recognizer.destroy(); recognizer = null; }
        CallAudio.service(OtherRecorders.NOT_ON); if (own) call.lookSoon();
        closeMicrophone(); ownMic = false;
        if (local != null) { local.stop(); local = null; }
    }

    void release() { finished = true; heldId = 0; call.release(); teardown(); LocalSpeech.closeMicrophone(); }

    private void result(String text, boolean isFinal) {
        // #1629: Android 12 listens through the recognition service's own microphone, with no echo cancel, and the coach does
        // not play as call audio: while she speaks, a short command heard is most likely hers. Not with headphones (#1630).
        if (EchoGuard.drop(ownMic || local != null, headphones, TtsBridge.speaking, text)) { note("short words while the coach speaks, no echo cancel: dropped"); return; }
        try { JSONObject o = new JSONObject(); o.put("transcript", text); o.put("isFinal", isFinal); o.put("confidence", 0.9); send("result", o); } catch (Exception ignored) { }
    }

    private void emit(String type, String error) {
        try { JSONObject o = new JSONObject(); if (error != null) o.put("error", error); send(type, o); } catch (Exception ignored) { }
    }

    private void send(String type, JSONObject payload) throws Exception {
        payload.put("type", type); payload.put("id", sessionId);
        String js = "window.__yoga2Speech && window.__yoga2Speech.receive(" + payload + ")";
        main.post(() -> webView.evaluateJavascript(js, null));
    }
}
