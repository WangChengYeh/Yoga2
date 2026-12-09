import AVFoundation
import Speech
import WebKit

/// Supplies `webkitSpeechRecognition` to the page from iOS speech recognition.
/// One page recognizer = one native session: start → partial results → after a
/// short pause the sentence is final → end. The page starts a new one itself.
final class SpeechBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Speech"
    weak var webView: WKWebView?

    private let engine = AVAudioEngine()
    /// The input node is touched only after a tap was installed: reading it with no microphone
    /// (the simulator, or permission not given) stalls the audio server and aborts the app.
    private var tapped = false
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var sessionID = 0
    private var silence: Timer?
    private var heardSpeech = false
    private var lastText = ""
    private var finished = false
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
        sessionID = id; heardSpeech = false; lastText = ""; finished = false
        authorize { [weak self] error in
            guard let self, self.sessionID == id else { return }
            if let error { return self.fail(error) }
            do { try self.begin(lang: lang) } catch { self.fail("audio-capture") }
        }
    }

    private func authorize(_ done: @escaping (String?) -> Void) {
        // A self-test never makes iOS ask: it listens only if already allowed.
        if selfTestName != nil {
            let mic: Bool
            if #available(iOS 17.0, *) { mic = AVAudioApplication.shared.recordPermission == .granted } else { mic = AVAudioSession.sharedInstance().recordPermission == .granted }
            return done(SFSpeechRecognizer.authorizationStatus() == .authorized && mic ? nil : "not-allowed")
        }
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else { return DispatchQueue.main.async { done("not-allowed") } }
            let answer: (Bool) -> Void = { granted in DispatchQueue.main.async { done(granted ? nil : "not-allowed") } }
            if #available(iOS 17.0, *) { AVAudioApplication.requestRecordPermission(completionHandler: answer) }
            else { AVAudioSession.sharedInstance().requestRecordPermission(answer) }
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
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { [weak request] buffer, _ in
            request?.append(buffer)
        }
        engine.prepare()
        try engine.start()
        emit("start"); emit("audiostart")
        let id = sessionID
        task = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self, self.sessionID == id, !self.finished else { return }
                if let result {
                    let text = result.bestTranscription.formattedString
                    if !text.isEmpty && !self.heardSpeech { self.heardSpeech = true; self.emit("speechstart") }
                    if text != self.lastText { self.lastText = text; self.result(text, final: result.isFinal) }
                    if result.isFinal { return self.finish(final: false) }
                    self.silence?.invalidate()
                    self.silence = Timer.scheduledTimer(withTimeInterval: self.pause, repeats: false) { [weak self] _ in self?.finish(final: true) }
                } else if error != nil {
                    self.finish(final: self.heardSpeech, error: self.heardSpeech ? nil : "no-speech")
                }
            }
        }
    }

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
        // The coach's voice keeps playing through the speaker.
        try? AVAudioSession.sharedInstance().setActive(true)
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

    /// Page side: a `webkitSpeechRecognition` that forwards to the app.
    static let pageScript = """
    (() => {
      const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(handlerName);
      if (!native) return;
      let next = 1; const live = new Map();
      class AppSpeechRecognition {
        constructor() { this.lang = 'zh-TW'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
          for (const name of ['onstart','onend','onerror','onresult','onaudiostart','onaudioend','onsoundstart','onsoundend','onspeechstart','onspeechend','onnomatch']) this[name] = null;
          this._id = 0; this._results = []; }
        start() { if (this._id) throw new DOMException('already started', 'InvalidStateError');
          this._id = next++; this._results = []; live.set(this._id, this); native.postMessage({ cmd: 'start', id: this._id, lang: this.lang }); }
        stop() { if (this._id) native.postMessage({ cmd: 'stop', id: this._id }); }
        abort() { if (this._id) native.postMessage({ cmd: 'abort', id: this._id }); }
        _receive(message) {
          const call = (name, event) => { try { this['on' + name] && this['on' + name](event); } catch (error) { setTimeout(() => { throw error; }); } };
          if (message.type === 'result') {
            const alternative = { transcript: message.transcript, confidence: message.confidence };
            const result = Object.assign([alternative], { isFinal: message.isFinal, item: i => [alternative][i] });
            const index = this._results.length && !this._results[this._results.length - 1].isFinal ? this._results.length - 1 : this._results.length;
            this._results[index] = result;
            if (message.isFinal || this.interimResults) call('result', { resultIndex: index, results: Object.assign(this._results.slice(), { item: i => this._results[i] }) });
            return;
          }
          if (message.type === 'error') return call('error', { error: message.error, message: message.error });
          if (message.type === 'end') { live.delete(this._id); this._id = 0; }
          call(message.type, { type: message.type });
        }
      }
      window.__yoga2Speech = { receive(message) { const recognition = live.get(message.id); if (recognition) recognition._receive(message); } };
      window.SpeechRecognition = AppSpeechRecognition;
      window.webkitSpeechRecognition = AppSpeechRecognition;
    })();
    """
}
