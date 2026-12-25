import UIKit
import AVFoundation
import Speech
import WebKit
import Network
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
    /// What happened to the app meanwhile: put in the background, back, a call, locked, standing still (SelfTestEvents, below).
    private lazy var events = SelfTestEvents { [weak self] in self?.log($0) }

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
    private let logLock = NSLock()   // also written when the main thread stands still (SelfTestEvents)
    private func log(_ line: String) {
        logLock.lock(); defer { logLock.unlock() }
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
            Task { @MainActor in let end = self.events.front + seconds   // only the time in front counts: put away, the app stands still
                while !once.taken, self.events.front < end { try? await Task.sleep(nanoseconds: UInt64(max(0.05, min(1, end - self.events.front)) * 1e9)) }
                if once.take() { self.log("  a step took over \(Int(seconds)) s"); done.resume(returning: nil) } }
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
                                     "seconds": Int(Date().timeIntervalSince(started)), "failed": failed, "checks": checks, "done": done,
                                     "events": events.list, "awaySeconds": Int(events.away)]
        let to = done ? output : output.deletingPathExtension().appendingPathExtension("partial.json")
        if let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]) { try? data.write(to: to); send(to) }
        if done { send(logFile) }
        return failed
    }

    /// A step that failed while the app was put in the background is done again once it is back (the person, 2026-12-25: a phone
    /// is picked up and used, 「这些都算正常的啊」); one that failed in front has failed.
    @MainActor private func undisturbed(_ step: () async -> (ok: Bool, detail: Any)) async -> (ok: Bool, detail: Any) {
        while true {
            let before = events.timesAway, result = await step()
            if result.ok || events.timesAway == before { return result }
            while events.inBackground { try? await Task.sleep(nanoseconds: 1_000_000_000) }
            log("  again: the app was in the background during this step")
        }
    }

    @MainActor private func run() async {
        events.begin(); defer { events.end() }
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
        if CommandLine.arguments.contains("--camera-people") { await cameraPeople(); await finish(); return }
        #if targetEnvironment(simulator)
        if CommandLine.arguments.contains("--cloud-host") { await cloud(); await finish(); return }
        #endif
        if CommandLine.arguments.contains("--remote") { await remote(); await finish(); return }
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

        await remote()

        // 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
        let level = await undisturbed { let r = await js("return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null") as? [String: Any]; return (r?["ok"] as? Bool ?? false, r ?? "no levels") }
        record("level 1: show, lesson, back to the map", level.ok, level.detail)
        // The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
        let custom = await js("return window.__yoga2Custom ? window.__yoga2Custom() : null") as? [String: Any]
        record("no player-made outfits, pets or buildings in the app (#1650)", custom?["ok"] as? Bool ?? false, custom ?? "no report")

        // 穩定度 (the person, 2026-12-20: 「要測我的這台穩定度」): --rounds N walks every level N times, as the menu's Tour does,
        // writing each level it reaches, the minutes and the phone's free memory; the report is written after every round, so a
        // crash leaves what came before it (ios/device-test.sh).
        let rounds = CommandLine.arguments.firstIndex(of: "--rounds").flatMap { $0 + 1 < CommandLine.arguments.count ? Int(CommandLine.arguments[$0 + 1]) : nil } ?? 0
        for round in stride(from: 1, through: rounds, by: 1) {
            let walk = await undisturbed {
            let begun = events.front, freeBefore = os_proc_available_memory() / 1_048_576, since = await js("return new Date().toISOString()") as? String ?? ""
            _ = await js("window.__yoga2Round = null; window.__yoga2Levels.tour().then(r => { window.__yoga2Round = r; }, e => { window.__yoga2Round = { error: String(e) }; }); return true")
            var last = "", lowest = freeBefore, result: [String: Any]? = nil, timesAway = events.timesAway
            while result == nil && events.front - begun < 4 * 3600 {
                try? await Task.sleep(nanoseconds: 10_000_000_000)
                let free = os_proc_available_memory() / 1_048_576; lowest = min(lowest, free)
                if let at = await js("const s = window.__yoga2Levels.state; return `${s.phase} ${s.level ?? ''}`") as? String, at != last {
                    last = at; log("  round \(round) · \(Int((events.front - begun) / 60)) min · \(at) · free \(free) MB")
                }
                // A lesson pauses when the app is put away, and waits for 「繼續課程」 (the app's own rule): pressed here, as the person would.
                if events.timesAway != timesAway, !events.inBackground {
                    timesAway = events.timesAway
                    let pressed = await js("const b = document.getElementById('play'), paused = document.getElementById('play-label')?.textContent.trim() === '繼續課程'; if (paused && !b.disabled) b.click(); return paused") as? Bool ?? false
                    log("  back in front: \(pressed ? "the lesson had paused, 「繼續課程」 pressed" : "nothing was paused")")
                }
                result = await js("return window.__yoga2Round") as? [String: Any]
            }
            // Each new failure whole: message, stack, context (one bundle fixes it; the 0.19.127 run kept only "webgl CONTEXT_LOST", "js JS_ERROR").
            let walked = result?["walked"] as? Int ?? -1, of = result?["of"] as? Int ?? -1
            return (walked > 0 && walked == of && result?["stopped"] is NSNull,
                   ["walked": walked, "of": of, "stopped": result?["stopped"] ?? "no answer in 4 h", "minutes": Int((events.front - begun) / 60), "freeMBBefore": freeBefore, "freeMBLowest": lowest,
                    "newFailures": await js("return (window.__yoga2Failures?.() || []).filter(f => f.at >= '\(since)').map(f => ({ what: `${f.module} ${f.code} ${f.stage || ''}`.trim(), at: f.at, repeats: f.repeats || 1, error: f.error ? { name: f.error.name, message: f.error.message, stack: String(f.error.stack || '').slice(0, 800) } : null, context: f.context })).slice(0, 20)") ?? NSNull()] as [String: Any])
            }
            record("round \(round): every level", walk.ok, walk.detail)
            await snapshot("self-test-round-\(round)"); writeReport()
        }

        await finish()
    }

    /// 「讓 AI 操作」 (issue 2271, docs/REMOTE.md): off nothing answers; turned on in the menu as a person does, it answers over the Wi-Fi's address,
    /// only with the key; off again, nothing does. It is left as it was. `--remote` runs this alone; in the simulator `--hold <seconds>` then keeps it on
    /// for a client on the Mac (its address and key in Documents/test-remote.json).
    @MainActor private func remote() async {
        guard let net = RemoteServer.wifi() else { record("an AI works the app (#2271)", nil, "no Wi-Fi"); return }
        let toggle = "document.getElementById('remote-toggle')"
        guard await wait("return document.getElementById('remote-control')?.hidden === false ? true : null", seconds: 20) != nil else { record("an AI works the app (#2271)", false, "no switch in the menu"); return }
        let was = await js("return \(toggle).checked") as? Bool ?? false
        if was { _ = await js("\(toggle).click(); return true"); try? await Task.sleep(nanoseconds: 1_500_000_000) }
        var silent = true; for port in UInt16(47200)...47203 where await http(net.text, port, "GET /state HTTP/1.1\r\nHost: \(net.text):\(port)\r\n\r\n") != nil { silent = false }
        record("off, nothing answers on the Wi-Fi (#2271)", silent, silent ? "" : "something answered")
        _ = await js("\(toggle).click(); return true"); try? await Task.sleep(nanoseconds: 1_000_000_000)
        let asks = await js("return document.getElementById('ai-consent').open && document.getElementById('ai-consent').offsetHeight > 200 && !\(toggle).checked && document.getElementById('remote-details').hidden") as? Bool == true, early = await http(net.text, 47200, "GET /state HTTP/1.1\r\nHost: \(net.text):47200\r\n\r\n") == nil
        record("before the person agrees that everything goes to an outside AI, nothing is open (#2297)", asks && early); await snapshot("self-test-consent")
        _ = await js("document.getElementById('ai-consent-yes').click(); return true")
        guard let address = await wait("const at = document.getElementById('remote-address').textContent; return at.startsWith('http') ? at : null", seconds: 15) as? String, let url = URL(string: address), let port = url.port.map({ UInt16($0) }) else { record("an AI works the app (#2271)", false, await js("return document.getElementById('remote-status').textContent") ?? "no address"); return }
        let key = await js("const b = document.getElementById('remote-key-show'); b.click(); const k = document.getElementById('remote-key').textContent; b.click(); return k") as? String ?? ""
        let host = "\(net.text):\(port)", good = "Authorization: Bearer \(key)\r\n"
        func ask(_ first: String, _ more: String, _ body: String = "") async -> String { await http(net.text, port, "\(first) HTTP/1.1\r\nHost: \(host)\r\n\(more)Content-Length: \(body.utf8.count)\r\n\r\n\(body)") ?? "no answer" }
        let status = { (answer: String) in String(answer.dropFirst(9).prefix(3)) }
        let refused = [status(await ask("GET /state", "")), status(await ask("GET /state", "Authorization: Bearer \(key)x\r\n")), status(await ask("GET /state", good + "Origin: http://\(host)\r\n"))]
        record("no key, a wrong key, a web page: refused (#2271)", refused == ["401", "401", "403"] && key.count == 26, refused)
        let state = await ask("GET /state", good), guide = await ask("GET /agent.md", good), picture = await ask("GET /screenshot", good)
        let hello = await ask("POST /mcp", good, #"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"self-test","version":"1"}}}"#)
        _ = await ask("POST /tools/speed", good, #"{"rate":0.5}"#); let slow = await js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)") as? Double
        _ = await ask("POST /tools/speed", good, #"{"rate":1}"#)
        record("an AI works the app: REST, MCP, the picture (#2271)", status(state) == "200" && state.contains("Yoga 3D City") && guide.contains("start_lesson") && status(picture) == "200" && picture.contains("image/jpeg") && hello.contains("protocolVersion") && slow == 0.5,
               ["state": status(state), "guide": guide.count, "picture": picture.count, "mcp": status(hello), "speed": slow ?? 0])
        #if targetEnvironment(simulator)
        if let hold = CommandLine.arguments.firstIndex(of: "--hold").flatMap({ $0 + 1 < CommandLine.arguments.count ? Double(CommandLine.arguments[$0 + 1]) : nil }), CommandLine.arguments.contains("--remote") {
            let file = output.deletingLastPathComponent().appendingPathComponent("test-remote.json")
            try? JSONSerialization.data(withJSONObject: ["address": address, "key": key]).write(to: file); log("  on for \(Int(hold)) s")
            try? await Task.sleep(nanoseconds: UInt64(hold * 1e9)); try? FileManager.default.removeItem(at: file)
        }
        #endif
        _ = await js("\(toggle).click(); return true"); try? await Task.sleep(nanoseconds: 1_500_000_000)
        record("turned off, it answers no more (#2271)", await http(net.text, port, "GET /state HTTP/1.1\r\nHost: \(host)\r\n\(good)\r\n") == nil)
        if was { _ = await js("\(toggle).click(); document.getElementById('ai-consent-yes').click(); return true") }
    }
    #if targetEnvironment(simulator)
    /// 「用我的 Mac 當 AI」 (issue 2338), where that host has an LLM (a stand-in: docs/REMOTE.md 測試): off at first, its own consent, a sentence the rules do not know
    /// answered and done, one the rules know never sent, and with the host's switch off the phone's own answer with the reason.
    @MainActor private func mac() async {
        guard await js("return document.getElementById('mac-ai-status').textContent + (window.__yoga2Remote ? '' : '')") is String, await wait("return document.getElementById('ai-mode-mac-row')?.hidden === false ? true : null", seconds: 5) != nil else { return }
        record("「用我的 Mac 當 AI」 is off at first (#2338)", await js("return document.getElementById('ai-mode-mac').checked") as? Bool == false)
        _ = await js("document.getElementById('ai-mode-mac').click(); await new Promise(r => setTimeout(r, 500)); document.getElementById('ai-consent-yes').click(); return true")
        let on = await wait("return document.getElementById('ai-mode-mac').checked ? document.getElementById('mac-ai-status').textContent : null", seconds: 5) as? String ?? ""
        record("agreed, it is on (#2338)", on.contains("Mac 上的 AI 回答"), on); guard on.contains("Mac 上的 AI 回答") else { return }
        func say(_ words: String, _ until: String) async -> String {
            _ = await js("document.getElementById('voice-reply').textContent = ''; document.getElementById('voice-input').value = '\(words)'; document.getElementById('voice-form').requestSubmit(); return true")
            return await wait("const t = document.getElementById('voice-reply').textContent; return \(until) ? t : null", seconds: 30) as? String ?? "no answer"
        }
        let began = Date(), slower = await say("我今天有點累，想要輕鬆一點", "t"), took = Date().timeIntervalSince(began)
        let speed = await js("return document.querySelector('[data-speed][aria-pressed=true]')?.dataset.speed ?? ''") as? String ?? ""
        record("a sentence goes to the Mac, she says the answer and the app does it (#2338)", slower.contains("測試的 Mac") && speed == "0.5", "\(slower) speed \(speed), \(String(format: "%.1f", took)) s")
        let fixed = await say("一倍速", "t"); record("the app's own words never leave the phone (#2338)", !fixed.contains("測試的 Mac"), fixed)
        let limit = await say("請說額度用完了", "t"); record("the use is up: why, and the phone's own answer (#2338)", limit.contains("額度用完了，先用手機的 AI"), limit)
        await snapshot("self-test-mac")
        // Back to MCP: my LLM is cut at once, and the line opens again only by its own switch and consent.
        _ = await js("document.getElementById('ai-mode-mcp').click(); return true"); try? await Task.sleep(nanoseconds: 1_500_000_000)
        record("over to MCP, my LLM is cut and nothing is open by itself (#2338)", await js("return document.getElementById('ai-mode-mcp').checked && !document.getElementById('cloud-toggle').checked") as? Bool == true)
        _ = await js("document.getElementById('cloud-toggle').click(); await new Promise(r => setTimeout(r, 500)); document.getElementById('ai-consent-yes').click(); return true")
        _ = await wait("return document.getElementById('cloud-code').disabled ? null : true", seconds: 15)
    }

    /// 「讓雲端的 AI 操作」 (issue 2297) against a host on this Mac (--cloud-host 127.0.0.1:<port> --cloud-pair <code> --hold <seconds>): the menu's own controls, as a
    /// person uses them: paired, on the line, a login code (Documents/test-cloud.txt, for the client that logs in meanwhile), hung up. scripts: docs/REMOTE.md.
    @MainActor private func cloud() async {
        func argument(_ name: String) -> String { CommandLine.arguments.firstIndex(of: name).flatMap { $0 + 1 < CommandLine.arguments.count ? CommandLine.arguments[$0 + 1] : nil } ?? "" }
        let text = "return document.getElementById('cloud-status').textContent"
        guard await wait("return document.getElementById('cloud-control')?.hidden === false ? true : null", seconds: 20) != nil else { record("the switch for the cloud is in the menu (#2297)", false); return }
        record("the switch for the cloud is off at first (#2297)", await js("return document.getElementById('cloud-toggle').checked") as? Bool == false)
        _ = await js("document.getElementById('cloud-toggle').click(); await new Promise(r => setTimeout(r, 500)); document.getElementById('ai-consent-yes').click(); return true")
        _ = await wait("return document.getElementById('cloud-pairing').hidden ? null : true", seconds: 5)
        func pair(_ code: String) async { _ = await js("document.getElementById('cloud-pair-code').value = '\(code)'; document.getElementById('cloud-pair').requestSubmit(); return true"); try? await Task.sleep(nanoseconds: 2_500_000_000) }
        await pair("WRONGCOD"); record("a wrong pairing code is refused (#2297)", await js("return document.getElementById('cloud-pairing').hidden") as? Bool == false, await js(text) ?? "")
        await pair(argument("--cloud-pair"))
        guard await wait("return document.getElementById('cloud-code').disabled ? null : true", seconds: 15) != nil else { record("paired and on the line (#2297)", false, await js(text) ?? ""); return }
        record("paired and on the line (#2297)", true, await js(text) ?? "")
        await mac()
        _ = await js("document.getElementById('cloud-code').click(); return true")
        let code = await wait("return document.getElementById('cloud-code-text').textContent || null", seconds: 10) as? String ?? "", file = output.deletingLastPathComponent().appendingPathComponent("test-cloud.txt")
        record("a login code for the owner (#2297)", code.count == 9); try? code.write(to: file, atomically: true, encoding: .utf8)
        try? await Task.sleep(nanoseconds: UInt64((Double(argument("--hold")) ?? 60) * 1e9)); try? FileManager.default.removeItem(at: file)
        _ = await js("document.getElementById('practice-settings').open = true; return true"); try? await Task.sleep(nanoseconds: 2_000_000_000)
        let said = await js(text) as? String ?? ""; record("the menu says who is logged in (#2297)", said.contains("Claude"), said); await snapshot("self-test-cloud")
        _ = await js("document.getElementById('cloud-toggle').click(); return true"); try? await Task.sleep(nanoseconds: 1_000_000_000)
        record("turned off (#2297)", (await js(text) as? String) == "關著。")
    }
    #endif
    /// One request to an address, plain; the answer as text (its bytes one by one), nil when nobody answers in 20 s.
    @MainActor private func http(_ to: String, _ port: UInt16, _ request: String) async -> String? {
        let connection = NWConnection(host: NWEndpoint.Host(to), port: NWEndpoint.Port(rawValue: port)!, using: .tcp), queue = DispatchQueue(label: "yoga2.self-test.http")
        return await withCheckedContinuation { (done: CheckedContinuation<String?, Never>) in
            var got = Data(), over = false
            let end = { if over { return }; over = true; connection.cancel(); done.resume(returning: got.isEmpty ? nil : String(data: got, encoding: .isoLatin1)) }
            func more() { connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, last, error in if let data { got.append(data) }; if last || error != nil { end() } else { more() } } }
            connection.stateUpdateHandler = { state in switch state { case .ready: connection.send(content: Data(request.utf8), completion: .contentProcessed { _ in }); more(); case .failed, .waiting: end(); default: break } }
            connection.start(queue: queue); queue.asyncAfter(deadline: .now() + 20, execute: end)
        }
    }

    /// --camera-people (issue 1797: one person close to the phone was told 「畫面中請只留一位練習者」): drawn people (Documents/test-camera,
    /// from tests/fixtures/camera) are the camera's picture, moving a little as a person does, and the app reads them as it reads
    /// anyone. A picture named one-… must never be called two; two-… must be, or the check would pass with nobody read at all.
    @MainActor private func cameraPeople() async {
        let folder = output.deletingLastPathComponent().appendingPathComponent("test-camera")
        let pictures = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []).filter { $0.pathExtension == "jpg" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
        guard !pictures.isEmpty else { record("people in front of the camera (#1797)", false, "no pictures in Documents/test-camera"); return }
        let ready = await js("""
        const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), test = window.__testCamera = { image: null, real: navigator.mediaDevices.getUserMedia };
        canvas.width = 720; canvas.height = 960;
        const draw = () => { const t = performance.now() / 1000, z = 1.04 + .03 * Math.sin(t * .9), w = 720 * z, h = 960 * z;
          pen.fillStyle = Math.floor(t * 4) % 2 ? '#c8c4b8' : '#c9c5b9'; pen.fillRect(0, 0, 720, 960);   // WebKit sends a frame only when something is drawn: with none, the camera waits for ever
          if (test.image) pen.drawImage(test.image, (720 - w) / 2 + 9 * Math.sin(t * 1.3), (960 - h) / 2 + 9 * Math.cos(t * 1.1), w, h); test.timer = setTimeout(draw, 66); };
        draw(); navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(15);
        const phase = () => window.__yoga2Camera().phase, toggle = document.getElementById('camera-toggle'), until = async (ok, s) => { for (let i = 0; i < s * 4 && !ok(); i++) await new Promise(r => setTimeout(r, 250)); return ok(); };
        test.wasOn = phase() === 'active';
        if (toggle.dataset.look === 'on' || test.wasOn) { toggle.click(); await until(() => phase() !== 'active', 10); }
        toggle.click(); return { active: await until(() => phase() === 'active', 60), phase: phase(), mode: window.__yoga2Camera().mode, video: window.__yoga2Camera().video };
        """) as? [String: Any]
        record("the drawn people are the camera's picture", ready?["active"] as? Bool == true, ready ?? "no answer")
        if ready?["active"] as? Bool == true { for picture in pictures {
            let name = picture.deletingPathExtension().lastPathComponent, data = (try? Data(contentsOf: picture))?.base64EncodedString() ?? ""
            let step = await undisturbed {
                let seen = await js("""
                const image = new Image(); image.src = 'data:image/jpeg;base64,\(data)'; await image.decode(); window.__testCamera.image = image;
                await new Promise(r => setTimeout(r, 3000));
                const people = () => window.__yoga2Camera().people, before = people(), words = {}; let joints = 0, body = 0;
                for (let i = 0; i < 48; i++) { await new Promise(r => setTimeout(r, 250)); const w = document.getElementById('camera-feedback').textContent; words[w] = (words[w] || 0) + 1; joints = Math.max(joints, ...(people().last?.joints || [])); }
                const after = people(), more = key => after[key] - before[key];
                return { readings: more('readings'), foundTwo: more('foundTwo'), countedTwo: more('countedTwo'), together: more('together'), last: after.last, joints, words, told: Object.keys(words).some(w => w.includes('請只留一位')) };
                """) as? [String: Any]
                let read = seen?["readings"] as? Int ?? 0, joints = seen?["joints"] as? Int ?? 0, told = seen?["told"] as? Bool ?? true, together = seen?["together"] as? Int ?? -1
                return (name.hasPrefix("two") ? read >= 5 && told && together > 0 : read >= 5 && joints > 0 && !told && together == 0, seen ?? "no answer")
            }
            record("people in front of the camera, \(name) (#1797)", step.ok, step.detail)
            if name == "one-dog-near-luna" || name == "two-standing" { await snapshot("self-test-camera-\(name)") }
        } }
        // The phone's own camera again, on or off as it was.
        _ = await js("const t = window.__testCamera, b = document.getElementById('camera-toggle'); clearTimeout(t.timer); navigator.mediaDevices.getUserMedia = t.real; b.click(); await new Promise(r => setTimeout(r, 1000)); if (t.wasOn) b.click(); return true")
    }

    /// The last checks and the report; the scripts wait for these words.
    @MainActor private func finish() async {
        // In front and yet not moving is the app's fault; in the background it is the phone being used (the person, 2026-12-25).
        record("the app never stood still while in front", events.stood.isEmpty, events.stood.isEmpty ? "in the background \(events.timesAway) times, \(Int(events.away)) s" : events.stood)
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
@MainActor private final class Once { private(set) var taken = false; func take() -> Bool { if taken { return false }; taken = true; return true } }

/// What happens to the app while it is tested, each with its time (the person, 2026-12-25: 「你本来就是要记录这些 event 啊」). Put in the
/// background iOS halts the whole app, and its log looked the same as one that hung (0.20.49 on the person's phone: 17 minutes
/// of nothing). So: EVENT lines for background, foreground, locked, a call or other sound; STUCK when the main thread gives no
/// answer for 30 s while the app may run, with where it stands and what the voice did last.
final class SelfTestEvents {
    private let log: (String) -> Void, started = Date()
    private var observers: [NSObjectProtocol] = [], awaySince: Date?, awayBefore = 0.0
    private(set) var list: [[String: Any]] = [], timesAway = 0
    private(set) var stood: [String] = []
    init(log: @escaping (String) -> Void) { self.log = log }

    var inBackground: Bool { awaySince != nil }
    /// Seconds in the background so far.
    var away: Double { awayBefore + (awaySince.map { Date().timeIntervalSince($0) } ?? 0) }
    /// Seconds in front so far: what every time limit of the self-test counts.
    var front: Double { Date().timeIntervalSince(started) - away }

    private static func clock(_ at: Date) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm:ss"; return f.string(from: at) }
    private func note(_ what: String) { let at = Date(); list.append(["at": Self.clock(at), "what": what]); log("EVENT \(Self.clock(at)) \(what)") }

    /// Called on the main thread; the observers run there too.
    func begin() {
        let center = NotificationCenter.default
        func on(_ name: Notification.Name, _ act: @escaping (Notification) -> Void) { observers.append(center.addObserver(forName: name, object: nil, queue: .main, using: act)) }
        on(UIApplication.didEnterBackgroundNotification) { [weak self] _ in self?.left() }
        on(UIApplication.willEnterForegroundNotification) { [weak self] _ in self?.back() }
        on(UIApplication.protectedDataWillBecomeUnavailableNotification) { [weak self] _ in self?.note("locked") }
        on(UIApplication.protectedDataDidBecomeAvailableNotification) { [weak self] _ in self?.note("unlocked") }
        on(AVAudioSession.interruptionNotification) { [weak self] n in
            let began = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue
            self?.note(began ? "sound taken by a call or another app" : "sound given back") }
        if UIApplication.shared.applicationState == .background { left() }
        watchMainThread()
    }
    func end() { observers.forEach(NotificationCenter.default.removeObserver); observers = []; timer?.cancel(); timer = nil }
    private func left() { guard awaySince == nil else { return }; awaySince = Date(); timesAway += 1; note("background") }
    private func back() { guard let since = awaySince else { return }; let s = Date().timeIntervalSince(since); awayBefore += s; awaySince = nil; note("foreground after \(Int(s)) s") }

    // The watch counts its own ticks, not the clock: halted in the background it does not tick either.
    private let queue = DispatchQueue(label: "self-test.watch"), main = pthread_mach_thread_np(pthread_self())
    private var timer: DispatchSourceTimer?, asked = false, missed = 0
    private func watchMainThread() {
        let t = DispatchSource.makeTimerSource(queue: queue); t.schedule(deadline: .now() + 5, repeating: 5)
        t.setEventHandler { [weak self] in
            guard let self else { return }
            if self.asked {
                self.missed += 1
                if self.missed == 6 {
                    let at = Self.clock(Date()), stack = self.mainStack(); self.log("STUCK \(at) the main thread gives no answer for 30 s; the voice's last note: \(SpeechBridge.lastNote)\n\(stack)")
                    DispatchQueue.main.async { self.stood.append("\(at)\n\(stack)"); self.note("moves again") }
                }
            } else { self.asked = true; DispatchQueue.main.async { self.queue.async { self.asked = false; self.missed = 0 } } }
        }
        timer = t; t.resume()
    }

    /// Where the main thread stands: its return addresses, read while it is held (nothing allocated meanwhile), named after.
    private func mainStack() -> String {
        #if arch(arm64)
        let deep = 48, found = UnsafeMutablePointer<UInt>.allocate(capacity: deep); defer { found.deallocate() }
        var n = 0, state = arm_thread_state64_t(), size = mach_msg_type_number_t(MemoryLayout<arm_thread_state64_t>.size / MemoryLayout<UInt32>.size)
        guard thread_suspend(main) == KERN_SUCCESS else { return "  (not readable)" }
        let ok = withUnsafeMutablePointer(to: &state) { $0.withMemoryRebound(to: natural_t.self, capacity: Int(size)) { thread_get_state(main, ARM_THREAD_STATE64, $0, &size) } }
        if ok == KERN_SUCCESS {
            found[0] = UInt(state.__pc); found[1] = UInt(state.__lr); n = 2
            var frame = UInt(state.__fp), pair: (UInt, UInt) = (0, 0)
            while n < deep, frame != 0, frame % 8 == 0 {
                var got: vm_size_t = 0
                let read = withUnsafeMutablePointer(to: &pair) { vm_read_overwrite(mach_task_self_, vm_address_t(frame), 16, vm_address_t(UInt(bitPattern: $0)), &got) }
                guard read == KERN_SUCCESS, got == 16, pair.1 != 0 else { break }
                found[n] = pair.1; n += 1
                guard pair.0 > frame else { break }; frame = pair.0
            }
        }
        thread_resume(main)
        return (0..<n).map { i in
            let address = found[i] & 0x0000_007f_ffff_ffff   // without the pointer's signature
            var info = Dl_info(); guard dladdr(UnsafeRawPointer(bitPattern: address), &info) != 0 else { return "  \(i) 0x\(String(address, radix: 16))" }
            let image = info.dli_fname.map { (String(cString: $0) as NSString).lastPathComponent } ?? "?", base = UInt(bitPattern: info.dli_fbase)
            return "  \(i) \(image) \(info.dli_sname.map { String(cString: $0) } ?? "?") image+0x\(String(address - base, radix: 16))"
        }.joined(separator: "\n")
        #else
        return "  (not read on this processor)"
        #endif
    }
}
