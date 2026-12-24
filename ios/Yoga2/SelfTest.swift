import UIKit
import AVFoundation
import Speech
import WebKit
import os

/// Checks the app end to end inside its own WebKit view and writes a JSON report:
/// the page and 3D scene load, the app flags and speech bridge are in place,
/// the native local AI loads and a spoken sentence changes the app (WebGPU only reported).
/// Camera, microphone and speech recognition are reported as iOS allows them
/// (a self-test never asks), and exercised when already allowed.
final class SelfTest {
    let webView: WKWebView
    let output: URL
    private var checks: [[String: Any]] = []
    private let started = Date()

    init(webView: WKWebView, output: URL) { self.webView = webView; self.output = output }

    /// --report-to <host>: each file is also sent to the host on the person's Mac (report-server, /api/self-test/<run>/<file>).
    /// A TestFlight build's files cannot be read from outside the app (the person, 2026-12-21: 「Flight test 要可以自動測試」);
    /// ios/device-test.sh --installed reads them there. The log goes at most every 20 s, and at the end.
    static let sendTo: URL? = !takesTestArguments ? nil : CommandLine.arguments.firstIndex(of: "--report-to").flatMap { $0 + 1 < CommandLine.arguments.count ? URL(string: CommandLine.arguments[$0 + 1]) : nil }  // #1577: not in the App Store install
    private var logSent = Date.distantPast
    private func send(_ file: URL) {
        guard let base = Self.sendTo, let data = try? Data(contentsOf: file) else { return }
        var request = URLRequest(url: base.appendingPathComponent("api/self-test/\(output.deletingPathExtension().lastPathComponent)/\(file.lastPathComponent)"))
        request.httpMethod = "POST"; request.httpBody = data; request.timeoutInterval = 60
        request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        request.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning")   // the host behind ngrok (host.js hostHeaders)
        URLSession.shared.dataTask(with: request).resume()
    }
    private var logFile: URL { output.deletingPathExtension().appendingPathExtension("log") }

    func start() { Task { @MainActor in await run() } }

    @MainActor private func record(_ name: String, _ ok: Bool?, _ detail: Any = "") {
        checks.append(["name": name, "status": ok == nil ? "skipped" : ok! ? "pass" : "fail", "detail": detail,
                       "seconds": Int(Date().timeIntervalSince(started))])
        log("\(ok == nil ? "SKIP" : ok! ? "PASS" : "FAIL") \(name): \(detail)")
    }

    /// Progress lines, also in self-test.log next to the report (ios/test.sh shows it live).
    private func log(_ line: String) {
        print(line); fflush(stdout)
        let file = logFile
        if let handle = try? FileHandle(forWritingTo: file) { handle.seekToEndOfFile(); handle.write((line + "\n").data(using: .utf8)!); try? handle.close() }
        else { try? (line + "\n").write(to: file, atomically: true, encoding: .utf8) }
        if Date().timeIntervalSince(logSent) >= 20 { logSent = Date(); send(file) }
    }

    /// What the app shows, as a PNG next to the report.
    @MainActor private func snapshot(_ name: String) async {
        // A screen gone dark draws nothing, and the snapshot would wait for ever (2026-12-20, the person's phone): 15 s at most.
        guard let image = await within(15, { try? await self.webView.takeSnapshot(configuration: nil) }) ?? nil, let png = image.pngData() else { log("  no picture \(name) in 15 s"); return }
        let file = output.deletingLastPathComponent().appendingPathComponent("\(name).png")
        try? png.write(to: file); send(file)
    }

    @MainActor private func js(_ code: String, seconds: Double = 300) async -> Any? {
        await within(seconds, { try? await self.webView.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page) }) ?? nil
    }

    /// What `work` gives, or nil when it takes over `seconds`: no step of the self-test waits for ever.
    @MainActor private func within<T>(_ seconds: Double, _ work: @escaping @MainActor () async -> T) async -> T? {
        let once = Once()
        return await withCheckedContinuation { (done: CheckedContinuation<T?, Never>) in
            Task { @MainActor in let value = await work(); if once.take() { done.resume(returning: value) } }
            Task { @MainActor in try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)); if once.take() { self.log("  a step took over \(Int(seconds)) s"); done.resume(returning: nil) } }
        }
    }

    /// Polls `code` (returns a value or null) once a second until it is non-null or time runs out.
    @MainActor private func wait(_ code: String, seconds: Int) async -> Any? {
        for second in 0..<seconds {
            if let value = await js(code), !(value is NSNull) { return value }
            // Long waits (the AI) show where they are, every 15 s.
            if seconds > 300, second % 15 == 0, let status = await js("return document.getElementById('local-ai-status').textContent") as? String {
                log("  … \(second) s: \(status)")
            }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
        }
        return nil
    }

    /// The report as it stands (done: the last one, which the scripts wait for; before it, self-test.partial.json).
    @MainActor @discardableResult private func writeReport(done: Bool = false) -> Int {
        let failed = checks.filter { $0["status"] as? String == "fail" }.count
        let report: [String: Any] = ["url": practiceURL.absoluteString, "iOS": ProcessInfo.processInfo.operatingSystemVersionString, "device": UIDevice.current.model,
                                     "seconds": Int(Date().timeIntervalSince(started)), "failed": failed, "checks": checks, "done": done]
        let to = done ? output : output.deletingPathExtension().appendingPathExtension("partial.json")
        if let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]) { try? data.write(to: to); send(to) }
        if done { send(logFile) }
        return failed
    }

    @MainActor private func run() async {
        // The screen stays on while it runs (the person's phone went dark and the run stood still): as it was after.
        let idle = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        defer { UIApplication.shared.isIdleTimerDisabled = idle }
        let loaded = await wait("return document.readyState === 'complete' && document.getElementById('play') ? location.href : null", seconds: 60)
        record("page loads", loaded != nil, loaded ?? "timeout")
        let flags = await js("return {control: window.__yoga2AIControl === true, app: window.__yoga2App || null}") as? [String: Any]
        record("AI control flags", flags?["control"] as? Bool == true && flags?["app"] as? String == "ios", flags ?? [:])
        let shim = await js("return window.webkitSpeechRecognition && window.webkitSpeechRecognition.name") as? String
        record("speech recognition comes from iOS", shim == "AppSpeechRecognition", shim ?? "missing")
        let bridge = await js("return {bridge: typeof window.__yoga2NativeLLM, post: typeof window.Yoga2LLMNative, receive: typeof window.__yoga2LLM}") as? [String: Any]
        record("AI runs natively in the app (LiteRT-LM)", bridge?["bridge"] as? String == "object", bridge ?? [:])
        let scene = await wait("return document.getElementById('loading').hidden ? document.getElementById('lesson-title').textContent : null", seconds: 90)
        let loadingDetail = scene == nil ? await js("return document.getElementById('loading-detail').textContent") : nil
        record("3D scene ready", scene != nil, scene ?? loadingDetail ?? "timeout")
        // Camera pose (MediaPipe): the person's skeleton on the camera picture comes from this.
        var pose = await wait("const d = window.__yoga2Camera && window.__yoga2Camera(); if (!d) return null; return d.phase === 'active' || d.phase === 'error' || d.phase === 'idle' ? JSON.stringify({phase: d.phase, mode: d.mode, error: d.pipeline && d.pipeline.lastError, summary: d.summary && d.summary.message}) : null", seconds: 60) as? String
        if pose == nil { pose = await js("const d = window.__yoga2Camera && window.__yoga2Camera(); return d ? JSON.stringify({phase: d.phase, mode: d.mode, pipeline: d.pipeline}) : 'no camera panel'") as? String }
        record("camera pose engine (MediaPipe)", pose?.contains("\"phase\":\"active\"") == true ? true : nil, pose ?? "timeout")
        // The skeleton must sit above the video: WebKit on iPhone once drew the playing video over it.
        let stack = await js("const v = document.getElementById('camera-video'), c = document.getElementById('camera-overlay'); if (!v || !c) return null; if (!document.getElementById('camera-debug').checked) return 'debug view off'; return JSON.stringify({video: getComputedStyle(v).zIndex, skeleton: getComputedStyle(c).zIndex})") as? String
        record("skeleton drawn above the camera picture", stack == "debug view off" ? nil : stack?.contains("\"skeleton\":\"1\"") == true, stack ?? "no camera overlay")
        try? await Task.sleep(nanoseconds: 3_000_000_000)
        await snapshot("self-test-scene")
        // Every file must come from the app itself; list what failed or came from elsewhere.
        let resources = await js("const e = performance.getEntriesByType('resource'); return {count: e.length, outside: e.filter(r => !r.name.startsWith(location.origin) && !window.__yoga2HostCall?.(r.name)).map(r => r.name).slice(0, 5), failed: e.filter(r => r.responseStatus >= 400).map(r => r.name + ' ' + r.responseStatus).slice(0, 5)}") as? [String: Any]
        let outside = resources?["outside"] as? [Any] ?? [], failedFiles = resources?["failed"] as? [Any] ?? []
        record("every file from inside the app", resources != nil && outside.isEmpty && failedFiles.isEmpty, resources ?? [:])
        let textures = await js("const c = [...document.querySelectorAll('canvas')]; return c.map(x => x.width + 'x' + x.height).join(',')") as? String
        record("3D canvas size", textures.map { !$0.isEmpty }, textures ?? "none")
        let gpu = await js("if (!navigator.gpu) return 'no navigator.gpu'; const a = await navigator.gpu.requestAdapter(); return a ? 'adapter, shader-f16 ' + a.features.has('shader-f16') : 'no adapter'") as? String
        // The AI runs natively (LiteRT-LM), so WebGPU is only reported (Apple's simulator has none).
        record("WebGPU (not needed by the AI)", gpu?.hasPrefix("adapter") == true ? true : nil, gpu ?? "error")
        // The voice list fills in a moment after the page loads: wait for it, as the Android test does.
        let speechSynthesis = await wait("if (typeof speechSynthesis === 'undefined') return 'none'; const zh = speechSynthesis.getVoices().filter(v => /zh/i.test(v.lang)).map(v => v.lang); return zh.length ? zh.slice(0, 3).join(',') : null", seconds: 15) as? String
        if LocalServer.muted { record("the test makes no sound", await js("return window.__yoga2TestMuted === true") as? Bool == true, "--mute") }
        record("speech output (Chinese voice)", speechSynthesis.map { $0 != "none" } ?? false, speechSynthesis ?? "no Chinese voice in 15 s")
        // The coach's voice plays through the app's audio engine (echo cancel on a device), not WebKit's.
        record("coach's voice through the app (echo cancel)", await js("return Boolean(window.__yoga2Tts)") as? Bool == true, await js("return speechSynthesis.constructor === Object ? 'app' : 'webkit'") ?? "error")
        // The app may be saying its own line (the welcome) and cut the test's: wait until it is quiet, and try again
        // when the sentence was cut ('interrupted' / 'canceled'), at most three times.
        var played: String? = nil
        for _ in 0..<3 {
            _ = await wait("return speechSynthesis.speaking ? null : 'quiet'", seconds: 15)
            played = await js("return await new Promise(r => { const u = new SpeechSynthesisUtterance('你好'); u.lang = 'zh-TW'; let s = false; u.onstart = () => s = true; u.onend = () => r(s ? 'ended' : 'ended without start'); u.onerror = e => r('error ' + e.error); speechSynthesis.speak(u); setTimeout(() => r('no end in 10 s, ' + (s ? 'started' : 'never started') + ', speaking ' + speechSynthesis.speaking), 10000); })") as? String
            if played != "error interrupted" && played != "error canceled" { break }
        }
        record("speech output plays a sentence", played == "ended", played ?? "error")

        // The system's own AI (Apple Intelligence): used first when it is there; only reported, since many devices have none.
        let system = SystemLLM.status()
        record("Apple Intelligence (system AI)", system["available"] as? Bool == true ? true : nil, system)
        // The local AI: load, then one sentence must change the app.
        let ready = await wait("const t = document.getElementById('local-ai-status').textContent; return t.startsWith('AI 對話已開啟') ? t : (/失敗|無法|錯誤/.test(t) ? 'ERROR ' + t : null)", seconds: 1200) as? String
        record("local AI loads", ready.map { !$0.hasPrefix("ERROR") }, ready ?? "timeout")
        if let ready, !ready.hasPrefix("ERROR") {
            for (text, speed) in [("太快了我跟不上", 0.5), ("速度恢復正常", 1.0)] {
                _ = await js("document.getElementById('voice-reply').textContent=''; document.getElementById('voice-input').value=\(String(reflecting: text)); document.getElementById('voice-form').requestSubmit(); return true")
                let reply = await wait("const r = document.getElementById('voice-reply').textContent; return r ? r : null", seconds: 60)
                try? await Task.sleep(nanoseconds: 800_000_000)
                let shown = await js("return {speed: Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed), transcript: document.getElementById('voice-transcript').textContent}") as? [String: Any]
                record("AI runs 「\(text)」", (shown?["speed"] as? Double) == speed, ["reply": reply ?? "none", "app": shown ?? [:]])
            }
        }

        // Camera: only when iOS already allows it.
        let camera = AVCaptureDevice.authorizationStatus(for: .video)
        if camera == .authorized {
            let video = await js("try { const s = await navigator.mediaDevices.getUserMedia({video: true}); const n = s.getVideoTracks().length; s.getTracks().forEach(t => t.stop()); return 'video tracks ' + n; } catch (e) { return 'ERROR ' + e.name; }") as? String
            record("camera in the page", video?.hasPrefix("video") == true, video ?? "error")
        } else { record("camera in the page", nil, "iOS camera permission: \(camera.rawValue) (0 not asked, 2 denied, 3 allowed)") }
        let microphone = AVCaptureDevice.authorizationStatus(for: .audio), speech = SFSpeechRecognizer.authorizationStatus()
        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-TW"))
        record("zh-TW speech recognizer", recognizer?.isAvailable == true, ["onDevice": recognizer?.supportsOnDeviceRecognition ?? false, "microphone": microphone.rawValue, "speechPermission": speech.rawValue])

        // 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
        let level = await js("return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null") as? [String: Any]
        record("level 1: show, lesson, back to the map", level?["ok"] as? Bool ?? false, level ?? "no levels")
        // The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
        let custom = await js("return window.__yoga2Custom ? window.__yoga2Custom() : null") as? [String: Any]
        record("no player-made outfits, pets or buildings in the app (#1650)", custom?["ok"] as? Bool ?? false, custom ?? "no report")

        // 穩定度 (the person, 2026-12-20: 「要測我的這台穩定度」): --rounds N walks every level N times, as the menu's Tour does,
        // writing each level it reaches, the minutes and the phone's free memory; the report is written after every round, so a
        // crash leaves what came before it (ios/device-test.sh).
        let rounds = CommandLine.arguments.firstIndex(of: "--rounds").flatMap { $0 + 1 < CommandLine.arguments.count ? Int(CommandLine.arguments[$0 + 1]) : nil } ?? 0
        for round in stride(from: 1, through: rounds, by: 1) {
            let begun = Date(), freeBefore = os_proc_available_memory() / 1_048_576, since = await js("return new Date().toISOString()") as? String ?? ""
            _ = await js("window.__yoga2Round = null; window.__yoga2Levels.tour().then(r => { window.__yoga2Round = r; }, e => { window.__yoga2Round = { error: String(e) }; }); return true")
            var last = "", lowest = freeBefore, result: [String: Any]? = nil
            while result == nil && Date().timeIntervalSince(begun) < 4 * 3600 {
                try? await Task.sleep(nanoseconds: 10_000_000_000)
                let free = os_proc_available_memory() / 1_048_576; lowest = min(lowest, free)
                if let at = await js("const s = window.__yoga2Levels.state; return `${s.phase} ${s.level ?? ''}`") as? String, at != last {
                    last = at; log("  round \(round) · \(Int(Date().timeIntervalSince(begun) / 60)) min · \(at) · free \(free) MB")
                }
                result = await js("return window.__yoga2Round") as? [String: Any]
            }
            // Each new failure whole: message, stack, context (one bundle fixes it; the 0.19.127 run kept only "webgl CONTEXT_LOST", "js JS_ERROR").
            let walked = result?["walked"] as? Int ?? -1, of = result?["of"] as? Int ?? -1
            record("round \(round): every level", walked > 0 && walked == of && result?["stopped"] is NSNull,
                   ["walked": walked, "of": of, "stopped": result?["stopped"] ?? "no answer in 4 h", "minutes": Int(Date().timeIntervalSince(begun) / 60), "freeMBBefore": freeBefore, "freeMBLowest": lowest,
                    "newFailures": await js("return (window.__yoga2Failures?.() || []).filter(f => f.at >= '\(since)').map(f => ({ what: `${f.module} ${f.code} ${f.stage || ''}`.trim(), at: f.at, repeats: f.repeats || 1, error: f.error ? { name: f.error.name, message: f.error.message, stack: String(f.error.stack || '').slice(0, 800) } : null, context: f.context })).slice(0, 20)") ?? NSNull()])
            await snapshot("self-test-round-\(round)"); writeReport()
        }

        // WebGL shares WebKit's GPU process with WebGPU: the coach must still be drawing at the end.
        let scene3D = await js("const c = [...document.querySelectorAll('canvas')].map(c => c.getContext('webgl2') || c.getContext('webgl')).find(Boolean); return c ? (c.isContextLost() ? 'lost' : 'drawing') : 'no canvas'") as? String
        record("3D coach still drawing at the end", scene3D == "drawing", scene3D ?? "error")

        await snapshot("self-test-end")
        let failed = writeReport(done: true)
        // The simulator run (ios/test.sh) ends the app; on a real iPhone it stays open, since quitting
        // there looks like a crash to whoever holds the phone (2026-12-14 「iphone crash」 ×2 after device runs).
        #if targetEnvironment(simulator)
        exit(failed == 0 ? 0 : 1)
        #endif
    }
}

/// The first of two to ask gets it (a step's answer, or its time running out).
@MainActor private final class Once { private var taken = false; func take() -> Bool { if taken { return false }; taken = true; return true } }
