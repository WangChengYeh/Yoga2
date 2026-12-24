import AVFoundation
import Speech
import WebKit

/// Supplies `webkitSpeechRecognition` to the page from macOS speech recognition.
/// One page recognizer = one native session: start → partial results → after a
/// short pause the sentence is final → end. The page starts a new one itself.
final class SpeechBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Speech"
    weak var webView: WKWebView?

    /// A new one each round (begin): an engine keeps the format of the device it first met, and after headphones are put on
    /// or taken off the next round would tap the microphone with the old one.
    private var engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var sessionID = 0
    private var silence: Timer?
    private var heardSpeech = false
    private var lastText = ""
    private var finished = false
    private var startSaid = false
    /// Only touch the input node after a tap was installed: asking for it with no microphone
    /// session can hang in Core Audio (seen in a self-test without microphone permission).
    private var tapped = false
    /// Seconds without new words that end a sentence.
    private let pause: TimeInterval = 1.1

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let command = body["cmd"] as? String else { return }
        let id = body["id"] as? Int ?? 0
        switch command {
        case "start": start(id: id, lang: body["lang"] as? String ?? "zh-TW")
        case "stop": if id == sessionID { finish(final: true) }
        case "abort": if id == sessionID { finish(final: false, error: "aborted") }
        default: break
        }
    }

    private func start(id: Int, lang: String) {
        teardown()
        sessionID = id; heardSpeech = false; lastText = ""; finished = false; startSaid = false
        // While the system asks the person, the page sees the round started (as on Android, #1658): its 12 s check must not end it.
        if undecided { begun() }
        authorize { [weak self] error in
            // A round the page ended while the system was asked (abort, stop) stays ended.
            guard let self, self.sessionID == id, !self.finished else { return }
            if let error { return self.fail(error) }
            do { try self.begin(lang: lang) } catch { self.fail("audio-capture") }
        }
    }

    /// The page hears "start" once in a round.
    private func begun() { if !startSaid { startSaid = true; emit("start") } }
    private var undecided: Bool { selfTestOutput == nil && (SFSpeechRecognizer.authorizationStatus() == .notDetermined || AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined) }

    /// What the page is told when the recogniser stops with an error and nothing was heard. Listening is switched off for
    /// this Mac or iPhone, or the recogniser needs the network and there is none: said so (as Android does), not 「no-speech」,
    /// which made the page start again and again while nothing could be heard.
    static func pageCode(_ error: Error) -> String {
        let e = error as NSError
        if e.domain == NSURLErrorDomain { return "network" }
        // 201: Siri and Dictation are off. 1700: the request is not authorized.
        if (e.domain == "kLSRErrorDomain" && e.code == 201) || (e.domain == "kAFAssistantErrorDomain" && e.code == 1700) { return "service-not-allowed" }
        return "no-speech"
    }

    private func authorize(_ done: @escaping (String?) -> Void) {
        // A self-test never makes macOS ask.
        if selfTestOutput != nil && (SFSpeechRecognizer.authorizationStatus() != .authorized || AVCaptureDevice.authorizationStatus(for: .audio) != .authorized) {
            return DispatchQueue.main.async { done("not-allowed") }
        }
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else { return DispatchQueue.main.async { done("service-not-allowed") } } // speech recognition refused, not the microphone: the page names its own switch
            AVCaptureDevice.requestAccess(for: .audio) { granted in DispatchQueue.main.async { done(granted ? nil : "not-allowed") } }
        }
    }

    private func begin(lang: String) throws {
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: lang)) ?? SFSpeechRecognizer(), recognizer.isAvailable else {
            return fail("service-not-allowed")
        }
        self.recognizer = recognizer
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition { request.requiresOnDeviceRecognition = true }
        self.request = request
        _ = deviceObserver
        engine = AVAudioEngine()
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        // A Mac with no microphone (mini, Studio) reports an empty format; installTap with it raises an exception Swift
        // cannot catch, and macOS ends the app (the iPhone's #1504).
        let format = input.outputFormat(forBus: 0)
        guard Self.usable(format) else { return fail("audio-capture") }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak request] buffer, _ in
            request?.append(buffer)
        }
        tapped = true
        engine.prepare()
        try engine.start()
        begun(); emit("audiostart")
        let id = sessionID
        // Nothing recognised for a while: end the round so the page starts a fresh one (as on the iPhone).
        silence = Timer.scheduledTimer(withTimeInterval: 12, repeats: false) { [weak self] _ in
            guard let self, self.sessionID == id, !self.finished, !self.heardSpeech else { return }
            self.finish(final: false, error: "no-speech")
        }
        task = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self, self.sessionID == id, !self.finished else { return }
                if let result {
                    let text = result.bestTranscription.formattedString
                    if !text.isEmpty && !self.heardSpeech { self.heardSpeech = true; self.emit("speechstart") }
                    // Final by itself: the words are often the last partial's own, and still have to be sent as final (finish does), or the page heard none.
                    if result.isFinal { if !text.isEmpty { self.lastText = text }; return self.finish(final: true) }
                    if text != self.lastText { self.lastText = text; self.result(text, final: false) }
                    self.silence?.invalidate()
                    self.silence = Timer.scheduledTimer(withTimeInterval: self.pause, repeats: false) { [weak self] _ in self?.finish(final: true) }
                } else if let error {
                    self.finish(final: self.heardSpeech, error: self.heardSpeech ? nil : Self.pageCode(error))
                }
            }
        }
    }

    /// Headphones connected or taken off: macOS stops the engine and the recogniser gets no more sound, with no error, while
    /// the page still shows it is listening. The round ends (words already heard are given) and the page starts the next one.
    /// Half a second later, so the new device is ready; an engine still running lost nothing. Never the engine let go inside
    /// the notification itself: Apple says that can deadlock.
    private lazy var deviceObserver: NSObjectProtocol = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil) { [weak self] _ in
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            guard let self, self.tapped, !self.engine.isRunning else { return }
            self.finish(final: true)
        }
    }

    static func usable(_ format: AVAudioFormat) -> Bool { format.sampleRate > 0 && format.channelCount > 0 }

    /// Ends the session: sends the last words as a final result when asked, then `end`.
    private func finish(final: Bool, error: String? = nil) {
        guard !finished else { return }
        finished = true
        if final && !lastText.isEmpty { result(lastText, final: true) }
        teardown()
        if let error { emit("error", ["error": error]) } else if lastText.isEmpty { emit("error", ["error": "no-speech"]) }
        emit("audioend"); emit("end")
    }

    private func fail(_ code: String) {
        guard !finished else { return }
        finished = true
        teardown()
        emit("error", ["error": code]); emit("end")
    }

    private func teardown() {
        silence?.invalidate(); silence = nil
        if engine.isRunning { engine.stop() }
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
    }

    private func result(_ text: String, final: Bool) {
        emit("result", ["transcript": text, "isFinal": final, "confidence": 0.9])
    }

    private func emit(_ type: String, _ data: [String: Any] = [:]) {
        var payload = data
        payload["type"] = type; payload["id"] = sessionID
        guard let json = try? JSONSerialization.data(withJSONObject: payload),
              let text = String(data: json, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.__yoga2Speech && window.__yoga2Speech.receive(\(text))")
    }

    /// Page side: a `webkitSpeechRecognition` that forwards to the app. The shim is the one all the apps use
    /// (android/app/src/main/assets/speech-shim.js, issue 658); here it posts through WebKit's message handler.
    static var pageScript: String {
        let shim = Bundle.main.url(forResource: "speech-shim", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
        return """
        (() => {
          const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(handlerName);
          if (h && !window.Yoga2SpeechNative) window.Yoga2SpeechNative = { post: s => h.postMessage(JSON.parse(s)) };
        })();
        """ + shim
    }
}
