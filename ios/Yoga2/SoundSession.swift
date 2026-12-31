import AVFoundation
import UIKit
import WebKit

/// The phone's sound, one owner in the app (ChengYeh, 2026-12-26: Yoga mixes with other apps and never cuts a call). Nobody else sets a category
/// or activates the session. Two things the app may want, and nothing in between:
///   play    the coach's voice, together with whatever else sounds, no microphone
///   record  the microphone, and her voice with it: only while the app listens, and never while another app has a call
/// Nothing wanted: the session is let go. It used to hold the microphone's category from the app's start to its end, muted or not, and an app in
/// the middle of a call lost it as soon as Yoga was opened.
/// The page's own music is WebKit's, in a process of its own: it mixes because the page says so (src/devices/platform/sound-session.js).
final class SoundSession {
    static let shared = SoundSession()
    enum Use { case none, play, record }
    private(set) var use = Use.none
    /// Another app has a call, or sounds that are not to be mixed with. iOS does not say which of the two: a call goes first.
    private(set) var call = false
    var onCall: (Bool) -> Void = { _ in }
    weak var webView: WKWebView?
    private var watch: Timer?
    private var tokens: [NSObjectProtocol] = []
    private var taken = false // by the system: an interruption that has not ended
    /// Active, as far as we know. An interruption ends that whatever `use` still says: what is wanted has to be taken again before anything is heard.
    private(set) var active = false
    private var clear = 0 // looks in a row, in front, at which nobody else seems to have the sound
    /// The phone's sound service was started anew: every engine and voice made before is dead (SpeechBridge).
    var onReset: () -> Void = {}
    /// For a self-test only: `--call` begins with a call elsewhere.
    static var mayPretend = false

    /// The category for it, active. False: the microphone is the call's.
    @discardableResult func take(_ want: Use) -> Bool {
        look()
        if want == .record && call { return false }
        let session = AVAudioSession.sharedInstance()
        switch want {
        case .none: letGo(); return true
        case .play: try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        case .record: try? session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers])
        }
        do { try session.setActive(true); active = true } catch { active = false } // not now (a call is ringing): asked again with the next sentence
        use = want
        return true
    }
    /// Nothing is said and nobody is listened to (the engine has been stopped).
    func letGo() {
        guard use != .none else { return }
        use = .none; active = false
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
    }

    /// From the app's start: the category that mixes, not active; and is there a call?
    func begin(_ view: WKWebView) {
        webView = view
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
        let center = NotificationCenter.default
        for name in [UIApplication.didBecomeActiveNotification, AVAudioSession.silenceSecondaryAudioHintNotification] {
            tokens.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in self?.look() })
        }
        tokens.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in
            guard let self else { return }
            self.taken = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue; self.clear = 0
            if self.taken { self.active = false }
            self.look()
        })
        // Everything about the sound is as if never set (Apple): the category that mixes again, and the page and the engine are told that theirs is gone.
        tokens.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            self.taken = false; self.active = false; self.use = .none
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
            self.onReset(); self.webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('app-sound-reset'));", completionHandler: nil); self.look()
        })
        // The notification comes only to an app whose session is active; ours mostly is not.
        watch = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in if UIApplication.shared.applicationState == .active { self?.look(ticked: true) } }
        look()
    }
    private func look(ticked: Bool = false) {
        // An interruption whose end is never told (the app was away when it was over): in front, and nobody else has the sound at two looks in a row. It used to
        // wait for `use == .none` too: she was asked for a sentence every few seconds, so it never came, and the microphone stayed the call's for good.
        if UIApplication.shared.applicationState != .active || AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint { clear = 0 }
        else if use == .none { taken = false }
        else if ticked && taken { clear += 1; if clear >= 2 { taken = false; clear = 0 } }
        let now = taken || AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint || (Self.mayPretend && CommandLine.arguments.contains("--call"))
        guard now != call else { return }
        call = now; onCall(now); tell()
    }
    /// The variable first: the page's own code may come after the event.
    func tell() { webView?.evaluateJavaScript("window.__yoga2Call=\(call);window.dispatchEvent(new CustomEvent('app-call',{detail:{on:\(call)}}));", completionHandler: nil) }
}
