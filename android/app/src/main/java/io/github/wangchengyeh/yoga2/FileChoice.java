package io.github.wangchengyeh.yoga2;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Agent 3 / store rule: the page's own file inputs (選擇教練 GLB, 上傳課程包, a picture, the AI model file) open
 * Android's file picker; the file is read on the phone only. What the picker may show, from the input's accept:
 * MIME types (image/*, application/json) are passed on; a file ending (.glb, .json, .litertlm) has no reliable MIME
 * type on Android (a .glb is often application/octet-stream), so then every file is shown and the page checks it.
 * Plain Java so tests/java/FileChoiceTest.java can run it.
 */
final class FileChoice {
    private FileChoice() { }

    static String[] mimeTypes(String[] accept) {
        List<String> types = new ArrayList<>();
        if (accept != null) for (String entry : accept) {
            if (entry == null) continue;
            for (String part : entry.split(",")) {
                String t = part.trim().toLowerCase(Locale.ROOT);
                if (t.isEmpty()) continue;
                if (!t.contains("/")) return new String[]{"*/*"};   // a file ending: show everything
                if (!types.contains(t)) types.add(t);
            }
        }
        return types.isEmpty() ? new String[]{"*/*"} : types.toArray(new String[0]);
    }
}
