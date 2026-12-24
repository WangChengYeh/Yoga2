package io.github.wangchengyeh.yoga2;

import android.content.Intent;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * The dev version only (src/debug; the store's version has the empty one in src/release): a recording in place of the
 * microphone, so that a spoken command can be tested with nobody speaking and nothing heard (scripts/android-voice-test.mjs).
 * On only when the app is started over adb with --ez selftest true --ez testSound true. The recognizer then reads silence,
 * and each recording the page hands over (say), at the speed it would be spoken. The phone is not put in call mode
 * meanwhile (SpeechBridge), so with the media volume at 0 the coach is not heard either.
 */
final class TestSound {
    private static volatile boolean on;
    private static byte[] clip = new byte[0];
    private static int at;
    private static android.content.Context context;
    private static final Object LOCK = new Object();

    static boolean on() { return on; }

    static void attach(WebView webView, Intent intent) {
        context = webView.getContext().getApplicationContext();
        on = intent.getBooleanExtra("selftest", false) && intent.getBooleanExtra("testSound", false);
        if (on) webView.addJavascriptInterface(new TestSound(), "Yoga2TestSound");
    }

    /** 16 kHz, 16-bit mono samples, base64: what the recognizer hears next. */
    @JavascriptInterface public void say(String base64) { byte[] pcm = Base64.decode(base64, Base64.DEFAULT); synchronized (LOCK) { clip = pcm; at = 0; } }
    /** What the app's own recognizer (LocalSpeech) writes for a recording, at once and not through the lesson; on every phone, also one that listens with Google's. */
    @JavascriptInterface public String heardIn(String base64) {
        byte[] pcm = Base64.decode(base64, Base64.DEFAULT); short[] sound = new short[pcm.length / 2];
        java.nio.ByteBuffer.wrap(pcm).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(sound);
        return LocalSpeech.heardIn(context, sound);
    }
    /** Bytes of the recording not read yet. */
    @JavascriptInterface public int left() { synchronized (LOCK) { return clip.length - at; } }

    /** A recognizer took sound in the last half second: it listens. */
    @JavascriptInterface public boolean listening() { return System.currentTimeMillis() - readAt < 500; }
    private static volatile long readAt;

    /** As AudioRecord.read: waits as long as the sound lasts. */
    static int read(byte[] buffer) throws InterruptedException {
        readAt = System.currentTimeMillis();
        Thread.sleep(buffer.length * 1000L / (MicSound.RATE * 2));
        java.util.Arrays.fill(buffer, (byte) 0);
        synchronized (LOCK) { int n = Math.min(buffer.length, clip.length - at); System.arraycopy(clip, at, buffer, 0, n); at += n; }
        return buffer.length;
    }
    /** The same as samples, for the app's own recognizer (LocalSpeech). */
    static int read(short[] samples) throws InterruptedException {
        byte[] b = new byte[samples.length * 2]; read(b);
        java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(samples);
        return samples.length;
    }
}
