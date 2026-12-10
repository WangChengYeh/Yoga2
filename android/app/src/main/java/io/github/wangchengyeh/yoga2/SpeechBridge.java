package io.github.wangchengyeh.yoga2;

import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONObject;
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
    private boolean onDeviceUnsupported, packRequested;

    SpeechBridge(MainActivity activity, WebView webView) { this.activity = activity; this.webView = webView; }

    @JavascriptInterface
    public void post(String json) {
        main.post(() -> {
            try {
                JSONObject body = new JSONObject(json);
                String cmd = body.optString("cmd"); int id = body.optInt("id");
                if ("start".equals(cmd)) start(id, body.optString("lang", "zh-TW"));
                else if ("stop".equals(cmd) && id == sessionId && recognizer != null) recognizer.stopListening();
                else if ("stop".equals(cmd) && id == sessionId && local != null) local.stop();
                else if ("abort".equals(cmd) && id == sessionId) finish(false, "aborted");
            } catch (Exception ignored) { }
        });
    }

    private void start(int id, String lang) {
        teardown();
        sessionId = id; lastText = ""; finished = false; heard = false;
        if (!activity.hasMicrophone()) { activity.askMicrophone(); fail("not-allowed"); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            if (LocalSpeech.available(activity)) startLocal(id); else fail("service-not-allowed");
            return;
        }
        onDevice = !onDeviceUnsupported && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);
        recognizer = onDevice ? SpeechRecognizer.createOnDeviceSpeechRecognizer(activity) : SpeechRecognizer.createSpeechRecognizer(activity);
        recognizer.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle params) { emit("start", null); emit("audiostart", null); }
            public void onBeginningOfSpeech() { if (!heard) { heard = true; emit("speechstart", null); } }
            public void onRmsChanged(float rms) { }
            public void onBufferReceived(byte[] buffer) { }
            public void onEndOfSpeech() { }
            public void onError(int error) {
                if (onDevice && !heard && lastText.isEmpty() && (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE)) {
                    onDeviceUnsupported = true; main.post(() -> { if (!finished && sessionId == id) start(id, lang); }); return;
                }
                boolean silent = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
                if (silent && !lastText.isEmpty()) finish(true, null);
                else finish(false, silent ? "no-speech" : error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : error == SpeechRecognizer.ERROR_AUDIO ? "audio-capture" : error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ? "language-not-supported" : "network");
            }
            public void onResults(Bundle results) { String text = best(results); if (text != null) lastText = text; finish(true, null); }
            public void onPartialResults(Bundle partial) { String text = best(partial); if (text != null && !text.equals(lastText)) { lastText = text; result(text, false); } }
            public void onEvent(int type, Bundle params) { }
        });
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        // Offline only while the phone has this language; otherwise the normal (online) Google
        // recognizer, and ask the phone to fetch the offline language pack for later.
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, !onDeviceUnsupported);
        if (onDeviceUnsupported && !packRequested && android.os.Build.VERSION.SDK_INT >= 33) {
            packRequested = true;
            try { SpeechRecognizer helper = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity); helper.triggerModelDownload(intent); helper.destroy(); } catch (Exception ignored) { }
        }
        recognizer.startListening(intent);
    }

    /** No recognition service on this phone: the app's own model listens (same events as the system one). */
    private void startLocal(int id) {
        local = new LocalSpeech();
        local.start(activity, new LocalSpeech.Listener() {
            boolean mine() { return !finished && sessionId == id; }
            public void onStart() { main.post(() -> { if (mine()) { emit("start", null); emit("audiostart", null); } }); }
            public void onSpeech() { main.post(() -> { if (mine() && !heard) { heard = true; emit("speechstart", null); } }); }
            public void onPartial(String text) { main.post(() -> { if (mine()) { lastText = text; result(text, false); } }); }
            public void onFinal(String text) { main.post(() -> { if (mine()) { lastText = text; finish(true, null); } }); }
            public void onError(String code) { main.post(() -> { if (mine()) finish(!lastText.isEmpty(), lastText.isEmpty() ? code : null); }); }
        });
    }

    private static String best(Bundle bundle) {
        ArrayList<String> list = bundle == null ? null : bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return list == null || list.isEmpty() || list.get(0).isEmpty() ? null : list.get(0);
    }

    private void finish(boolean deliver, String error) {
        if (finished) return;
        finished = true;
        if (deliver && !lastText.isEmpty()) result(lastText, true);
        teardown();
        if (error != null) emit("error", error); else if (lastText.isEmpty()) emit("error", "no-speech");
        emit("audioend", null); emit("end", null);
    }

    private void fail(String code) { finished = true; teardown(); emit("error", code); emit("end", null); }

    private void teardown() {
        if (recognizer != null) { recognizer.destroy(); recognizer = null; }
        if (local != null) { local.stop(); local = null; }
    }

    void release() { finished = true; teardown(); }

    private void result(String text, boolean isFinal) {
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
