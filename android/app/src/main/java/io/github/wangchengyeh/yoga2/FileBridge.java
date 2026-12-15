package io.github.wangchengyeh.yoga2;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import java.io.OutputStream;

/** A file the page saves (src/save-file.js: the debug pack ZIP, a course pack). The WebView has no
 *  downloads (the person, 2026-12-12: 「ZIP 無法下載」), so the page hands the file here and it goes
 *  to the phone's 下載 (Downloads) folder, where the Files app shows it. No permission needed. */
final class FileBridge {
    private final Context context;

    FileBridge(Context context) { this.context = context; }

    /** Returns the folder it went to ("下載") once the file is written in full and published, or "" if it could not
     *  be saved; a file not saved in full is taken out again and the step that failed goes to the log (SaveSteps,
     *  issue 666). There is no cancel: nothing asks the person. */
    @JavascriptInterface public String save(String name, String mime, String base64) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String safe = name == null || name.isEmpty() ? "yoga2-file" : name.replaceAll("[/\\\\:]", "_");
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
            values.put(MediaStore.Downloads.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            ContentResolver resolver = context.getContentResolver();
            boolean saved = SaveSteps.save(new SaveSteps.Store<Uri>() {
                public Uri create() { return resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values); }
                public OutputStream open(Uri file) throws Exception { return resolver.openOutputStream(file); }
                public int publish(Uri file) {
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Downloads.IS_PENDING, 0);
                    return resolver.update(file, done, null, null);
                }
                public void remove(Uri file) { resolver.delete(file, null, null); }
            }, data, (step, why) -> Log.w("Yoga2Save", safe + ": " + step + " failed: " + why));
            return saved ? "下載" : "";
        } catch (Exception error) {
            return "";
        }
    }
}
