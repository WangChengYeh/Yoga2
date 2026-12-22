package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

/** The app's own page in the phone's settings (#1588: a camera or microphone refused had no way back; the page said
 *  「請在瀏覽器允許」). src/devices/platform/permission-help.js calls it when the person taps the camera or microphone button
 *  that shows it was refused. */
final class SettingsBridge {
    private final Context context;

    SettingsBridge(Context context) { this.context = context; }

    @JavascriptInterface public boolean open() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            return true;
        } catch (RuntimeException error) {
            return false;
        }
    }
}
