package io.github.wangchengyeh.yoga2;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import java.util.Arrays;
import java.util.Random;

/** issue 2808: the app reads a computer's QR code out of a camera picture (QrText.java, ZXing). */
public final class QrTextTest {
    static final int W = 1280, H = 960, STRIDE = 1344;
    static void is(boolean right, Object what) { if (!right) throw new AssertionError(String.valueOf(what)); }
    /** A picture as the camera has it: the code size points wide, turned, a little grey and with noise, in lines longer than the picture. */
    static byte[] picture(String words, int size, double turned) throws Exception {
        BitMatrix code = new QRCodeWriter().encode(words, BarcodeFormat.QR_CODE, 0, 0); byte[] light = new byte[STRIDE * H]; Random some = new Random(7); double cos = Math.cos(Math.toRadians(turned)), sin = Math.sin(Math.toRadians(turned)), one = (double) size / code.getWidth();
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
            double dx = x - W / 2.0, dy = y - H / 2.0; int cx = (int) Math.floor((dx * cos + dy * sin) / one + code.getWidth() / 2.0), cy = (int) Math.floor((dy * cos - dx * sin) / one + code.getHeight() / 2.0);
            boolean in = cx >= 0 && cy >= 0 && cx < code.getWidth() && cy < code.getHeight(); light[y * STRIDE + x] = (byte) ((in ? code.get(cx, cy) ? 50 : 205 : 120) + some.nextInt(25) - 12);
        }
        return light;
    }
    static String read(byte[] light) { return QrText.read(light, STRIDE, W, H); }

    public static void main(String[] args) throws Exception {
        String words = "https://quick-fox.ngrok-free.app ABCD-EFGH-JKMN";
        for (int turned : new int[] {0, 90, 180, 270, 20, 45}) is(words.equals(read(picture(words, 500, turned))), "turned " + turned); // the phone held any way
        is(words.equals(read(picture(words, 220, 5))), "from further away");
        is("https://quick-fox.ngrok-free.app".equals(read(picture("https://quick-fox.ngrok-free.app", 500, 0))), "an address alone is read, and then said to have no code");
        is(read(picture("a".repeat(300), 900, 0)) != null && read(picture("a".repeat(301), 900, 0)) == null, "300 letters at most");
        byte[] none = new byte[STRIDE * H]; is(read(none) == null, "black"); new Random(1).nextBytes(none); is(read(none) == null, "noise"); is(read(new byte[0]) == null, "nothing");
        byte[] half = picture(words, 500, 0); Arrays.fill(half, STRIDE * (H / 2), half.length, (byte) 120); is(read(half) == null, "half a code");
        System.out.println("ok");
    }
}
