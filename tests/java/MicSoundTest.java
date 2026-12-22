package io.github.wangchengyeh.yoga2;

/** Issue 1751: SpeechBridge's own-microphone sums run for real (tests/android-decisions.test.js with javac). */
public final class MicSoundTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        // 16-bit little-endian: 1000, -2000, 32767, -32768 (the loudest is taken as its size).
        byte[] b = { (byte) 0xe8, 0x03, 0x30, (byte) 0xf8, (byte) 0xff, 0x7f, 0x00, (byte) 0x80 };
        check(MicSound.loudest(b, 4, 0) == 2000, "issue 1628: the loudest of the first two samples");
        check(MicSound.loudest(b, 6, 0) == 32767, "issue 1628: a full-scale sample");
        check(MicSound.loudest(b, 8, 0) == 32768, "issue 1628: the most negative sample counts by its size");
        check(MicSound.loudest(b, 3, 5000) == 5000, "a louder one heard before is kept; a half sample is not read");
        check(MicSound.loudest(new byte[4], 4, 0) == 0, "silence");
        // #1627: 2.5 s of 16 kHz 16-bit sound is 80000 bytes.
        check(!MicSound.readEnough(79999) && MicSound.readEnough(80000), "issue 1627: under 2.5 s taken: the old way");
        check(!MicSound.readEnough(0), "nothing taken");
        System.out.println("ok");
    }
}
