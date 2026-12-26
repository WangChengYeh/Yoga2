// issue 1632, round 2: after the recorder's read() failed once (another app took the microphone), its thread stopped but the
// recorder was kept, and begin() opened no new one: every later round heard nothing until the app was closed. MicKeeper.java
// itself runs here, on small stand-ins for the Android classes it uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ANDROID_JAVA, hasJdk, javaTool } from './helpers/java.js';
import { tempDir } from './helpers/temp-dir.js';

const FILES = {
  'io/github/wangchengyeh/yoga2/CallAudio.java': 'package io.github.wangchengyeh.yoga2; final class CallAudio { static final java.util.Set<Integer> OURS = new java.util.HashSet<>(); }',
  'android/annotation/SuppressLint.java': 'package android.annotation; public @interface SuppressLint { String[] value(); }',
  'android/os/Looper.java': 'package android.os; public class Looper { public static Looper getMainLooper() { return null; } }',
  'android/os/Handler.java': 'package android.os; public class Handler { public Handler(Looper l) { } public boolean postDelayed(Runnable r, long ms) { return true; } public void removeCallbacks(Runnable r) { } }',
  'android/media/AudioFormat.java': 'package android.media; public class AudioFormat { public static final int CHANNEL_IN_MONO = 16, ENCODING_PCM_16BIT = 2; }',
  'android/media/MediaRecorder.java': 'package android.media; public class MediaRecorder { public static class AudioSource { public static final int VOICE_COMMUNICATION = 7, VOICE_RECOGNITION = 6; } }',
  'android/media/audiofx/AcousticEchoCanceler.java': 'package android.media.audiofx; public class AcousticEchoCanceler { public static boolean isAvailable() { return false; } public static AcousticEchoCanceler create(int s) { return null; } public int setEnabled(boolean on) { return 0; } public boolean getEnabled() { return false; } public void release() { } }',
  // The first recorder ever made gives sound twice, then fails; the ones after it go on.
  'android/media/AudioRecord.java': `package android.media; public class AudioRecord {
    public static final int STATE_INITIALIZED = 1; public static int made, open; private final int mine; private int reads; private volatile boolean released;
    public AudioRecord(int source, int rate, int channel, int encoding, int size) { mine = ++made; open++; }
    public static int getMinBufferSize(int a, int b, int c) { return 1280; }
    public int getState() { return STATE_INITIALIZED; } public int getAudioSessionId() { return 1; } public void startRecording() { } public void stop() { }
    public void release() { released = true; open--; }
    public int read(short[] to, int from, int n) { if (released || (mine == 1 && ++reads > 2)) return -6; try { Thread.sleep(5); } catch (InterruptedException e) { } return n; } }`,
  'io/github/wangchengyeh/yoga2/SpeechBridge.java': 'package io.github.wangchengyeh.yoga2; class SpeechBridge { static int peak() { return 0; } static void heard(int v) { } }',
  'io/github/wangchengyeh/yoga2/TestSound.java': 'package io.github.wangchengyeh.yoga2; class TestSound { static boolean on() { return false; } static int read(short[] s) throws InterruptedException { return -1; } }',
  'io/github/wangchengyeh/yoga2/Run.java': `package io.github.wangchengyeh.yoga2; public class Run { public static void main(String[] a) throws Exception {
    MicKeeper keeper = new MicKeeper(); short[] to = new short[1600]; long[] at = { keeper.begin(100) };
    for (int i = 0; i < 200 && keeper.open(); i++) Thread.sleep(5);
    System.out.print("stopped " + !keeper.open()); keeper.end(at[0], false);
    at[0] = keeper.begin(100); int heard = 0; for (int i = 0; i < 20 && heard == 0; i++) heard = keeper.read(at, to, 50);
    System.out.print(", heard again " + (heard > 0) + ", made " + android.media.AudioRecord.made + ", open " + android.media.AudioRecord.open);
    keeper.end(at[0], false); at[0] = keeper.begin(100); System.out.print(", kept for the next round " + (android.media.AudioRecord.made == 2));
    keeper.close(); System.out.println(", left open " + android.media.AudioRecord.open); System.exit(0); } }`,
};

test('issue 1632: a recorder that failed is let go and the next listening round opens a new one', t => {
  if (!hasJdk()) { t.skip('no JDK'); return; }
  const dir = tempDir('mic-keeper-'), files = Object.entries(FILES).map(([name, text]) => { const f = join(dir, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); return f; });
  execFileSync(javaTool('javac'), ['-d', join(dir, 'out'), ...files, ...['MicKeeper', 'MicGate', 'PcmRing'].map(n => `${ANDROID_JAVA}${n}.java`)]);
  assert.equal(execFileSync(javaTool('java'), ['-cp', join(dir, 'out'), 'io.github.wangchengyeh.yoga2.Run']).toString().trim(),
    'stopped true, heard again true, made 2, open 1, kept for the next round true, left open 0');
});
