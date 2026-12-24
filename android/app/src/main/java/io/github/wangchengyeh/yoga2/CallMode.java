package io.github.wangchengyeh.yoga2;

/**
 * #1751: CallAudio's decisions, in plain Java so they run in tests (tests/java/CallModeTest.java, tests/call-mode.test.js):
 * which outputs are headphones (#1630, #1660), which output call mode plays on, when to enter call mode, when to wait
 * before leaving it (#1634) and when the phone's mode is put back to normal (#1635, #1744). CallAudio asks Android and acts.
 * The device types are AudioDeviceInfo's (fixed by the Android API; the test compares them with the SDK when one is there).
 */
final class CallMode {
    static final int EARPIECE = 1, SPEAKER = 2, WIRED_HEADSET = 3, WIRED_HEADPHONES = 4, BLUETOOTH_SCO = 7, BLUETOOTH_A2DP = 8,
        USB_HEADSET = 22, HEARING_AID = 23, BLE_HEADSET = 26, BLE_SPEAKER = 27;
    /** No communication device chosen yet (getCommunicationDevice() returned null). */
    static final int NONE = 0;

    private CallMode() { }

    /** #1630 / #1660: headphones on: the coach's voice cannot reach the microphone, so no call mode is needed (and the volume
     *  keys stay on the music). Only what is surely worn: wired, USB, an LE Audio headset, a hearing aid. Classic Bluetooth
     *  (A2DP, SCO) is a headset, a speaker or a car alike, and telling them apart needs a Bluetooth permission the app does not
     *  ask for: a speaker or a car plays the coach into the room, so classic Bluetooth keeps call mode and echo cancel. */
    static boolean worn(int type) {
        switch (type) {
            case BLE_HEADSET: case HEARING_AID: case WIRED_HEADPHONES: case WIRED_HEADSET: case USB_HEADSET: return true;
            default: return false;
        }
    }
    /** Any of the phone's outputs worn. */
    static boolean headphones(int[] outputs) { for (int t : outputs) if (worn(t)) return true; return false; }

    /** Call mode plays on the earpiece by default: out loud instead, unless something is plugged in or paired (current). */
    static boolean toSpeaker(int current) { return current == NONE || current == EARPIECE; }

    /** Listening starts: enter call mode unless already in it, or a call has the phone's audio (#1635). */
    static boolean enter(boolean active, boolean callBusy) { return !active && !callBusy; }

    /** #1634: a sentence started as call audio is still being said: leaving now would move it to the earpiece. */
    static boolean waitToLeave(boolean coachSpeaking) { return coachSpeaking; }

    /** The coach plays as call audio while the app listens, but not a sentence at volume 0 (a silent test): a phone's call volume
     *  does not go to 0, the media volume does. */
    static boolean asCall(boolean listening, float volume) { return listening && volume > 0; }

    /** Leaving call mode (normal: the app is done listening, not a call taking it): the phone's mode back to normal, but not
     *  while a call has it (the phone app's mode then). */
    static boolean backToNormal(boolean normal, boolean callBusy) { return normal && !callBusy; }
}
