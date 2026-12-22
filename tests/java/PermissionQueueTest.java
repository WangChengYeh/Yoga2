package io.github.wangchengyeh.yoga2;

import java.util.ArrayList;
import java.util.List;

/** Issue 1658: the camera and the microphone asked together on the first lesson: one request at a time, and each answer
 *  goes only to its own request (run by tests/permission-queue.test.js with javac). */
public final class PermissionQueueTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        List<int[]> shown = new ArrayList<>(); List<String> asked = new ArrayList<>(), done = new ArrayList<>();
        PermissionQueue q = new PermissionQueue((permissions, code) -> { shown.add(new int[]{code}); asked.add(String.join("+", permissions)); });
        // The page asks for the camera, listening asks for the microphone right after.
        q.ask(new String[]{"CAMERA"}, () -> done.add("camera"));
        q.ask(new String[]{"RECORD_AUDIO"}, () -> done.add("microphone"));
        check(shown.size() == 1 && asked.get(0).equals("CAMERA"), "one request shown at a time");
        int camera = shown.get(0)[0];
        // An answer for another code (the old fixed codes, a cancelled request) answers nothing.
        q.answered(3); q.answered(camera + 50);
        check(done.isEmpty(), "the camera is not taken as answered by another request's answer");
        // The person answers the camera: its callback runs, then the microphone is asked.
        q.answered(camera);
        check(done.equals(List.of("camera")) && shown.size() == 2 && asked.get(1).equals("RECORD_AUDIO"), "then the microphone");
        // The microphone asked again (listening again, the page's own request) while it is shown: shared, not shown twice.
        q.ask(new String[]{"RECORD_AUDIO"}, () -> done.add("microphone again"));
        check(shown.size() == 2, "the same request is not shown twice");
        q.answered(shown.get(1)[0]);
        check(done.equals(List.of("camera", "microphone", "microphone again")) && !q.asking(), "both told, nothing left");
        // Order of the permissions does not make another request.
        q.ask(new String[]{"CAMERA", "RECORD_AUDIO"}, () -> { }); q.ask(new String[]{"RECORD_AUDIO", "CAMERA"}, () -> { });
        check(shown.size() == 3, "same permissions in another order: one request");
        // The page asks camera and microphone; listening asks the microphone: one dialog, not a second one after a no.
        q.ask(new String[]{"RECORD_AUDIO"}, () -> done.add("listening"));
        check(shown.size() == 3, "the microphone alone shares the request that has it");
        q.answered(shown.get(2)[0]);
        check(done.get(done.size() - 1).equals("listening"), "and is told its answer");
        // Issue 1787: Android never answers a request (it can happen), then the page reloads: the queue is not stuck behind it.
        q.ask(new String[]{"CAMERA"}, () -> done.add("never answered"));
        q.ask(new String[]{"RECORD_AUDIO"}, () -> done.add("behind it"));
        int lost = shown.get(shown.size() - 1)[0]; int count = shown.size();
        q.clear();
        check(!q.asking(), "issue 1787: cleared: nothing being asked");
        q.ask(new String[]{"RECORD_AUDIO"}, () -> done.add("new page"));
        check(shown.size() == count + 1 && asked.get(asked.size() - 1).equals("RECORD_AUDIO"), "issue 1787: the new page's request is shown at once");
        q.answered(lost);
        check(!done.contains("never answered") && !done.contains("behind it"), "issue 1787: the old page's callbacks never run, a late answer answers nothing");
        q.answered(shown.get(shown.size() - 1)[0]);
        check(done.get(done.size() - 1).equals("new page") && !q.asking(), "issue 1787: the new page is answered");
        System.out.println("ok");
    }
}
