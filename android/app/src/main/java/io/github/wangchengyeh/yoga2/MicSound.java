package io.github.wangchengyeh.yoga2;

/**
 * #1751: SpeechBridge's own-microphone sums, in plain Java so they run in tests (tests/java/MicSoundTest.java): the loudest
 * sample heard (#1628, the self-test's microphonePeak) and whether the recognizer read enough of the app's sound (#1627).
 */
final class MicSound {
    /** 16 kHz, 16-bit mono: what the app's own microphone records and hands the recognizer. */
    static final int RATE = 16000;

    private MicSound() { }

    /** The loudest of n bytes of 16-bit little-endian samples, or top if none is louder. */
    static int loudest(byte[] buffer, int n, int top) {
        for (int i = 0; i + 1 < n; i += 2) { int v = Math.abs((short) ((buffer[i] & 0xff) | (buffer[i + 1] << 8))); if (v > top) top = v; }
        return top;
    }

    /** #1627: after 4 s, under 2.5 s of the app's sound taken means the recognizer did not read it: listen the old way. */
    static boolean readEnough(long bytes) { return bytes >= RATE * 2L * 5 / 2; }
}
