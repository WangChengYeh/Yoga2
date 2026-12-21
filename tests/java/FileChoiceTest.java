package io.github.wangchengyeh.yoga2;

import java.util.Arrays;

/** The page's file inputs on Android: what the picker shows (run by tests/file-chooser.test.js with javac). */
public final class FileChoiceTest {
    static void same(String[] got, String... want) { if (!Arrays.equals(got, want)) throw new AssertionError(Arrays.toString(got) + " != " + Arrays.toString(want)); }
    public static void main(String[] args) {
        same(FileChoice.mimeTypes(new String[]{".glb,model/gltf-binary"}), "*/*");                      // 選擇教練 GLB
        same(FileChoice.mimeTypes(new String[]{".json,application/json,text/plain"}), "*/*");            // 上傳課程包
        same(FileChoice.mimeTypes(new String[]{".litertlm"}), "*/*");                                     // AI model file
        same(FileChoice.mimeTypes(new String[]{"image/*"}), "image/*");                                   // a picture
        same(FileChoice.mimeTypes(new String[]{"image/png, image/JPEG", "image/png"}), "image/png", "image/jpeg");
        same(FileChoice.mimeTypes(new String[]{""}), "*/*");
        same(FileChoice.mimeTypes(null), "*/*");
        System.out.println("ok");
    }
}
