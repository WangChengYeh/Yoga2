// Issue 1635: what the Android app holds outside one screen (the phone's audio mode listener, 「she is talking」) is let go when that
// screen closes: the real CallAudio.java and TtsBridge.java, compiled here over the few Android classes they call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANDROID_JAVA, javaTest } from './helpers/java.js';

const stubs = {
  // As Android: every listener hears every change of the mode, posted on its executor, until it is taken off.
  'android.media.AudioManager': `import java.util.*; import java.util.concurrent.Executor;
    public class AudioManager { public static final int MODE_NORMAL = 0, MODE_IN_COMMUNICATION = 3, STREAM_VOICE_CALL = 0, STREAM_MUSIC = 3, GET_DEVICES_OUTPUTS = 2;
      public interface OnModeChangedListener { void onModeChanged(int mode); }
      private int mode; private final Map<OnModeChangedListener, Executor> all = new LinkedHashMap<>(); public int watchers() { return all.size(); }
      public void addOnModeChangedListener(Executor e, OnModeChangedListener l) { all.put(l, e); } public void removeOnModeChangedListener(OnModeChangedListener l) { all.remove(l); }
      public int getMode() { return mode; } public void setMode(int m) { if (m == mode) return; mode = m; for (var e : all.entrySet()) e.getValue().execute(() -> e.getKey().onModeChanged(m)); }
      public int getStreamMaxVolume(int s) { return 10; } public int getStreamVolume(int s) { return 5; } public void setStreamVolume(int s, int v, int f) { }
      public AudioDeviceInfo getCommunicationDevice() { return null; } public List<AudioDeviceInfo> getAvailableCommunicationDevices() { return List.of(); }
      public boolean setCommunicationDevice(AudioDeviceInfo d) { return true; } public void clearCommunicationDevice() { } public AudioDeviceInfo[] getDevices(int f) { return new AudioDeviceInfo[0]; } }`,
  'android.media.AudioDeviceInfo': 'public class AudioDeviceInfo { public static final int TYPE_BUILTIN_SPEAKER = 2; public int getType() { return 2; } }',
  'android.media.AudioAttributes': `public class AudioAttributes { public static final int USAGE_VOICE_COMMUNICATION = 2, USAGE_MEDIA = 1, CONTENT_TYPE_SPEECH = 1;
      public static class Builder { public Builder setUsage(int u) { return this; } public Builder setContentType(int c) { return this; } public AudioAttributes build() { return new AudioAttributes(); } } }`,
  'android.os.Looper': 'import java.util.*; public class Looper { static final ArrayDeque<Runnable> all = new ArrayDeque<>(); public static void post(Runnable r) { all.add(r); } public static Looper getMainLooper() { return null; } public static void run() { while (!all.isEmpty()) all.poll().run(); } }',
  'android.os.Handler': 'public class Handler { public Handler(Looper l) { } public boolean post(Runnable r) { Looper.post(r); return true; } public boolean postDelayed(Runnable r, long ms) { return true; /* later than this test looks */ } public void removeCallbacks(Runnable r) { } }',
  'android.os.Bundle': 'public class Bundle { public void putFloat(String k, float v) { } }',
  'android.content.SharedPreferences': 'public interface SharedPreferences { int getInt(String k, int d); Editor edit(); interface Editor { Editor putInt(String k, int v); void apply(); } }',
  'android.content.Context': `public class Context { public static final String AUDIO_SERVICE = "audio"; public static final int MODE_PRIVATE = 0; public final android.media.AudioManager audio = new android.media.AudioManager();
      public Context getApplicationContext() { return this; } public Object getSystemService(String s) { return audio; } public java.util.concurrent.Executor getMainExecutor() { return android.os.Looper::post; }
      public SharedPreferences getSharedPreferences(String n, int m) { return new SharedPreferences() { public int getInt(String k, int d) { return d; } public Editor edit() { return new Editor() { public Editor putInt(String k, int v) { return this; } public void apply() { } }; } }; } }`,
  'android.speech.tts.UtteranceProgressListener': 'public abstract class UtteranceProgressListener { public abstract void onStart(String id); public abstract void onDone(String id); public abstract void onError(String id); public void onError(String id, int code) { } public void onStop(String id, boolean cut) { } }',
  'android.speech.tts.Voice': 'public class Voice { public java.util.Set<String> getFeatures() { return null; } public String getName() { return ""; } public java.util.Locale getLocale() { return java.util.Locale.CHINESE; } public boolean isNetworkConnectionRequired() { return false; } }',
  'android.speech.tts.TextToSpeech': `import java.util.*;
    public class TextToSpeech { public static final int SUCCESS = 0, QUEUE_ADD = 1, ERROR_NETWORK = -6, ERROR_NETWORK_TIMEOUT = -7; public interface OnInitListener { void onInit(int status); }
      public static class Engine { public static final String KEY_FEATURE_NOT_INSTALLED = "n", KEY_PARAM_VOLUME = "v"; } public static class EngineInfo { public String name; }
      public static final List<TextToSpeech> made = new ArrayList<>(); public UtteranceProgressListener listener;
      public TextToSpeech(android.content.Context c, OnInitListener l) { made.add(this); } public TextToSpeech(android.content.Context c, OnInitListener l, String engine) { this(c, l); }
      public int isLanguageAvailable(Locale l) { return 1; } public int setLanguage(Locale l) { return 1; } public List<EngineInfo> getEngines() { return List.of(); } public String getDefaultEngine() { return ""; } public Set<Voice> getVoices() { return Set.of(); }
      public int setOnUtteranceProgressListener(UtteranceProgressListener l) { listener = l; return 0; } public int setAudioAttributes(android.media.AudioAttributes a) { return 0; } public int setVoice(Voice v) { return 0; } public int setPitch(float p) { return 0; } public int setSpeechRate(float r) { return 0; }
      public int speak(CharSequence t, int q, android.os.Bundle b, String id) { return 0; } public int stop() { return 0; } public void shutdown() { } }`,
  'android.webkit.WebView': 'public class WebView { public void evaluateJavascript(String js, Object then) { } }',
  'android.webkit.JavascriptInterface': 'public @interface JavascriptInterface { }',
  'org.json.JSONObject': 'public class JSONObject { public JSONObject put(String k, Object v) { return this; } }',
  'org.json.JSONArray': 'public class JSONArray { public JSONArray put(Object v) { return this; } }',
};

test('issue 1635: the Android screen made again while she talks and listens: the old one lets go of the phone\'s calls and of 「she is talking」', t => {
  const said = javaTest(t, 'CallRelease', { source: ['CallAudio', 'CallMode', 'PhoneCall', 'TtsBridge', 'VoicePick'].map(n => `${ANDROID_JAVA}${n}.java`), stubs }); if (said == null) return;
  assert.equal(said, 'ok');
});
test('issue 1635: SpeechBridge lets its CallAudio go when the screen closes', () => {
  assert.match(readFileSync(`${ANDROID_JAVA}SpeechBridge.java`, 'utf8'), /void release\(\) \{[^\n]*call\.release\(\);/);
});
