package io.github.wangchengyeh.yoga2;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.OutputConfiguration;
import android.hardware.camera2.params.SessionConfiguration;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Size;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;

/** 「掃 QR code」 (issue 2808, MCPTunnelKit docs/PROTOCOL.md 5), the same as the iPhone's Scanner (CloudLink.swift): the app's own camera reads the code on the computer's page.
 *  What it sees stays on this phone: read, not kept, not sent, no log. Only what this screen reads is taken, never a link from outside the app. On the main thread, but for the
 *  camera's own. */
final class QrScanner extends Dialog {
    private static final int MOST_POINTS = 1280 * 960;
    private final HandlerThread thread = new HandlerThread("yoga2-qr"); private final Handler main, work;
    private BiConsumer<String, String> done;
    // The camera's thread alone, from here.
    private CameraDevice camera; private ImageReader reader; private Surface shown; private boolean closed; private int turn; private byte[] light = new byte[0];
    private String id; private Size size; private int turned; private boolean focuses, front;

    static boolean can(Context context) { return context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY); }

    /** done, once: the words; or null and why; or null and null, when the person went back. The camera is allowed already. */
    QrScanner(Activity app, boolean english, BiConsumer<String, String> done) {
        super(app, android.R.style.Theme_Black_NoTitleBar_Fullscreen); this.done = done; main = new Handler(app.getMainLooper()); thread.start(); work = new Handler(thread.getLooper());
        FrameLayout all = new FrameLayout(app); all.setBackgroundColor(Color.BLACK);
        boolean found = choose(app);
        if (found) all.addView(new Picture(app), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        TextView words = new TextView(app); words.setText(english ? "Point at the QR code on your computer" : "對準電腦上的 QR code"); words.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        Button stop = new Button(app); stop.setText(english ? "Cancel" : "取消"); stop.setAllCaps(false); stop.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20); stop.setOnClickListener(pressed -> finish(null, null));
        int gap = dp(app, 24);
        for (TextView one : new TextView[] {words, stop}) { one.setTextColor(Color.WHITE); one.setGravity(Gravity.CENTER); one.setPadding(gap, gap / 2, gap, gap / 2); one.setBackgroundColor(0x99000000); one.setMinimumHeight(dp(app, 48)); }
        FrameLayout over = new FrameLayout(app);
        over.addView(words, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        over.addView(stop, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL));
        over.setOnApplyWindowInsetsListener((view, given) -> { Insets in = given.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); view.setPadding(in.left + gap, in.top + gap, in.right + gap, in.bottom + gap); return given; });
        over.setPadding(gap, gap, gap, gap); all.addView(over);
        setContentView(all); getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setOnCancelListener(back -> finish(null, null)); setOnDismissListener(gone -> finish(null, null));
        if (!found) main.post(this::cannot);
    }
    private static int dp(Context c, int n) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, c.getResources().getDisplayMetrics())); }
    private void cannot() { finish(null, "相機打不開，掃不了 QR code。關掉別的在用相機的 App 再試，或把網址和配對碼整串貼上。"); }
    /** Once: whatever came first. The camera is off before anything is said. */
    private void finish(String text, String why) {
        BiConsumer<String, String> to = done; if (to == null) return; done = null;
        work.post(() -> { close(); thread.quitSafely(); main.post(() -> { if (isShowing()) dismiss(); to.accept(text, why); }); });
    }

    /** The camera at the back, or the one there is; a picture big enough to read and small enough to be quick. */
    private boolean choose(Context context) {
        try {
            CameraManager all = context.getSystemService(CameraManager.class);
            for (String one : all.getCameraIdList()) {
                CameraCharacteristics about = all.getCameraCharacteristics(one); Integer faces = about.get(CameraCharacteristics.LENS_FACING), turn = about.get(CameraCharacteristics.SENSOR_ORIENTATION);
                StreamConfigurationMap map = about.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP); if (map == null) continue;
                boolean back = faces != null && faces == CameraCharacteristics.LENS_FACING_BACK; if (id != null && !back) continue;
                Size best = null; List<Size> shows = List.of(map.getOutputSizes(SurfaceHolder.class));
                for (Size s : map.getOutputSizes(ImageFormat.YUV_420_888)) if (shows.contains(s) && points(s) <= MOST_POINTS && (best == null || points(s) > points(best))) best = s;
                if (best == null) continue;
                id = one; size = best; turned = turn == null ? 90 : turn; front = faces != null && faces == CameraCharacteristics.LENS_FACING_FRONT; focuses = false;
                int[] ways = about.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES); if (ways != null) for (int way : ways) if (way == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE) focuses = true;
                if (back) break;
            }
        } catch (CameraAccessException | RuntimeException none) { return false; }
        return id != null;
    }
    private static int points(Size s) { return s.getWidth() * s.getHeight(); }

    /** The camera's picture over the whole screen, cut at the sides; Android turns it with the screen. */
    private final class Picture extends FrameLayout implements SurfaceHolder.Callback {
        private final SurfaceView view;
        Picture(Context context) { super(context); view = new SurfaceView(context); view.getHolder().setFixedSize(size.getWidth(), size.getHeight()); view.getHolder().addCallback(this); addView(view); }
        @Override protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
            int degrees = getDisplay() == null ? 0 : getDisplay().getRotation() * 90; boolean upright = (turned + (front ? degrees : 360 - degrees)) % 180 != 0;
            int w = right - left, h = bottom - top; float pw = upright ? size.getHeight() : size.getWidth(), ph = upright ? size.getWidth() : size.getHeight(), by = Math.max(w / pw, h / ph);
            int vw = Math.round(pw * by), vh = Math.round(ph * by); view.layout((w - vw) / 2, (h - vh) / 2, (w + vw) / 2, (h + vh) / 2);
        }
        @Override public void surfaceCreated(SurfaceHolder holder) { }
        @Override public void surfaceChanged(SurfaceHolder holder, int format, int w, int h) { if (w == size.getWidth() && h == size.getHeight()) { Surface to = holder.getSurface(); work.post(() -> open(to)); } }
        /** The camera may not draw on it any more when this is over: waited for, a moment at most. */
        @Override public void surfaceDestroyed(SurfaceHolder holder) {
            CountDownLatch off = new CountDownLatch(1); if (!work.post(() -> { shut(); off.countDown(); })) return;
            try { off.await(1, TimeUnit.SECONDS); } catch (InterruptedException stopped) { Thread.currentThread().interrupt(); }
        }
    }

    // ---- on the camera's thread

    private void close() { closed = true; shut(); }
    private void shut() {
        turn++; shown = null;
        if (camera != null) { camera.close(); camera = null; }
        if (reader != null) { reader.close(); reader = null; }
    }
    private void failed() { main.post(this::cannot); }
    /** mine: what comes from a camera that was shut meanwhile is not listened to. */
    @SuppressLint("MissingPermission") private void open(Surface to) {
        if (closed || to == shown && camera != null) return;
        shut(); shown = to; int mine = turn;
        try {
            getContext().getSystemService(CameraManager.class).openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice opened) { if (mine != turn) { opened.close(); return; } camera = opened; look(mine); }
                @Override public void onDisconnected(CameraDevice lost) { lost.close(); if (mine == turn) failed(); }
                @Override public void onError(CameraDevice broken, int error) { broken.close(); if (mine == turn) failed(); }
            }, work);
        } catch (CameraAccessException | RuntimeException no) { failed(); }
    }
    private void look(int mine) {
        try {
            reader = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.YUV_420_888, 2); reader.setOnImageAvailableListener(this::read, work);
            CaptureRequest.Builder ask = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW); ask.addTarget(shown); ask.addTarget(reader.getSurface());
            if (focuses) ask.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
            camera.createCaptureSession(new SessionConfiguration(SessionConfiguration.SESSION_REGULAR, List.of(new OutputConfiguration(shown), new OutputConfiguration(reader.getSurface())), work::post, new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession ready) { if (mine != turn) return; try { ready.setRepeatingRequest(ask.build(), null, work); } catch (CameraAccessException | RuntimeException no) { failed(); } }
                @Override public void onConfigureFailed(CameraCaptureSession not) { if (mine == turn) failed(); }
            }));
        } catch (CameraAccessException | RuntimeException no) { failed(); }
    }
    private void read(ImageReader from) {
        String text; if (closed || from != reader) return;
        try (Image picture = from.acquireLatestImage()) {
            if (picture == null) return;
            Image.Plane plane = picture.getPlanes()[0]; ByteBuffer bytes = plane.getBuffer(); int stride = plane.getRowStride(), most = stride * picture.getHeight(); // Y: a byte for each point, always
            if (light.length != most) light = new byte[most];
            bytes.get(light, 0, Math.min(bytes.remaining(), most)); text = QrText.read(light, stride, picture.getWidth(), picture.getHeight());
        } catch (IllegalStateException shutNow) { return; }
        if (text != null) { closed = true; main.post(() -> finish(text, null)); }
    }
}
