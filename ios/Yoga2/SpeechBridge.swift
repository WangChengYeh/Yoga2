import AVFoundation
import Speech
import UIKit
import WebKit

/// Supplies `webkitSpeechRecognition` to the page from iOS speech recognition.
/// One page recognizer = one native session: start → partial results → after a
/// short pause the sentence is final → end. The page starts a new one itself.
///
/// Also the coach's voice (`speechSynthesis`, through tts-shim.js): it plays on the same
/// AVAudioEngine as the microphone, with iOS voice processing on, so the echo canceller hears
/// what the speaker plays and takes it out of the microphone. WebKit's own speechSynthesis
/// plays outside the engine, where iOS only turns it down; the microphone then heard the
/// coach's 「繼續」「開始」 as the person's commands.
final class SpeechBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Speech"
    static let ttsHandlerName = "yoga2Tts"
    weak var webView: WKWebView?

    private var engine = AVAudioEngine()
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
    private var startSaid = false
    /// Seconds without new words that end a sentence.
    private let pause: TimeInterval = 1.1
    /// A recognition session is open (the tap is on the microphone).
    private var listening = false

    // The coach's voice.
    private var player = AVAudioPlayerNode()
    private var synthesizer = AVSpeechSynthesizer()
    private var playerFormat: AVAudioFormat?
    private var playerAttached = false
    /// iOS voice processing (echo cancel) is on for the input node.
    private(set) var voiceProcessing = false
    private var queue: [(id: String, utterance: AVSpeechUtterance, volume: Float)] = []
    private var speakingID: String?
    private var speakGeneration = 0
    private var buffersPlaying = 0
    private var buffersScheduled = 0
    private var synthesisDone = false

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == SpeechBridge.ttsHandlerName { return speech(message.body as? [String: Any] ?? [:]) }
        guard let body = message.body as? [String: Any], let command = body["cmd"] as? String else { return }
        let id = body["id"] as? Int ?? 0
        switch command {
        case "start": start(id: id, lang: body["lang"] as? String ?? "zh-TW")
        case "stop": if id == sessionID { finish(final: true) }
        case "abort": if id == sessionID { finish(final: false, error: "aborted") }
        case "off": offAfterSentence()
        case "off-now": microphoneOff() // the button says off (ChengYeh, #2774): the phone shows it let go at once; the sentence she is in is said again
        case "look": SoundSession.shared.tell() // a page that has just loaded
        default: break
        }
    }

    private func start(id: Int, lang: String) {
        teardown(); offWaits = false
        sessionID = id; heardSpeech = false; lastText = ""; finished = false; startSaid = false
        // Another app's call has the microphone: not asked for. The page has been told (app-call) and asks again after it.
        if SoundSession.shared.call { note("not listening: another app has a call"); return fail("aborted") }
        // While the system asks the person, the page sees the round started (as on Android, #1658): its 12 s check must not end it.
        if undecided { begun() }
        authorize { [weak self] error in
            // A round the page ended while the system was asked (abort, stop) stays ended.
            guard let self, self.sessionID == id, !self.finished else { return }
            if let error { return self.fail(error) }
            do { try self.begin(lang: lang) } catch { self.fail("audio-capture") }
        }
    }

    /// The one place the microphone is tapped (#1504 「Crash」, iPhone 13, 2026-12-21: the app was gone right after the sound
    /// was interrupted and listening started again). Right after an interruption the input can report a format of
    /// 0 Hz or 0 channels; installTap with it raises an Objective-C exception Swift cannot catch, and iOS ends the app.
    /// So the format is checked first; if it is empty the audio session is taken back once and looked at again, and
    /// if it is still empty listening fails ("audio-capture", the page starts a new session later) instead of crashing.
    private func tapMicrophone() -> Bool {
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        var format = input.outputFormat(forBus: 0)
        if !Self.usable(format) {
            note("microphone format empty (\(format.sampleRate) Hz, \(format.channelCount) ch): audio session taken back")
            if engine.isRunning { engine.stop() }
            engine.reset()
            guard SoundSession.shared.take(.record) else { return false }
            format = input.outputFormat(forBus: 0)
            guard Self.usable(format) else { note("microphone format still empty: not listening"); return false }
        }
        let counter = tapCount
        if let why = Yoga2Tap(input, format, { [weak self] buffer, _ in counter.add(); self?.request?.append(buffer) }) { note("microphone not tapped: \(why)"); return false }
        return true
    }
    static func usable(_ format: AVAudioFormat) -> Bool { format.sampleRate > 0 && format.channelCount > 0 }

    /// The page hears "start" once in a round.
    private func begun() { if !startSaid { startSaid = true; emit("start") } }
    private var undecided: Bool {
        if selfTestName != nil { return false }
        let mic: Bool
        if #available(iOS 17.0, *) { mic = AVAudioApplication.shared.recordPermission == .undetermined } else { mic = AVAudioSession.sharedInstance().recordPermission == .undetermined }
        return mic || SFSpeechRecognizer.authorizationStatus() == .notDetermined
    }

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
        // A self-test never makes iOS ask: it listens only if already allowed.
        if selfTestName != nil {
            let mic: Bool
            if #available(iOS 17.0, *) { mic = AVAudioApplication.shared.recordPermission == .granted } else { mic = AVAudioSession.sharedInstance().recordPermission == .granted }
            return done(SFSpeechRecognizer.authorizationStatus() == .authorized && mic ? nil : "not-allowed")
        }
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else { return DispatchQueue.main.async { done("service-not-allowed") } } // speech recognition refused, not the microphone: the page names its own switch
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
        guard listenNow() else { return fail("aborted") }
        prepareEngine()
        tapCount.reset()
        guard tapMicrophone() else { return fail("audio-capture") }
        tapped = true; listening = true; interrupted = false
        idleStop?.invalidate(); idleStop = nil
        try startEngine()
        if speakingID != nil, !player.isPlaying { _ = playIfReady() } // her sentence goes on over the engine that was started again
        note("listening, vp \(voiceProcessing), coach talking \(speakingID != nil)")
        begun(); emit("audiostart")
        let id = sessionID
        // After the engine was stopped and started again the microphone sometimes gives no sound at all
        // (iPhone 13, voice processing on): nothing was heard until the app was reopened. Check, and start it again.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            guard let self, self.sessionID == id, !self.finished, self.tapCount.value == 0 else { return }
            self.note("no sound from the microphone: engine started again")
            self.engine.stop(); self.engine.reset()
            guard self.tapMicrophone() else { return self.finish(final: false, error: "audio-capture") }
            if let format = self.playerFormat { self.playerFormat = nil; self.connectPlayer(format) }
            self.engine.prepare(); try? self.engine.start()
        }
        // Nothing recognised for a while: end the session so the page starts a fresh one.
        silence = Timer.scheduledTimer(withTimeInterval: 12, repeats: false) { [weak self] _ in
            guard let self, self.sessionID == id, !self.finished, !self.heardSpeech else { return }
            self.note("nothing heard in 12 s (\(self.tapCount.value) sound buffers)")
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
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        listening = false
        stopWhenIdle() // the coach may still be talking through the engine
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
    }

    /// The microphone's category, if there is no call. She may be speaking over an engine that has none: it is stopped for the change and goes on after.
    private func listenNow() -> Bool {
        if SoundSession.shared.use == .record && SoundSession.shared.active { return true }
        if engine.isRunning { engine.stop() }
        return SoundSession.shared.take(.record)
    }

    /// A show's music has the microphone shut, the person's own wish still on: nobody is listened to from now on, and it is given back when
    /// the sentence she is in is over (as on Android). Given back in the middle, that sentence began anew: her answer in a show, a cue in a lesson.
    private func offAfterSentence() {
        if sessionID > 0 && !finished { finish(final: false, error: "aborted") }
        if speakingID != nil && SoundSession.shared.use == .record { offWaits = true } else { microphoneOff() }
    }
    private var offWaits = false
    private func offIfWaiting() { if offWaits { microphoneOff() } }

    /// Another app's call has the microphone (or she is quiet): it is given back at once, not after some quiet seconds. The engine that read it is thrown away with its echo cancelling; a sentence she was in is said again without it.
    func microphoneOff() {
        offWaits = false
        if sessionID > 0 && !finished { finish(final: false, error: "aborted") }
        guard SoundSession.shared.use == .record else { return }
        note("microphone given back")
        let cut = speakingID == nil ? nil : saying // only one she is in: the last one said stays in `saying`, and was said once more at each show's start
        speakGeneration += 1; synthesizer.stopSpeaking(at: .immediate); speakingID = nil; buffersPlaying = 0
        idleStop?.invalidate(); idleStop = nil
        renewEngine(); SoundSession.shared.letGo()
        if let cut { queue.insert((cut.id, Self.again(cut.utterance), cut.volume), at: 0); saying = nil }
        speakNext()
    }
    private func renewEngine() {
        player.stop(); engine.stop()
        engine = AVAudioEngine(); player = AVAudioPlayerNode()
        playerAttached = false; playerFormat = nil; voiceProcessing = false; tapped = false
    }
    /// An utterance is spoken once: its words and its voice again.
    private static func again(_ u: AVSpeechUtterance) -> AVSpeechUtterance {
        let new = AVSpeechUtterance(string: u.speechString)
        new.voice = u.voice; new.rate = u.rate; new.pitchMultiplier = u.pitchMultiplier
        return new
    }
    /// The sentence she is in.
    private var saying: (id: String, utterance: AVSpeechUtterance, volume: Float)?

    // MARK: The engine

    /// Echo cancel needs the microphone allowed and a real device: reading the input node
    /// without either stalls the audio server (see `tapped`).
    private var microphoneAllowed: Bool {
        #if targetEnvironment(simulator)
        return false
        #else
        if #available(iOS 17.0, *) { return AVAudioApplication.shared.recordPermission == .granted }
        return AVAudioSession.sharedInstance().recordPermission == .granted
        #endif
    }

    /// Attaches the coach's player and turns voice processing on once the microphone may be read.
    /// Voice processing changes the formats, so it is turned on with the engine stopped and the
    /// player connected again afterwards.
    private func prepareEngine() {
        if !playerAttached { engine.attach(player); playerAttached = true }
        // With no microphone in use there is nothing of hers to take out of it, and voice processing alone would open it (and end another app's call).
        guard !voiceProcessing, SoundSession.shared.use == .record, microphoneAllowed else { return }
        // Turning it on stops the engine and drops what the coach is saying: wait until the coach is quiet.
        if speakingID != nil { note("voice processing waits: the coach is talking"); return }
        let wasPlaying = engine.isRunning
        if wasPlaying { engine.stop() }
        do {
            try engine.inputNode.setVoiceProcessingEnabled(true)
            voiceProcessing = true
            note("voice processing on")
            // Only what plays through this engine is cancelled; keep any other sound at its level.
            if #available(iOS 17.0, *) {
                engine.inputNode.voiceProcessingOtherAudioDuckingConfiguration = AVAudioVoiceProcessingOtherAudioDuckingConfiguration(enableAdvancedDucking: false, duckingLevel: .min)
            }
        } catch { note("voice processing failed: \(error)") }
        if let format = playerFormat { playerFormat = nil; connectPlayer(format) }
        if wasPlaying { engine.prepare(); try? engine.start(); if speakingID != nil { _ = playIfReady() } }
    }

    /// Starts the engine. After the system took the sound away (a call, Siri, an alarm, another app, the app in
    /// the background) the engine does not start again by itself, and every sentence then failed
    /// (`synthesis-failed`) and the microphone too (`audio-capture`) until the app was opened anew (the person's
    /// iPhone, 2026-12-14, reports 532-535). The audio session is taken back and the engine started once more.
    private func startEngine() throws {
        _ = audioObservers
        if engine.isRunning { return }
        engine.prepare()
        do { try engine.start() } catch {
            note("engine start failed (\(error)): the audio session taken back, once more")
            SoundSession.shared.take(listening ? .record : .play)
            engine.stop(); engine.reset(); engine.prepare()
            try engine.start()
            note("engine started on the second try")
        }
    }

    /// When an interruption ends, everything is begun anew (comeBack). iOS does not always tell of the end (the app was away, in the
    /// background, when it was over): then coming to the front counts as the end, and so does a sentence the phone gives the sound for (speakNext).
    private lazy var audioObservers: Void = {
        let center = NotificationCenter.default
        let back: (Notification) -> Void = { [weak self] notification in
            if notification.name == AVAudioSession.interruptionNotification,
               (notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) != AVAudioSession.InterruptionType.ended.rawValue {
                DispatchQueue.main.async { self?.interrupted = true }
                return
            }
            DispatchQueue.main.async {
                guard let self, self.interrupted || !self.engine.isRunning else { return } // begun anew already, and running
                self.comeBack(notification.name.rawValue)
            }
        }
        center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil, using: back)
        center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: nil) { [weak self] notification in
            DispatchQueue.main.async { if let self, self.interrupted { self.comeBack(notification.name.rawValue) } }
        }
        // Headphones connected or taken off: iOS stops the engine and the microphone gives no more sound while the page still
        // shows it is listening. The round ends (words already heard are given) and the page starts the next one; a sentence
        // being said goes on. Half a second later, so the new device is ready; not during an interruption (back, above).
        center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil) { [weak self] notification in
            let whose = notification.object as? AVAudioEngine
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                guard let self, whose === self.engine, !self.interrupted, !self.engine.isRunning, self.listening || self.speakingID != nil else { return }
                self.note("the sound device changed: engine stopped")
                if self.listening { self.finish(final: true) }
                if self.speakingID != nil { self.engine.prepare(); try? self.engine.start(); _ = self.playIfReady() }
            }
        }
    }()
    /// The system has the sound (a call, Siri, an alarm).
    private var interrupted = false
    /// The sound is ours again. The engine from before is not trusted: it can say that it runs and play nothing, and a sentence it had is never over (her voice was
    /// gone, and every sentence after it waited). A new one; a round of listening ends (words already heard are given) and the page starts the next; the sentence
    /// she was in is said again.
    private func comeBack(_ why: String) {
        interrupted = false
        note("audio came back (\(why)), listening \(listening), coach talking \(speakingID != nil)")
        if listening { finish(final: true) }
        let cut = speakingID == nil ? nil : saying
        speakGeneration += 1; synthesizer.stopSpeaking(at: .immediate); speakingID = nil; buffersPlaying = 0
        renewEngine()
        if let cut { queue.insert((cut.id, Self.again(cut.utterance), cut.volume), at: 0); saying = nil }
        speakNext()
        if speakingID == nil { stopWhenIdle() }
    }
    /// The phone's sound service began anew (SoundSession.onReset): the voice is dead too, not only the engine.
    func soundReset() { synthesizer = AVSpeechSynthesizer(); comeBack("sound service reset") }
    /// Her first sound was given to the player: does it play? An engine that lost the phone's sound without a word says that it runs, and its player's clock stands
    /// still. Then once more on a new one; a second time the sentence has failed, and the page is told (it tries again by itself).
    private func soundCheck(_ id: String, _ generation: Int) {
        let before = player.lastRenderTime?.sampleTime
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            guard let self, generation == self.speakGeneration, self.speakingID == id, self.buffersPlaying > 0, !self.interrupted, self.player.lastRenderTime?.sampleTime == before else { return }
            self.note("no sound from the engine though it says \(self.engine.isRunning ? "running" : "stopped")")
            if self.silentID == id { self.renewEngine(); return self.speechFailed(id) }
            self.silentID = id; self.comeBack("no sound")
        }
    }
    private var silentID: String?

    private func connectPlayer(_ format: AVAudioFormat) {
        guard playerFormat != format else { return }
        if let why = Yoga2Connect(engine, player, format) { playerFormat = nil; note("player not connected: \(why)"); return }
        playerFormat = format
        note("player connected \(Int(format.sampleRate)) Hz")
    }

    /// Nothing to hear and nothing to say: stop the engine (and the microphone light).
    /// Not at once: the page listens again right after a sentence, and stopping and starting the
    /// engine each time is what left the microphone silent.
    private func stopWhenIdle() {
        idleStop?.invalidate()
        idleStop = Timer.scheduledTimer(withTimeInterval: 6, repeats: false) { [weak self] _ in
            guard let self else { return }
            if !self.listening && self.speakingID == nil && self.queue.isEmpty && self.engine.isRunning { self.renewEngine(); self.note("engine stopped (idle)") }
            if !self.listening && self.speakingID == nil && self.queue.isEmpty { SoundSession.shared.letGo() }
        }
    }
    private var idleStop: Timer?
    private let tapCount = Counter()
    /// Counts microphone buffers from the audio thread.
    final class Counter { private var n = 0; private let lock = NSLock()
        func add() { lock.lock(); n += 1; lock.unlock() }
        func reset() { lock.lock(); n = 0; lock.unlock() }
        var value: Int { lock.lock(); defer { lock.unlock() }; return n } }

    // MARK: The coach's voice (tts-shim.js)

    private func speech(_ body: [String: Any]) {
        switch body["cmd"] as? String {
        case "speak":
            let id = body["id"] as? String ?? ""
            let text = body["text"] as? String ?? ""
            let utterance = AVSpeechUtterance(string: text)
            let lang = (body["lang"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "zh-TW"
            let name = body["voice"] as? String ?? ""
            let voices = AVSpeechSynthesisVoice.speechVoices()
            utterance.voice = voices.first(where: { $0.name == name && $0.language == lang }) ?? voices.first(where: { $0.name == name }) ?? AVSpeechSynthesisVoice(language: lang)
            // The web's rate 1 is iOS's default rate.
            let rate = Float(body["rate"] as? Double ?? 1) * AVSpeechUtteranceDefaultSpeechRate
            utterance.rate = min(max(rate, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate)
            utterance.pitchMultiplier = min(max(Float(body["pitch"] as? Double ?? 1), 0.5), 2)
            queue.append((id, utterance, min(max(Float(body["volume"] as? Double ?? 1), 0), 1)))
            speakNext()
        case "cancel":
            speakGeneration += 1
            queue.removeAll(); speakingID = nil; buffersPlaying = 0
            synthesizer.stopSpeaking(at: .immediate)
            player.stop(); offIfWaiting()
            stopWhenIdle()
        default: break
        }
    }

    /// The one place the player starts (issue 1404, the person's iPhone, 0.19.53: the app closed as the microphone came on).
    /// AVAudioPlayerNode.play() raises an Objective-C exception, which Swift cannot catch and which closes the app, when
    /// its engine is not running or it is not in the engine: the microphone turning voice processing on stops the engine
    /// for a moment, and a sentence's sound arriving then crashed. Not ready: false, and nothing is played.
    private func playIfReady() -> Bool {
        guard player.engine != nil, engine.isRunning else { note("play skipped: engine \(engine.isRunning ? "running" : "stopped"), player \(player.engine == nil ? "not attached" : "attached")"); return false }
        // The engine can stop, or lose the player's wire, between that look and this call (issue 2251): then the sentence has
        // failed, not the app, and the wire is made anew for the next one.
        if let why = Yoga2Play(player) { playerFormat = nil; note("play failed: \(why)"); return false }
        return true
    }

    private func speakNext() {
        guard speakingID == nil, !queue.isEmpty else { return }
        let (id, utterance, volume) = queue.removeFirst()
        speakingID = id; saying = (id, utterance, volume); buffersPlaying = 0; synthesisDone = false
        // `use` alone does not say that the sound is ours: an interruption takes it away and leaves `use` as it was.
        let turn = speakGeneration
        if SoundSession.shared.use == .none || !SoundSession.shared.active { SoundSession.shared.take(SoundSession.shared.use == .record ? .record : .play) }
        guard turn == speakGeneration else { return } // a call was found on the way: the microphone was given back, and this sentence begun again there
        if interrupted && !listening && SoundSession.shared.active { interrupted = false; renewEngine() } // given to us again, with no word of the end
        let session = AVAudioSession.sharedInstance()
        note("speak \(id) \(utterance.speechString.count) chars, engine running \(engine.isRunning), listening \(listening), vp \(voiceProcessing), route \(session.currentRoute.outputs.map { $0.portType.rawValue }), volume \(session.outputVolume)")
        let generation = speakGeneration
        var started = false
        prepareEngine()
        player.volume = selfTestName != nil && LocalServer.muted ? 0 : volume // a self-test without sound (LocalServer.muteScript for the page's)
        synthesizer.write(utterance) { [weak self] buffer in
            guard let pcm = buffer as? AVAudioPCMBuffer else { return }
            let copy = SpeechBridge.floatCopy(pcm)
            DispatchQueue.main.async {
                guard let self, generation == self.speakGeneration, self.speakingID == id else { return }
                guard let copy, copy.frameLength > 0 else { self.synthesisDone = true; return self.finishSpeaking(id) }
                self.connectPlayer(copy.format)
                if !self.engine.isRunning { do { try self.startEngine(); self.note("engine started for speech") } catch { self.note("engine start failed: \(error)"); return self.speechFailed(id) } }
                self.buffersPlaying += 1; self.buffersScheduled += 1
                let unplayed = Yoga2Schedule(self.player, copy) { [weak self] in
                    DispatchQueue.main.async {
                        guard let self, generation == self.speakGeneration else { return }
                        self.buffersPlaying -= 1; self.finishSpeaking(id)
                        // iOS sends no empty last buffer (the Mac does): all played and nothing new
                        // for a moment means the synthesizer is done.
                        if self.buffersPlaying == 0 { self.lastBufferCheck(id, generation) }
                    }
                }
                if let unplayed { self.playerFormat = nil; self.note("not scheduled: \(unplayed)"); return self.speechFailed(id) }
                if !self.player.isPlaying, !self.playIfReady() { return self.speechFailed(id) }
                if !started { started = true; self.note("first sound \(id)"); self.sendSpeech(id, "start"); self.soundCheck(id, generation) }
            }
        }
    }

    private func lastBufferCheck(_ id: String, _ generation: Int) {
        let count = buffersScheduled
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let self, generation == self.speakGeneration, self.speakingID == id, self.buffersScheduled == count, self.buffersPlaying == 0 else { return }
            self.synthesisDone = true; self.finishSpeaking(id)
        }
    }

    private func finishSpeaking(_ id: String) {
        guard speakingID == id, synthesisDone, buffersPlaying == 0 else { return }
        speakingID = nil
        note("spoken \(id), \(buffersScheduled) buffers")
        sendSpeech(id, "end"); offIfWaiting()
        if queue.isEmpty { stopWhenIdle() } else { speakNext() }
    }

    private func speechFailed(_ id: String) {
        speakingID = nil; synthesizer.stopSpeaking(at: .immediate)
        speakGeneration += 1; player.stop() // what was still waiting to be played does not come with the next sentence, nor end it
        sendSpeech(id, "error", error: "synthesis-failed"); offIfWaiting()
        speakNext()
    }

    /// The synthesizer's buffers may be 16-bit; the player plays 32-bit float.
    private static func floatCopy(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        if buffer.frameLength == 0 { return nil }
        if buffer.format.commonFormat == .pcmFormatFloat32 && !buffer.format.isInterleaved { return buffer }
        guard let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: buffer.format.sampleRate, channels: buffer.format.channelCount, interleaved: false),
              let converter = AVAudioConverter(from: buffer.format, to: format),
              let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: buffer.frameLength) else { return nil }
        do { try converter.convert(to: out, from: buffer) } catch { return nil }
        return out
    }

    private func sendSpeech(_ id: String, _ type: String, error: String? = nil) {
        var payload: [String: Any] = ["type": type, "id": id]
        if let error { payload["error"] = error }
        guard let json = try? JSONSerialization.data(withJSONObject: payload), let text = String(data: json, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.__yoga2Tts && window.__yoga2Tts.receive(\(text))")
    }

    /// Page side of the coach's voice: `Yoga2TtsNative` for tts-shim.js (the same shim as Android).
    static var ttsPageScript: String {
        let voices = AVSpeechSynthesisVoice.speechVoices().map { ["name": $0.name, "lang": $0.language, "local": true] as [String: Any] }
        let list = (try? JSONSerialization.data(withJSONObject: voices)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let shim = packedWeb.flatMap { try? String(contentsOf: $0.appendingPathComponent("tts-shim.js"), encoding: .utf8) } ?? ""
        guard !shim.isEmpty else { return "" } // not packed (a build from Xcode): WebKit's own voice
        return """
        (() => {
          const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(ttsHandlerName);
          if (!h) return;
          const list = \(list);
          window.Yoga2TtsNative = {
            voices: () => JSON.stringify(list),
            speak: (id, text, lang, rate, pitch, volume, voice) => h.postMessage({ cmd: 'speak', id, text, lang, rate, pitch, volume, voice }),
            cancel: () => h.postMessage({ cmd: 'cancel' }),
          };
        })();
        """ + shim
    }

    /// A short trace in Documents/voice-log.txt (the last 200 lines), to see on a real iPhone what the audio did.
    private var notes: [String] = []
    static private(set) var lastNote = "none"   // for the self-test's STUCK line
    private func note(_ text: String) {
        Self.lastNote = text; let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"
        notes.append("\(f.string(from: Date())) \(text)"); if notes.count > 200 { notes.removeFirst(notes.count - 200) }
        let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("voice-log.txt")
        try? notes.joined(separator: "\n").write(to: file, atomically: true, encoding: .utf8)
    }

    private func result(_ text: String, final: Bool) {
        if final { note("heard \(text.count) characters (\(tapCount.value) sound buffers)") }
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
