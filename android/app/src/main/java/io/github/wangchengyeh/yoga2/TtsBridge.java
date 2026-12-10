package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Locale;

/** Supplies speechSynthesis to the page from Android TextToSpeech: Android's WebView has none, so the coach was silent. */
final class TtsBridge implements TextToSpeech.OnInitListener {
    private final WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final TextToSpeech tts;
    private volatile boolean ready;
    private boolean asCall;

    TtsBridge(Context context, WebView webView) { this.webView = webView; tts = new TextToSpeech(context, this); }

    @Override public void onInit(int status) {
        ready = status == TextToSpeech.SUCCESS;
        if (!ready) return;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { send(id, "start", null); }
            @Override public void onDone(String id) { send(id, "end", null); }
            @Override public void onError(String id) { send(id, "error", "synthesis-failed"); }
            @Override public void onError(String id, int code) { send(id, "error", code == TextToSpeech.ERROR_NETWORK || code == TextToSpeech.ERROR_NETWORK_TIMEOUT ? "network" : "synthesis-failed"); }
            @Override public void onStop(String id, boolean interrupted) { send(id, "error", "interrupted"); }
        });
        send(null, "voices", null);
    }

    /** Installed voices as JSON: [{name, lang, local}]; lang uses '-' like the web (zh-TW). */
    @JavascriptInterface public String voices() {
        JSONArray list = new JSONArray();
        if (!ready) return list.toString();
        try {
            for (Voice v : tts.getVoices()) {
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                JSONObject o = new JSONObject();
                o.put("name", v.getName()); o.put("lang", v.getLocale().toLanguageTag()); o.put("local", !v.isNetworkConnectionRequired());
                list.put(o);
            }
        } catch (Exception ignored) { }
        return list.toString();
    }

    @JavascriptInterface public void speak(String id, String text, String lang, float rate, float pitch, float volume, String voiceName) {
        main.post(() -> {
            if (!ready) { send(id, "error", "synthesis-unavailable"); return; }
            Voice chosen = null;
            try { for (Voice v : tts.getVoices()) if (v.getName().equals(voiceName)) chosen = v; } catch (Exception ignored) { }
            if (chosen != null) tts.setVoice(chosen); else tts.setLanguage(Locale.forLanguageTag(lang == null || lang.isEmpty() ? "zh-TW" : lang));
            tts.setSpeechRate(rate > 0 ? rate : 1f); tts.setPitch(pitch > 0 ? pitch : 1f);
            // In call mode (CallAudio) the coach plays as call audio, the sound the phone's echo canceller removes.
            if (CallAudio.on != asCall) {
                asCall = CallAudio.on;
                tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(asCall ? AudioAttributes.USAGE_VOICE_COMMUNICATION : AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            }
            Bundle params = new Bundle(); params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
            if (tts.speak(text, TextToSpeech.QUEUE_ADD, params, id) != TextToSpeech.SUCCESS) send(id, "error", "synthesis-failed");
        });
    }

    @JavascriptInterface public void cancel() { main.post(() -> { if (ready) tts.stop(); }); }

    void release() { ready = false; tts.shutdown(); }

    private void send(String id, String type, String error) {
        try {
            JSONObject o = new JSONObject(); o.put("type", type); if (id != null) o.put("id", id); if (error != null) o.put("error", error);
            String js = "window.__yoga2Tts && window.__yoga2Tts.receive(" + o + ")";
            main.post(() -> webView.evaluateJavascript(js, null));
        } catch (Exception ignored) { }
    }
}
