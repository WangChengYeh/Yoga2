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
    private final Context context;
    private TextToSpeech tts;
    private volatile boolean ready;
    private boolean asCall;
    /** #1631: the engines still to try when the one in use has no Chinese (null before the first answer). */
    private java.util.List<String> others;
    private TextToSpeech first;
    static final Locale ZH_TW = Locale.forLanguageTag("zh-TW");
    /** The page's words for it: speaker.js says how to add a Chinese voice. */
    static final String NO_CHINESE = VoicePick.NO_CHINESE;
    /** True while a sentence is being said (CallAudio waits for it before leaving call mode, #1634). */
    static volatile boolean speaking;

    TtsBridge(Context context, WebView webView) { this.webView = webView; this.context = context; tts = new TextToSpeech(context, this); }

    static boolean hasChinese(TextToSpeech t) {
        try { return VoicePick.chinese(t.isLanguageAvailable(ZH_TW), t.isLanguageAvailable(Locale.CHINESE)); } catch (Exception e) { return false; }
    }

    private boolean firstOk;

    @Override public void onInit(int status) {
        if (released) { try { tts.shutdown(); } catch (Exception ignored) { } return; }
        boolean ok = status == TextToSpeech.SUCCESS;
        if (others == null) {                       // the phone's default engine
            first = tts; firstOk = ok; others = new java.util.ArrayList<>();
            if (ok && hasChinese(tts)) { listen(); return; }
            // #1631: it has no Chinese (some Samsung phones): try each other installed engine once.
            try { java.util.List<String> all = new java.util.ArrayList<>(); for (TextToSpeech.EngineInfo e : tts.getEngines()) all.add(e.name); others.addAll(VoicePick.others(all, tts.getDefaultEngine())); } catch (Exception ignored) { }
        } else if (ok && hasChinese(tts)) { first.shutdown(); first = tts; firstOk = true; listen(); return; }
        else tts.shutdown();
        if (!others.isEmpty()) { tts = new TextToSpeech(context, this, others.remove(0)); return; }
        tts = first;                                // none has Chinese: the default one, and each sentence tells the page (speak)
        if (firstOk) listen();
    }

    private void listen() {
        ready = true;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { said(true); send(id, "start", null); }
            @Override public void onDone(String id) { said(false); send(id, "end", null); }
            @Override public void onError(String id) { said(false); send(id, "error", "synthesis-failed"); }
            @Override public void onError(String id, int code) { said(false); send(id, "error", code == TextToSpeech.ERROR_NETWORK || code == TextToSpeech.ERROR_NETWORK_TIMEOUT ? "network" : "synthesis-failed"); }
            @Override public void onStop(String id, boolean interrupted) { said(false); send(id, "error", "interrupted"); }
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
            try { for (Voice v : tts.getVoices()) if (v.getName().equals(voiceName) && !v.isNetworkConnectionRequired()) chosen = v; } catch (Exception ignored) { }
            if (chosen != null) tts.setVoice(chosen);
            else {
                Locale said = Locale.forLanguageTag(lang == null || lang.isEmpty() ? "zh-TW" : lang);
                int asked = tts.setLanguage(said);
                String error = VoicePick.speakError(asked, asked >= VoicePick.LANG_AVAILABLE ? asked : tts.setLanguage(new Locale(said.getLanguage())));
                if (error != null) { send(id, "error", error); return; }   // #1631: not silent
                Voice own = tts.getVoice();
                if (own != null && own.isNetworkConnectionRequired()) {   // the engine's own choice goes over the network: one on the phone, or none
                    java.util.ArrayList<Voice> all = new java.util.ArrayList<>(); java.util.ArrayList<String> tags = new java.util.ArrayList<>(); java.util.ArrayList<Boolean> network = new java.util.ArrayList<>();
                    try { for (Voice v : tts.getVoices()) { if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue; all.add(v); tags.add(v.getLocale().toLanguageTag()); network.add(v.isNetworkConnectionRequired()); } } catch (Exception ignored) { }
                    int here = VoicePick.onPhone(own.getLocale().toLanguageTag(), tags, network);
                    if (here < 0) { send(id, "error", VoicePick.NO_CHINESE); return; }
                    tts.setVoice(all.get(here));
                }
            }
            tts.setSpeechRate(rate > 0 ? rate : 1f); tts.setPitch(pitch > 0 ? pitch : 1f);
            // In call mode (CallAudio) the coach plays as call audio, the sound the phone's echo canceller removes.
            boolean call = CallMode.asCall(CallAudio.on, volume);
            if (call != asCall) {
                asCall = call;
                tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(asCall ? AudioAttributes.USAGE_VOICE_COMMUNICATION : AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            }
            Bundle params = new Bundle(); params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
            if (tts.speak(text, TextToSpeech.QUEUE_ADD, params, id) != TextToSpeech.SUCCESS) send(id, "error", "synthesis-failed");
        });
    }

    @JavascriptInterface public void cancel() { main.post(() -> { said(false); if (ready) tts.stop(); }); }

    /** A sentence began or ended; an engine that is closed has no say in what the next screen's coach is doing. */
    private void said(boolean now) { if (!released) speaking = now; }

    /** #1745: closed while other engines were being tried: the default one (first) is shut down too, and an engine that
     *  answers after the close is shut down at its answer. */
    private volatile boolean released;
    void release() {
        released = true; ready = false; speaking = false;   // closed in the middle of a sentence: no end is told, and speaking outlives this screen
        try { tts.shutdown(); } catch (Exception ignored) { }
        if (first != null && first != tts) try { first.shutdown(); } catch (Exception ignored) { }
    }

    private void send(String id, String type, String error) {
        try {
            JSONObject o = new JSONObject(); o.put("type", type); if (id != null) o.put("id", id); if (error != null) o.put("error", error);
            String js = "window.__yoga2Tts && window.__yoga2Tts.receive(" + o + ")";
            main.post(() -> webView.evaluateJavascript(js, null));
        } catch (Exception ignored) { }
    }
}
