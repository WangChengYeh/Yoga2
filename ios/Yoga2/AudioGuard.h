#import <AVFoundation/AVFoundation.h>

NS_ASSUME_NONNULL_BEGIN
/// The calls of AVAudioEngine that end the app when the engine is not as they want it: they raise an Objective-C exception,
/// which Swift cannot catch. Looking first is not enough: the system stops the engine or takes a wire away between the look
/// and the call (issues 1404, 1504, 2251: the app closed 4 s after it was opened, as the microphone came on while she began to
/// speak). Each gives nil when it was done, else the exception's name and reason.
NSString *_Nullable Yoga2Play(AVAudioPlayerNode *player);
NSString *_Nullable Yoga2Schedule(AVAudioPlayerNode *player, AVAudioPCMBuffer *buffer, void (^done)(void));
NSString *_Nullable Yoga2Connect(AVAudioEngine *engine, AVAudioPlayerNode *player, AVAudioFormat *format);
NSString *_Nullable Yoga2Tap(AVAudioNode *input, AVAudioFormat *format, void (^heard)(AVAudioPCMBuffer *buffer, AVAudioTime *when));
NS_ASSUME_NONNULL_END
