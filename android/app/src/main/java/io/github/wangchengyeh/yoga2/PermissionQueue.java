package io.github.wangchengyeh.yoga2;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * #1658: one permission request at a time. Android shows one; a second asked meanwhile is cancelled at once (an empty
 * answer), and the answer was given to whoever waited, whatever was asked: on the first lesson the camera (the page's
 * request) and the microphone (listening) were asked together, so the camera could be taken as refused before the person
 * answered. Here each request waits its turn, has its own code, and only its own answer runs its callbacks; permissions
 * asked again while a request with them waits share that request. Callers look at what was allowed themselves (the answer
 * may be empty). Plain Java, tested alone (tests/java/PermissionQueueTest.java).
 */
final class PermissionQueue {
    interface Asker { void ask(String[] permissions, int code); }

    private static final class Request {
        final String[] permissions; final List<Runnable> then = new ArrayList<>(); int code;
        Request(String[] permissions) { this.permissions = permissions.clone(); Arrays.sort(this.permissions); }
    }

    private final Asker asker;
    private final ArrayDeque<Request> waiting = new ArrayDeque<>();
    private Request asking;
    private int nextCode = 100;

    PermissionQueue(Asker asker) { this.asker = asker; }

    /** Ask for permissions; then runs once the person answered (or Android cancelled it). */
    void ask(String[] permissions, Runnable then) {
        Request wanted = new Request(permissions);
        // Already asked (or about to be) with these among others: shared. Asked again right after a no, Android takes the
        // second no as 「don't ask again」.
        Request same = asking != null && covers(asking, wanted) ? asking : null;
        for (Request r : waiting) if (same == null && covers(r, wanted)) same = r;
        (same != null ? same : add(wanted)).then.add(then);
        next();
    }

    /** Android's answer (onRequestPermissionsResult): only the request with this code is answered. */
    void answered(int code) {
        if (asking == null || asking.code != code) return;
        Request done = asking; asking = null;
        for (Runnable r : done.then) r.run();
        next();
    }

    boolean asking() { return asking != null; }

    /** #1787: the page reloaded or the app closes: every request is forgotten, its callbacks never run (they were the old
     *  page's), and a late answer for one answers nothing. Without this, a request Android never answered kept every later
     *  one waiting behind it. */
    void clear() { asking = null; waiting.clear(); }

    private Request add(Request r) { waiting.add(r); return r; }
    private static boolean covers(Request r, Request wanted) { return Arrays.asList(r.permissions).containsAll(Arrays.asList(wanted.permissions)); }

    private void next() {
        if (asking != null || waiting.isEmpty()) return;
        asking = waiting.poll(); asking.code = nextCode++;
        asker.ask(asking.permissions, asking.code);
    }
}
