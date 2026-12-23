package io.github.wangchengyeh.yoga2;

import android.content.Context;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.webkit.WebView;

/** Issue 1635: the screen is made again (the page's process ended: recreate()) while she talks and listens. The old screen's
 *  CallAudio and TtsBridge have no say any more: her voice stays call audio, and no sentence is still being said. The app's own
 *  classes over a small Android (tests/call-release.test.js). */
public final class CallReleaseTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        Context context = new Context();
        CallAudio first = new CallAudio(context); first.enter(); Looper.run();
        check(first.active() && CallAudio.on, "listening: her voice is call audio");
        TtsBridge voice = new TtsBridge(context, new WebView()); voice.onInit(TextToSpeech.SUCCESS);
        TextToSpeech engine = TextToSpeech.made.get(0); engine.listener.onStart("1"); check(TtsBridge.speaking, "she talks");

        first.release(); voice.release();
        check(!CallAudio.on && !TtsBridge.speaking, "closed: the phone has its own sound, nothing is being said");
        CallAudio second = new CallAudio(context); second.enter(); Looper.run();   // the old one's own mode report comes only now
        check(second.active() && CallAudio.on, "the screen made again, listening: her voice is call audio");
        engine.listener.onStart("2"); check(!TtsBridge.speaking, "the closed engine's late word");
        first.enter(); first.leaveNow(); Looper.run(); check(second.active() && CallAudio.on, "nothing late on the old screen puts it out");
        second.leaveNow(); Looper.run(); second.enter(); Looper.run();
        check(second.active() && CallAudio.on, "and back from the background");
        check(context.audio.watchers() == 1, "one follows the phone's calls: " + context.audio.watchers());
        System.out.println("ok");
    }
}
