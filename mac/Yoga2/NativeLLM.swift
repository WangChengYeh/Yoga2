import CryptoKit
import Foundation
import LiteRTLM
import OSLog
import os
import WebKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// The local AI in native code (LiteRT-LM, Metal GPU), for the page's window.__yoga2NativeLLM
/// (android/app/src/main/assets/llm-shim.js, the same file the Android app uses). Shared by the
/// Mac and iPhone apps; the Android twin is NativeLLM.kt.
/// The page decides the order to try (src/devices/ai/choice.js); this class carries it out: the model
/// folder, the download (only with the person's OK), loading with a crash guard, and answering.
/// Model folder: localModelFolder (iPhone: Files → Yoga2 → models). A .litertlm put there by hand is
/// used without downloading.
/// The system's own AI (Apple Intelligence, SystemLLM.swift) is the candidate {file: system, backend: system};
/// the page puts it before Gemma 4 when the probe says it is there.
final class NativeLLM: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2LLM"
    private let log = Logger(subsystem: "io.github.wangchengyeh.yoga2", category: "llm")
    weak var webView: WKWebView?
    /// A self-test never downloads (the Mac self-test links the model into the folder).
    static var neverDownload = false
    /// A self-test pass that must run Gemma 4 even where Apple Intelligence is on.
    static var skipSystem = false

    /// llm-shim.js after a `post` that goes to this handler (Android gives the page Yoga2LLMNative itself).
    static var pageScript: String {
        let shim = Bundle.main.url(forResource: "llm-shim", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
        return "window.Yoga2LLMNative={post:s=>window.webkit.messageHandlers.\(handlerName).postMessage(s)};\n" + shim
    }

    private let folder: URL
    private let defaults = UserDefaults.standard
    private let version = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") + "." + (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "")
    private var engine: Engine?
    private var running: [String: Any]?
    private var active: (id: Int, conversation: Conversation)?
    private var systemTask: (id: Int, task: Task<String, Error>)?
    private var cancelled = Set<Int>()
    private let lock = NSLock()
    /// One job at a time, like the Android worker thread.
    private var queue: Task<Void, Never>?
    /// Counts the page's loads and lettings-go. A load whose number is no longer the last one was left by its page (「回小鎮」 while
    /// 2.6 GB came down): it ends at its next step instead of holding the queue, and loads no model for a page that is gone.
    private var loads = 0
    private func nextLoad() -> Int { lock.withLock { loads += 1; return loads } }
    private func left(_ mine: Int) -> Bool { lock.withLock { loads != mine } }
    /// The app is in the background, and how often the person left it: a try they left in the middle says nothing about the model.
    private var background = false, leavings = 0

    /// A self-test starts like a fresh install: no remembered failures, winner or crash marker.
    static func forgetFailures() {
        for key in ["llm.failed", "llm.trying", "llm.remembered"] { UserDefaults.standard.removeObject(forKey: key) }
    }

    /// What iOS still lets this app use (nil on a Mac), and what is kept free beside a model for the 3D and the camera's pose.
    static func memoryLeft() -> Int? {
        #if os(iOS)
        // iOS answers 0 when no limit applies to the app (the simulator, a debugger attached): unknown, not "nothing left".
        // Read as nothing left, the simulator refused every model (full test of 0.19.125).
        let left = Int(os_proc_available_memory())
        return left > 0 ? left : nil
        #else
        return nil
        #endif
    }
    static let spare = 700_000_000

    init(folder: URL) {
        self.folder = folder
        super.init()
        #if os(iOS)
        // iOS short of memory (#1586): the model goes first, not the app. The page finds it gone at its next question
        // (NOT_LOADED) and loads it again when there is room.
        NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self, self.engine != nil else { return }
            log.notice("memory warning: the model is let go")
            self.enqueue { self.unload() }
        }
        #endif
        // An app the person closes or leaves while a model loads did not crash: the marker goes, so it is not held against the
        // model (twice, and there was no AI until the next version). iOS also refuses the GPU to an app in the background.
        #if os(iOS)
        let leaving = [UIApplication.didEnterBackgroundNotification, UIApplication.willTerminateNotification]
        #else
        let leaving = [NSApplication.willTerminateNotification]
        #endif
        for name in leaving {
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                guard let self else { return }
                self.lock.withLock { self.background = true; self.leavings += 1 }
                self.defaults.removeObject(forKey: "llm.trying"); self.defaults.synchronize()
            }
        }
        #if os(iOS)
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            self.lock.withLock { self.background = false }
        }
        #endif
        // A load that killed the app last time: the marker is still there, so never try that again.
        if let key = defaults.string(forKey: "llm.trying") { markFailed(key); defaults.removeObject(forKey: "llm.trying") }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let text = message.body as? String, let data = text.data(using: .utf8),
              let msg = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        let id = msg["id"] as? Int ?? 0
        log.notice("page → \(msg["cmd"] as? String ?? "?", privacy: .public) \(id)")
        SystemLLM.english = msg["english"] as? Bool == true
        switch msg["cmd"] as? String {
        case "probe": reply(id, probe())
        case "load": let mine = nextLoad(); ModelDownload.shared.leave(); enqueue { await self.load(id, msg, mine) }
        case "generate": enqueue { await self.generate(id, msg) }
        case "cancel": cancel(msg["target"] as? Int ?? -1)
        case "unload": _ = nextLoad(); ModelDownload.shared.leave(); enqueue { self.unload() } // issue 1189: only during yoga; a load under way ends first, at its next step
        case "forget": for key in ["llm.failed", "llm.remembered"] { defaults.removeObject(forKey: key) } // 「重試 AI 教練」: tried again from the best, as fresh (issue 1911)
        default: break
        }
    }

    private func enqueue(_ job: @escaping () async -> Void) {
        let previous = queue
        queue = Task { await previous?.value; await job() }
    }

    // ---- device facts for llm-choice.js ----
    private func probe() -> [String: Any] {
        // A model part-way down counts as here: its space is already taken (issue 213).
        let present = Array(Set(((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).map { $0.hasSuffix(".part") ? String($0.dropLast(5)) : $0 }.filter { $0.hasSuffix(".litertlm") })).sorted()
        let free = (try? folder.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage).flatMap { $0 } ?? 0
        var facts: [String: Any] = [
            "soc": "", "platform": "apple", "backends": ["gpu", "cpu"],
            "ramMB": Int(ProcessInfo.processInfo.physicalMemory / 1_048_576), "freeBytes": free,
            "present": present, "failed": Array(failedSet()), "remembered": NSNull(),
            "system": NativeLLM.skipSystem ? NSNull() : SystemLLM.status(),
        ]
        if let parts = defaults.string(forKey: "llm.remembered")?.components(separatedBy: "|"), parts.count == 3, parts[2] == version {
            facts["remembered"] = ["file": parts[0], "backend": parts[1]]
        }
        return facts
    }

    private func failedSet() -> Set<String> {
        Set((defaults.stringArray(forKey: "llm.failed") ?? []).filter { $0.hasSuffix("|\(version)") }.map { String($0[..<$0.lastIndex(of: "|")!]) })
    }

    private func markFailed(_ key: String) {
        // key is file|backend|version; failures are forgotten when the app is updated.
        defaults.set(Array(Set(defaults.stringArray(forKey: "llm.failed") ?? []).union([key])), forKey: "llm.failed")
    }

    // ---- load: try the candidates in the page's order ----
    private func load(_ id: Int, _ msg: [String: Any], _ mine: Int) async {
        engine = nil; running = nil
        let candidates = msg["candidates"] as? [[String: Any]] ?? []
        let contextWindow = min(max(msg["contextWindow"] as? Int ?? 2048, 1024), 4096)
        // The person pressed 「允許下載 AI 模型」 in the page (src/devices/ai/native.js): that is the OK, no second question here.
        allowDownload = (msg["allowDownload"] as? Bool) ?? ((msg["allowDownload"] as? NSNumber)?.boolValue ?? false)
        var errors: [String] = [], interrupted = false
        for c in candidates {
            if left(mine) { return fail(id, "LEFT", "the page let go of the AI") }
            guard let name = c["file"] as? String, let backendName = c["backend"] as? String else { continue }
            let label = c["label"] as? String ?? name
            if backendName == "system" {
                // Not remembered as failed when it is off: the person may turn Apple Intelligence on later.
                // Built in but still getting ready (the system downloads its own model): wait up to 2 minutes
                // before Gemma 4, which would mean asking the person for a 2.6 GB download.
                if !NativeLLM.skipSystem, SystemLLM.status()["status"] as? String == "notReady" {
                    for second in 0..<120 where !left(mine) && SystemLLM.status()["status"] as? String == "notReady" {
                        if second % 5 == 0 { progress(id, Double(second) / 120, "系統正在準備 \(label)…") }
                        try? await Task.sleep(nanoseconds: 1_000_000_000)
                    }
                }
                guard !NativeLLM.skipSystem, SystemLLM.isAvailable else { errors.append("system AI: \(SystemLLM.status()["reason"] ?? "")"); continue }
                progress(id, 1, "載入 \(label)…")
                SystemLLM.prewarm()
                running = c
                defaults.set("system|system|\(version)", forKey: "llm.remembered")
                log.notice("using the system AI")
                return reply(id, ["file": "system", "backend": "system", "contextWindow": contextWindow])
            }
            guard AppGuard.safeName(name) else { errors.append("not a model file's name"); continue } // issue 2083
            let file = folder.appendingPathComponent(name)
            // Room for it first (#1586: a 6 GB iPhone with the 3D, the camera's pose and a 2.6 GB model): a model that does not
            // fit in what iOS still gives this app, with room to spare, is not loaded; iOS would close the app instead. Checked
            // before the download (#1670: a phone it could never fit downloaded 2.6 GB first), from the file or the list's size.
            let size = (try? FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int) ?? ((c["bytes"] as? NSNumber)?.intValue ?? 0)
            if let room = NativeLLM.memoryLeft(), size > 0, size + NativeLLM.spare > room {
                errors.append("\(name): \(size / 1_000_000) MB does not fit in \(room / 1_000_000) MB left"); continue
            }
            if !FileManager.default.fileExists(atPath: file.path) {
                switch await download(id, c, to: file, mine) {
                case .done: break
                case .declined: return fail(id, "DOWNLOAD_DECLINED", "沒有下載 AI 模型；固定的語音指令仍可使用。")
                case .failed(let why): errors.append("\(name): download failed (\(why))"); continue
                }
            }
            if left(mine) { return fail(id, "LEFT", "the page let go of the AI") }
            progress(id, 1, "載入 \(label)（\(backendName.uppercased())）…")
            log.notice("loading \(name, privacy: .public) on \(backendName, privacy: .public)")
            let key = "\(name)|\(backendName)|\(version)"
            let (behind, leftBefore) = lock.withLock { (background, leavings) }
            if !behind { defaults.set(key, forKey: "llm.trying"); defaults.synchronize() } // on disk if the load kills the app
            do {
                let config = try EngineConfig(modelPath: file.path, backend: backendName == "gpu" ? .gpu : .cpu(), maxNumTokens: contextWindow, cacheDir: NSTemporaryDirectory())
                let e = Engine(engineConfig: config)
                try await e.initialize()
                engine = e; running = c
                log.notice("loaded \(name, privacy: .public) on \(backendName, privacy: .public)")
                defaults.removeObject(forKey: "llm.trying")
                // A pass that skips the system AI (self-test) must not make Gemma the app's choice.
                // Nor the CPU after the GPU was refused only because the person was away.
                if !NativeLLM.skipSystem, !interrupted { defaults.set("\(name)|\(backendName)|\(version)", forKey: "llm.remembered") }
                // bytes: the file's own size, so the page's graphics-card ledger knows it for any file (issue 1189).
                let bytes = (try? FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int) ?? 0
                return reply(id, ["file": name, "backend": backendName, "contextWindow": contextWindow, "bytes": bytes])
            } catch {
                defaults.removeObject(forKey: "llm.trying")
                if behind || lock.withLock({ leavings != leftBefore }) { interrupted = true } else { markFailed(key) }
                errors.append("\(name) on \(backendName): \(error)")
                log.error("load failed: \(name, privacy: .public) on \(backendName, privacy: .public): \(String(describing: error), privacy: .public)")
            }
        }
        fail(id, "LOAD_FAILED", String((errors.isEmpty ? "no candidates" : errors.joined(separator: "; ")).prefix(400)))
    }

    // ---- download (with the person's OK; resumable; size and sha256 checked) ----
    private enum Download { case done, declined, failed(String) }
    private var allowDownload = false

    private func download(_ id: Int, _ c: [String: Any], to file: URL, _ mine: Int) async -> Download {
        // Only what the app's own list has, from where the list says, with its size and checksum (issue 2083): not the page's word.
        guard let model = AppGuard.packed[file.lastPathComponent] else { return .failed("not in the app's list") }
        let url = model.url, urlText = url.absoluteString, bytes = model.bytes
        let label = c["label"] as? String ?? file.lastPathComponent
        let part = file.appendingPathExtension("part")
        // Asked once: after the person's OK the download carries on by itself, also after the app is closed and opened again.
        if NativeLLM.neverDownload, size(part) < bytes { return .declined }
        if defaults.string(forKey: "llm.downloadOK") != urlText {
            // The page asks the person before any download (#1661, src/devices/ai/native.js): without its OK nothing is fetched.
            if !allowDownload { return .declined }
            defaults.set(urlText, forKey: "llm.downloadOK")
        }
        do {
            if !FileManager.default.fileExists(atPath: part.path) { FileManager.default.createFile(atPath: part.path, contents: nil) }
            excludeFromBackup(part)
            var tries = 0, told = Date.distantPast
            while size(part) < bytes, tries < 5 {
                if left(mine) { return .failed("left") } // what is under way goes on by itself (ModelDownload)
                tries += 1
                if let error = await ModelDownload.shared.fetch(url, into: part, left: { [weak self] in self?.left(mine) ?? true }, progress: { [weak self] done in
                    // Once a second while bytes come: a slow line is not taken for a dead one (the page gives up after 3 minutes of silence).
                    guard Date().timeIntervalSince(told) >= 1 else { return }
                    told = Date()
                    self?.progress(id, Double(done) / Double(bytes), "下載 \(label)：\(done / 1_000_000) / \(bytes / 1_000_000) MB（離開 App 也會繼續下載）")
                }) {
                    if left(mine) { return .failed("left") }
                    log.error("download try \(tries): \(String(describing: error), privacy: .public)")
                    try? await Task.sleep(nanoseconds: 3_000_000_000)
                }
            }
            if left(mine) { return .failed("left") } // the check of the whole file waits for the next load
            guard size(part) == bytes else { throw NSError(domain: "size \(size(part)) != \(bytes)", code: 0) }
            progress(id, 1, "檢查下載的檔案…")
            if try sha256(part) != model.sha256 {
                try? FileManager.default.removeItem(at: part); throw NSError(domain: "checksum mismatch", code: 0)
            }
            try FileManager.default.moveItem(at: part, to: file)
            excludeFromBackup(file)
            return .done
        } catch { return .failed("\(error)") }
    }

    private func size(_ url: URL) -> Int64 { ((try? FileManager.default.attributesOfItem(atPath: url.path)[.size]) as? NSNumber)?.int64Value ?? 0 }

    private func excludeFromBackup(_ url: URL) {
        var url = url; var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
    }

    private func sha256(_ url: URL) throws -> String {
        let handle = try FileHandle(forReadingFrom: url); defer { try? handle.close() }
        var hash = SHA256()
        while let chunk = try handle.read(upToCount: 1 << 22), !chunk.isEmpty { hash.update(data: chunk) }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }

    // ---- generate ----
    // The Swift API has no raw-text session, so the page's messages go in as a conversation with the
    // model file's own chat template (the page's prefix/prompt are for the Android raw session).
    private func generate(_ id: Int, _ msg: [String: Any]) async {
        if running?["backend"] as? String == "system" { return await generateSystem(id, msg) }
        guard let engine else { return fail(id, "NOT_LOADED", "AI is not loaded") }
        if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
        let maxTokens = msg["maxTokens"] as? Int ?? 160
        let temperature = (msg["temperature"] as? NSNumber)?.floatValue ?? 0.3
        let messages = msg["messages"] as? [[String: Any]] ?? []
        var system: Message?, history: [Message] = [], last = ""
        for (i, m) in messages.enumerated() {
            let text = m["content"] as? String ?? "", role = m["role"] as? String
            if i == messages.count - 1 { last = text }
            else if role == "system" { system = Message(text, role: .system) }
            else { history.append(Message(text, role: role == "assistant" ? .model : .user)) }
        }
        do {
            let sampler = temperature <= 0 ? try SamplerConfig(topK: 1, topP: 1, temperature: 0) : try SamplerConfig(topK: 40, topP: 0.95, temperature: temperature)
            let conversation = try await engine.createConversation(with: ConversationConfig(systemMessage: system, initialMessages: history, samplerConfig: sampler))
            lock.withLock { active = (id, conversation) }
            defer { lock.withLock { active = nil } }
            let answer = try await conversation.sendMessage(Message(last), maxOutputTokens: maxTokens)
            if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
            reply(id, ["text": answer.toString.trimmingCharacters(in: .whitespacesAndNewlines)])
        } catch {
            if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
            fail(id, "GENERATE_FAILED", "\(error)")
        }
    }

    private func generateSystem(_ id: Int, _ msg: [String: Any]) async {
        if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
        let messages = msg["messages"] as? [[String: Any]] ?? []
        let maxTokens = msg["maxTokens"] as? Int ?? 160, temperature = (msg["temperature"] as? NSNumber)?.doubleValue ?? 0.3
        let task = Task { try await SystemLLM.respond(messages, maxTokens: maxTokens, temperature: temperature) }
        lock.withLock { systemTask = (id, task) }
        defer { lock.withLock { systemTask = nil } }
        do {
            let text = try await task.value
            if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
            reply(id, ["text": text])
        } catch {
            if lock.withLock({ cancelled.remove(id) != nil }) { return reply(id, ["text": ""]) }
            // Apple's guardrails and refusals land here too: the page treats it as no answer.
            fail(id, "GENERATE_FAILED", "\(error)")
        }
    }

    /// The page shut the AI off: let go of the model (Gemma, 2.6 GB on the graphics card) until the next load.
    private func unload() {
        let conversation: Conversation? = lock.withLock { let c = active?.conversation; active = nil; return c }
        try? conversation?.cancel()
        engine = nil; running = nil
    }

    private func cancel(_ target: Int) {
        lock.withLock { if systemTask?.id == target { systemTask?.task.cancel() } }
        let conversation: Conversation? = lock.withLock { cancelled.insert(target); return active?.id == target ? active?.conversation : nil }
        try? conversation?.cancel()
    }

    // ---- messages to the page ----
    private func reply(_ id: Int, _ data: [String: Any]) { send(["id": id, "type": "result", "data": data]) }
    private func fail(_ id: Int, _ code: String, _ message: String) { send(["id": id, "type": "error", "code": code, "message": message]) }
    private func progress(_ id: Int, _ fraction: Double, _ text: String) { send(["id": id, "type": "progress", "progress": fraction, "text": text]) }
    private func send(_ message: [String: Any]) {
        guard let json = try? JSONSerialization.data(withJSONObject: message), let text = String(data: json, encoding: .utf8),
              let quoted = try? JSONSerialization.data(withJSONObject: [text]), var arg = String(data: quoted, encoding: .utf8) else { return }
        arg = String(arg.dropFirst().dropLast()) // the JSON string literal of the message, as Android sends it
        let js = "window.__yoga2LLM&&window.__yoga2LLM.receive(\(arg))"
        DispatchQueue.main.async { self.webView?.evaluateJavaScript(js) }
    }
}

/// The model download. On iPhone it is a background download: it keeps going when the person
/// leaves the app or locks the phone, and a download the system finished while the app was closed
/// is added to the .part file the next time the app opens. Each piece is a Range request appended
/// to the .part file, so nothing already downloaded is fetched again.
final class ModelDownload: NSObject, URLSessionDownloadDelegate {
    static let shared = ModelDownload()
    static let identifier = "io.github.wangchengyeh.yoga2.model"
    /// iOS hands this over when it wakes the app for a finished background download.
    static var backgroundDone: (() -> Void)?
    private var session: URLSession!
    private let lock = NSLock()
    private var waiters: [String: CheckedContinuation<Error?, Never>] = [:]
    private var watchers: [String: (Int64) -> Void] = [:]
    private var starts: [Int: Int64] = [:]
    private var failures: [Int: Error] = [:]

    override init() {
        super.init()
        #if os(iOS)
        let config = URLSessionConfiguration.background(withIdentifier: ModelDownload.identifier)
        config.sessionSendsLaunchEvents = true
        config.isDiscretionary = false
        #else
        let config = URLSessionConfiguration.default
        #endif
        config.timeoutIntervalForRequest = 120
        config.timeoutIntervalForResource = 7 * 24 * 3600
        session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }

    private static func size(_ url: URL) -> Int64 { ((try? FileManager.default.attributesOfItem(atPath: url.path)[.size]) as? NSNumber)?.int64Value ?? 0 }
    private static func resumeFile(_ part: URL) -> URL { part.appendingPathExtension("resume") }

    /// Downloads the rest of url onto part. Returns nil when that piece arrived, or the error.
    func fetch(_ url: URL, into part: URL, left: @escaping () -> Bool, progress: @escaping (Int64) -> Void) async -> Error? {
        let key = part.path
        let running = await session.allTasks.first { $0.taskDescription == key && $0.state == .running }
        return await withCheckedContinuation { done in
            lock.lock(); waiters[key] = done; watchers[key] = progress; lock.unlock()
            if left() { return leave() } // let go of between the question and here
            if running != nil { return } // already going (started before the app was closed): wait for it
            let have = ModelDownload.size(part)
            let task: URLSessionDownloadTask
            if let data = try? Data(contentsOf: ModelDownload.resumeFile(part)) {
                try? FileManager.default.removeItem(at: ModelDownload.resumeFile(part))
                task = session.downloadTask(withResumeData: data)
            } else {
                var request = URLRequest(url: url)
                if have > 0 { request.setValue("bytes=\(have)-", forHTTPHeaderField: "Range") }
                task = session.downloadTask(with: request)
            }
            task.taskDescription = key
            lock.lock(); starts[task.taskIdentifier] = have; lock.unlock()
            task.resume()
        }
    }

    /// The page let go of the AI: whoever waits for a download stops waiting. The download itself goes on, and the next
    /// load finds it running (fetch) or finished.
    func leave() {
        lock.lock(); let waiting = Array(waiters.values); waiters = [:]; watchers = [:]; lock.unlock()
        for waiter in waiting { waiter.resume(returning: CancellationError()) }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData _: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite _: Int64) {
        guard let key = downloadTask.taskDescription else { return }
        lock.lock(); let watch = watchers[key]; let start = starts[downloadTask.taskIdentifier] ?? ModelDownload.size(URL(fileURLWithPath: key)); lock.unlock()
        watch?(start + totalBytesWritten)
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        // The file at location is gone when this returns: add it to the .part file now.
        guard let key = downloadTask.taskDescription else { return }
        let part = URL(fileURLWithPath: key)
        do {
            let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200 || status == 206 else { throw NSError(domain: "HTTP", code: status) }
            let out = try FileHandle(forWritingTo: part)
            defer { try? out.close() }
            if status == 206 { try out.seekToEnd() } else { try out.truncate(atOffset: 0) }
            let input = try FileHandle(forReadingFrom: location)
            defer { try? input.close() }
            while let chunk = try input.read(upToCount: 1 << 22), !chunk.isEmpty { try out.write(contentsOf: chunk) }
        } catch {
            lock.lock(); failures[downloadTask.taskIdentifier] = error; lock.unlock()
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let key = task.taskDescription else { return }
        if let data = (error as NSError?)?.userInfo[NSURLSessionDownloadTaskResumeData] as? Data {
            try? data.write(to: ModelDownload.resumeFile(URL(fileURLWithPath: key)))
        }
        lock.lock()
        let result = error ?? failures[task.taskIdentifier]
        failures[task.taskIdentifier] = nil; starts[task.taskIdentifier] = nil
        let waiter = waiters.removeValue(forKey: key); watchers[key] = nil
        lock.unlock()
        waiter?.resume(returning: result)
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        DispatchQueue.main.async { ModelDownload.backgroundDone?(); ModelDownload.backgroundDone = nil }
    }
}
