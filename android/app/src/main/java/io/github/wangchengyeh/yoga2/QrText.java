package io.github.wangchengyeh.yoga2;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.List;
import java.util.Map;

/** The words in a QR code, out of one picture's brightness (ZXing, no network and no Google service). The picture is not kept. */
final class QrText {
    /** As the iPhone's: a computer's address and code are about 60 letters, more is something else. */
    static final int MOST = 300;
    private QrText() { }
    /** light: a byte for each point, stride to a line. null: no QR code in it, or one that is not for us. */
    static String read(byte[] light, int stride, int width, int height) {
        try {
            String text = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new PlanarYUVLuminanceSource(light, stride, height, 0, 0, width, height, false))),
                Map.of(DecodeHintType.TRY_HARDER, true, DecodeHintType.POSSIBLE_FORMATS, List.of(BarcodeFormat.QR_CODE))).getText();
            return text == null || text.isEmpty() || text.length() > MOST ? null : text;
        } catch (ReaderException | RuntimeException none) { return null; } // half a code in sight can also break the reader
    }
}
