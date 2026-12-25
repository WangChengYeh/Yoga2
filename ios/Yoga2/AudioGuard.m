#import "AudioGuard.h"

static NSString *said(NSException *e) { return [NSString stringWithFormat:@"%@: %@", e.name, e.reason ?: @"no reason given"]; }

NSString *Yoga2Play(AVAudioPlayerNode *player) {
    @try { [player play]; return nil; } @catch (NSException *e) { return said(e); }
}
NSString *Yoga2Schedule(AVAudioPlayerNode *player, AVAudioPCMBuffer *buffer, void (^done)(void)) {
    @try { [player scheduleBuffer:buffer completionHandler:done]; return nil; } @catch (NSException *e) { return said(e); }
}
NSString *Yoga2Connect(AVAudioEngine *engine, AVAudioPlayerNode *player, AVAudioFormat *format) {
    @try { [engine disconnectNodeOutput:player]; [engine connect:player to:engine.mainMixerNode format:format]; return nil; } @catch (NSException *e) { return said(e); }
}
NSString *Yoga2Tap(AVAudioNode *input, AVAudioFormat *format, void (^heard)(AVAudioPCMBuffer *, AVAudioTime *)) {
    @try { [input installTapOnBus:0 bufferSize:1024 format:format block:heard]; return nil; } @catch (NSException *e) { return said(e); }
}
