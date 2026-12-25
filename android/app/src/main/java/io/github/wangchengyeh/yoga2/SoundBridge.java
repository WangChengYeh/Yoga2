package io.github.wangchengyeh.yoga2;

import android.app.Activity;
import android.webkit.JavascriptInterface;

/** The page asks about the phone's sound (docs/VOICE.md, the same in the iPhone app): ask("look") tells it once more whether
 *  another app is in a call (window.__yoga2Call and the 'app-call' event), ask("off") lets the microphone go now. */
final class SoundBridge {
    private final Activity activity;
    private final SpeechBridge speech;
    SoundBridge(Activity activity, SpeechBridge speech) { this.activity = activity; this.speech = speech; }
    @JavascriptInterface public void ask(String cmd) { activity.runOnUiThread(() -> speech.sound(cmd)); }
}
