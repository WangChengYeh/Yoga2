package io.github.wangchengyeh.yoga2;

/** Issue 1751: CallAudio's decisions run for real (tests/call-mode.test.js with javac): headphones (#1630, #1660), the
 *  speaker, entering and leaving call mode (#1634, #1635, #1744). */
public final class CallModeTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) {
        // Headphones: only what is surely worn.
        for (int t : new int[]{CallMode.WIRED_HEADSET, CallMode.WIRED_HEADPHONES, CallMode.USB_HEADSET, CallMode.BLE_HEADSET, CallMode.HEARING_AID})
            check(CallMode.worn(t), "issue 1660: worn " + t);
        for (int t : new int[]{CallMode.BLUETOOTH_A2DP, CallMode.BLUETOOTH_SCO, CallMode.BLE_SPEAKER, CallMode.SPEAKER, CallMode.EARPIECE})
            check(!CallMode.worn(t), "issue 1660: a speaker, a car or the phone itself is not worn: " + t);
        check(!CallMode.headphones(new int[]{CallMode.EARPIECE, CallMode.SPEAKER}), "issue 1630: the phone alone");
        check(!CallMode.headphones(new int[]{CallMode.SPEAKER, CallMode.BLUETOOTH_A2DP}), "issue 1660: a Bluetooth speaker keeps call mode");
        check(CallMode.headphones(new int[]{CallMode.SPEAKER, CallMode.WIRED_HEADPHONES}), "issue 1630: wired headphones");
        check(!CallMode.headphones(new int[0]), "issue 1630: no outputs listed");
        // The output: out loud, unless something is plugged in or paired.
        check(CallMode.toSpeaker(CallMode.NONE) && CallMode.toSpeaker(CallMode.EARPIECE), "earpiece or none: the speaker");
        check(!CallMode.toSpeaker(CallMode.BLUETOOTH_SCO) && !CallMode.toSpeaker(CallMode.SPEAKER), "a headset or the speaker: kept");
        // Entering: once, and not while a call has the audio.
        check(CallMode.enter(false, false), "listening starts: call mode");
        check(!CallMode.enter(true, false), "already in it");
        check(!CallMode.enter(false, true), "issue 1635: a call has the audio");
        // Leaving: after her sentence; the phone back to normal unless a call has it.
        check(CallMode.waitToLeave(true) && !CallMode.waitToLeave(false), "issue 1634: wait for her sentence");
        check(CallMode.asCall(true, 1f) && !CallMode.asCall(true, 0f) && !CallMode.asCall(false, 1f), "a sentence at volume 0 is no call audio: the call volume does not go to 0");
        check(CallMode.backToNormal(true, false), "done listening: normal");
        check(!CallMode.backToNormal(true, true), "issue 1635: a call's mode is not touched");
        check(!CallMode.backToNormal(false, false), "issue 1744: a call took it: our request kept for the call's end");
        System.out.println("ok");
    }
}
