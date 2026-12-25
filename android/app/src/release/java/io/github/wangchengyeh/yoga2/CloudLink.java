package io.github.wangchengyeh.yoga2;

import java.io.File;

/** The store's version has no line to a host (docs/REMOTE.md): the other CloudLink (src/debug) is for the owner's own phone. */
final class CloudLink {
    interface Page { void ask(int number, String request); void changed(); void later(int number, String answer); }
    CloudLink(File folder, String test, Page page) { }
    String ask(String what, String typed, int number) { return "{\"offered\":false}"; }
    void answer(int number, String text) { }
    void pageGone() { }
    void front() { }
    void back() { }
}
