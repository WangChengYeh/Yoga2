package io.github.wangchengyeh.yoga2;

import java.io.IOException;
import java.io.OutputStream;

/** The steps of saving one file to Downloads (FileBridge), without Android, so they can be tested alone
 *  (tests/java/SaveStepsTest.java). Success only when the file is made, written, closed and published (one
 *  row updated); any step failing — or publishing updating no row — takes the file out again and says why
 *  (issue 666, second review: the publish step was outside the cleanup and its count was not looked at). */
final class SaveSteps {
    interface Store<T> {
        T create() throws Exception;
        OutputStream open(T file) throws Exception;
        int publish(T file) throws Exception;
        void remove(T file) throws Exception;
    }

    interface Log { void failed(String step, String why); }

    static <T> boolean save(Store<T> store, byte[] data, Log log) {
        T file;
        try { file = store.create(); } catch (Exception error) { log.failed("create", String.valueOf(error)); return false; }
        if (file == null) { log.failed("create", "no file"); return false; }
        String step = "open";
        try {
            try (OutputStream out = store.open(file)) {
                if (out == null) throw new IOException("no output stream");
                step = "write"; out.write(data);
                step = "close";
            }
            step = "publish";
            int rows = store.publish(file);
            if (rows != 1) throw new IOException("publish updated " + rows + " rows");
            return true;
        } catch (Exception error) {
            log.failed(step, String.valueOf(error));
            try { store.remove(file); } catch (Exception again) { log.failed("remove", String.valueOf(again)); }
            return false;
        }
    }
}
