package io.github.wangchengyeh.yoga2;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Issue 666: every step of saving to Downloads fails safely (run by tests/save-file.test.js with javac). */
public final class SaveStepsTest {
    static final class Fake implements SaveSteps.Store<String> {
        final String fail; final int rows; final List<String> did = new ArrayList<>();
        Fake(String fail, int rows) { this.fail = fail; this.rows = rows; }
        void step(String s) throws Exception { did.add(s); if (s.equals(fail)) throw new IOException(s + " broke"); }
        public String create() throws Exception { step("create"); return fail.equals("null-create") ? null : "f"; }
        public OutputStream open(String f) throws Exception {
            step("open"); if (fail.equals("null-open")) return null;
            return new OutputStream() {
                public void write(int b) throws IOException { }
                public void write(byte[] b) throws IOException { did.add("write"); if (fail.equals("write")) throw new IOException("write broke"); }
                public void close() throws IOException { did.add("close"); if (fail.equals("close")) throw new IOException("close broke"); }
            };
        }
        public int publish(String f) throws Exception { step("publish"); return rows; }
        public void remove(String f) throws Exception { step("remove"); }
    }

    static void check(String fail, int rows, boolean ok, String loggedStep, boolean removed) {
        Fake store = new Fake(fail, rows); List<String> log = new ArrayList<>();
        boolean saved = SaveSteps.save(store, new byte[] { 1 }, (step, why) -> log.add(step));
        String where = fail + "/" + rows + " did " + store.did + " log " + log;
        if (saved != ok) throw new AssertionError("saved " + saved + ": " + where);
        if (store.did.contains("remove") != removed) throw new AssertionError("removed: " + where);
        if (loggedStep == null ? !log.isEmpty() : !log.contains(loggedStep)) throw new AssertionError("log: " + where);
    }

    public static void main(String[] args) {
        check("", 1, true, null, false);
        check("create", 1, false, "create", false);
        check("null-create", 1, false, "create", false);
        check("open", 1, false, "open", true);
        check("null-open", 1, false, "open", true);
        check("write", 1, false, "write", true);
        check("close", 1, false, "close", true);
        check("", 0, false, "publish", true);
        check("publish", 1, false, "publish", true);
        check("remove", 0, false, "remove", true);   // the cleanup failing is logged too
        System.out.println("ok");
    }
}
