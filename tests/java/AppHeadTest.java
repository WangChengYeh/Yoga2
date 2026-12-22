package io.github.wangchengyeh.yoga2;

import java.nio.file.Files;
import java.nio.file.Path;

/** Issue 1657: the app's script is the first script of every page it serves, so window.__yoga2App is set before any of the
 *  page's code (run by tests/app-head.test.js with javac; args[0] is the real index.html). */
public final class AppHeadTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) throws Exception {
        // The real page: the app's script comes before the import map and every other script.
        String page = AppHead.withAppScript(Files.readString(Path.of(args[0])));
        int app = page.indexOf(AppHead.TAG), firstOther = page.indexOf("<script", app + AppHead.TAG.length());
        check(app > 0 && app < page.indexOf("</head>"), "in the head");
        check(page.indexOf("<script") == app, "before every other script");
        check(firstOther > app, "the page's own scripts are still there");
        check(page.trim().toLowerCase().startsWith("<!doctype html>"), "the doctype stays first (no quirks mode)");
        check(page.indexOf(AppHead.TAG, app + 1) < 0, "once");

        // <header> is not the head; attributes on <head> are fine.
        check(AppHead.withAppScript("<html><header>x</header><head lang=\"x\"><script>a</script></head></html>")
            .equals("<html><header>x</header><head lang=\"x\">" + AppHead.TAG + "<script>a</script></head></html>"), "head with attributes, not header");
        check(AppHead.withAppScript("<!DOCTYPE html><HTML><HEAD></HEAD></HTML>").equals("<!DOCTYPE html><HTML><HEAD>" + AppHead.TAG + "</HEAD></HTML>"), "upper case");
        // No head: after <html>, else after the doctype, never before it.
        check(AppHead.withAppScript("<!doctype html><html><body></body></html>").equals("<!doctype html><html>" + AppHead.TAG + "<body></body></html>"), "no head");
        check(AppHead.withAppScript("<!doctype html><p>x").equals("<!doctype html>" + AppHead.TAG + "<p>x"), "doctype only");
        check(AppHead.withAppScript("<p>x").equals(AppHead.TAG + "<p>x"), "bare");

        // Which paths are pages.
        check(AppHead.isPage("") && AppHead.isPage("coaches/") && AppHead.isPage("help.HTML"), "pages");
        check(!AppHead.isPage("src/app.js") && !AppHead.isPage("public/models/luna-v2.glb") && !AppHead.isPage("x.html.map"), "not pages");

        // An asset read to its end, however little each read gives, without InputStream.readAllBytes (Android 13 and up).
        String long_ = "頁面 page ".repeat(5000); byte[] bytes = long_.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        java.io.InputStream slow = new java.io.ByteArrayInputStream(bytes) {
            @Override public synchronized int read(byte[] to, int from, int n) { return super.read(to, from, Math.min(n, 7)); }
            @Override public byte[] readAllBytes() { throw new NoSuchMethodError("not on Android 12"); }
        };
        check(AppHead.text(slow).equals(long_), "the whole text");
        check(AppHead.text(new java.io.ByteArrayInputStream(new byte[0])).isEmpty(), "an empty file");
        System.out.println("ok");
    }
}
