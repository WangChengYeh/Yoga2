package io.github.wangchengyeh.yoga2;

/** Echo experiments (not for release): microphone source, call mode, the coach's voice as a call. */
final class Experiment {
    /** 0: VOICE_RECOGNITION, 1: VOICE_COMMUNICATION + AcousticEchoCanceler. */
    static volatile int source = 1;
}
