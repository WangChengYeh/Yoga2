import AppKit
import AVFoundation
import Speech
import WebKit

/// Checks the app end to end inside its own WebKit view and writes a JSON report:
/// the page and 3D scene load, the app flags and speech bridge are in place,
/// the native local AI loads and a spoken sentence changes the app (WebGPU only reported).
/// Camera, microphone and speech recognition are reported as macOS allows them
/// (a self-test never asks), and exercised when already allowed.
final class SelfTest {
    let webView: WKWebView
    let output: URL
    private var checks: [[String: Any]] = []
    private let started = Date()

    init(webView: WKWebView, output: URL) { self.webView = webView; self.output = output }

    func start() { Task { @MainActor in await run() } }

    /// The app's own memory (what macOS / iOS count against it), MB; LiteRT-LM's model lives in this process.
    static func footprintMB() -> Double {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
        let kr = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return kr == KERN_SUCCESS ? Double(info.phys_footprint) / 1e6 : -1
    }

    @MainActor func record(_ name: String, _ ok: Bool?, _ detail: Any = "") {
        checks.append(["name": name, "status": ok == nil ? "skipped" : ok! ? "pass" : "fail", "detail": detail,
                       "seconds": Int(Date().timeIntervalSince(started))])
        log("\(ok == nil ? "SKIP" : ok! ? "PASS" : "FAIL") \(name): \(detail)")
    }

    /// Progress lines, also in self-test.log next to the report (mac/test.sh shows it live).
    func log(_ line: String) {
        print(line); fflush(stdout)
        let file = output.deletingPathExtension().appendingPathExtension("log")
        if let handle = try? FileHandle(forWritingTo: file) { handle.seekToEndOfFile(); handle.write((line + "\n").data(using: .utf8)!); try? handle.close() }
        else { try? (line + "\n").write(to: file, atomically: true, encoding: .utf8) }
    }

    /// What the app shows, as a PNG next to the report.
    @MainActor func snapshot(_ name: String) async {
        // Without the title bar's height: the page begins under it, and as much was photographed below its end (a white strip).
        let part = WKSnapshotConfiguration(); part.rect = CGRect(x: 0, y: 0, width: webView.bounds.width, height: webView.bounds.height - webView.safeAreaInsets.top)
        guard let image = try? await webView.takeSnapshot(configuration: part),
              let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else { return }
        try? png.write(to: output.deletingLastPathComponent().appendingPathComponent("\(name).png"))
    }

    @MainActor func js(_ code: String) async -> Any? {
        return try? await webView.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page)
    }

    /// Polls `code` (returns a value or null) once a second until it is non-null or time runs out.
    @MainActor func wait(_ code: String, seconds: Int) async -> Any? {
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

    @MainActor private func run() async {
        let loaded = await wait("return document.readyState === 'complete' && document.getElementById('play') ? location.href : null", seconds: 60)
        record("page loads", loaded != nil, loaded ?? "timeout")
        let flags = await js("return {control: window.__yoga2AIControl === true, app: window.__yoga2App || null}") as? [String: Any]
        record("AI control flags", flags?["control"] as? Bool == true && flags?["app"] as? String == "mac", flags ?? [:])
        let shim = await js("return window.webkitSpeechRecognition && window.webkitSpeechRecognition.name") as? String
        record("speech recognition comes from macOS", shim == "AppSpeechRecognition", shim ?? "missing")
        let bridge = await js("return {bridge: typeof window.__yoga2NativeLLM, post: typeof window.Yoga2LLMNative, receive: typeof window.__yoga2LLM}") as? [String: Any]
        record("AI runs natively in the app (LiteRT-LM)", bridge?["bridge"] as? String == "object", bridge ?? [:])
        let scene = await wait("return document.getElementById('loading').hidden ? document.getElementById('lesson-title').textContent : null", seconds: 90)
        let loadingDetail = scene == nil ? await js("return document.getElementById('loading-detail').textContent") : nil
        record("3D scene ready", scene != nil, scene ?? loadingDetail ?? "timeout")
        #if REMOTE_CHECK
        if CommandLine.arguments.contains("--remote") { await remote(); await finish(aiModel: "not asked"); return }
        #endif
        // Camera pose (MediaPipe): the person's skeleton on the camera picture comes from this.
        var pose = await wait("const d = window.__yoga2Camera && window.__yoga2Camera(); if (!d) return null; return d.phase === 'active' || d.phase === 'error' || d.phase === 'idle' ? JSON.stringify({phase: d.phase, mode: d.mode, error: d.pipeline && d.pipeline.lastError, summary: d.summary && d.summary.message}) : null", seconds: 60) as? String
        if pose == nil { pose = await js("const d = window.__yoga2Camera && window.__yoga2Camera(); return d ? JSON.stringify({phase: d.phase, mode: d.mode, pipeline: d.pipeline}) : 'no camera panel'") as? String }
        // The app opened the first time asks for the camera (issue 2774). On a Mac where that was never answered, the question stays: no fault of the app's.
        let unanswered = AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined && pose?.contains("\"phase\":\"requesting\"") == true
        record("camera pose engine (MediaPipe)", pose?.contains("\"phase\":\"active\"") == true ? true : pose?.contains("\"phase\":\"idle\"") == true || unanswered ? nil : false, unanswered ? "macOS asks for the camera and nobody has answered: a self-test never does" : pose ?? "timeout")
        // The skeleton must sit above the video: WebKit on iPhone once drew the playing video over it.
        let stack = await js("const v = document.getElementById('camera-video'), c = document.getElementById('camera-overlay'); if (!v || !c) return null; if (!document.getElementById('camera-debug').checked) return 'debug view off'; return JSON.stringify({video: getComputedStyle(v).zIndex, skeleton: getComputedStyle(c).zIndex})") as? String
        record("skeleton drawn above the camera picture", stack == "debug view off" ? nil : stack?.contains("\"skeleton\":\"1\"") == true, stack ?? "no camera overlay")
        try? await Task.sleep(nanoseconds: 3_000_000_000)
        await snapshot("self-test-scene")
        // Every file must come from the app itself; list what failed or came from elsewhere. The host (devices/net/host.js:
        // where it is now, then its /api/ on the tunnel: outfits, reports) is the online service, not the app's files; the page knows which.
        let resources = await js("const e = performance.getEntriesByType('resource'), host = n => window.__yoga2HostCall?.(n); return {count: e.length, outside: e.filter(r => !r.name.startsWith(location.origin) && !r.name.endsWith('.litertlm') && !host(r.name)).map(r => r.name).slice(0, 5), failed: e.filter(r => r.responseStatus >= 400).map(r => r.name + ' ' + r.responseStatus).slice(0, 5)}") as? [String: Any]
        let outside = resources?["outside"] as? [Any] ?? [], failedFiles = resources?["failed"] as? [Any] ?? []
        record("every file from inside the app", resources != nil && outside.isEmpty && failedFiles.isEmpty, resources ?? [:])
        let textures = await js("const c = [...document.querySelectorAll('canvas')]; return c.map(x => x.width + 'x' + x.height).join(',')") as? String
        record("3D canvas size", textures.map { !$0.isEmpty }, textures ?? "none")
        let gpu = await js("if (!navigator.gpu) return 'no navigator.gpu'; const a = await navigator.gpu.requestAdapter(); return a ? 'adapter, shader-f16 ' + a.features.has('shader-f16') : 'no adapter'") as? String
        // The AI runs natively (LiteRT-LM), so WebGPU is only reported, like the Windows test.
        record("WebGPU (not needed by the AI)", gpu?.hasPrefix("adapter") == true ? true : nil, gpu ?? "error")
        // The voice list fills in a moment after the page loads: wait for it, as the Android test does.
        let speechSynthesis = await wait("if (typeof speechSynthesis === 'undefined') return 'none'; const zh = speechSynthesis.getVoices().filter(v => /zh/i.test(v.lang)).map(v => v.lang); return zh.length ? zh.slice(0, 3).join(',') : null", seconds: 15) as? String
        if LocalServer.muted { record("the test makes no sound", await js("return window.__yoga2TestMuted === true") as? Bool == true, "--mute") }
        record("speech output (Chinese voice)", speechSynthesis.map { $0 != "none" } ?? false, speechSynthesis ?? "no Chinese voice in 15 s")
        // A long sentence spoken while the microphone listens, as in practice: does it play to the end,
        // and what does the microphone hear meanwhile (the coach's own voice)?
        let longSpeech = await js("""
            const text = '現在吸氣，雙手慢慢向上伸展，肩膀放鬆，眼睛看前方，保持呼吸平穩，再慢慢吐氣把手放下來。';
            let hid = document.hidden; const seen = () => { if (document.hidden) hid = true; }; document.addEventListener('visibilitychange', seen);
            const heard = []; const r = new webkitSpeechRecognition(); r.lang = 'zh-TW'; r.continuous = true; r.interimResults = true;
            r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) heard.push((e.results[i].isFinal ? 'F:' : 'P:') + e.results[i][0].transcript); };
            r.start(); await new Promise(ok => setTimeout(ok, 800));
            // Her own first words (the greeting, once the AI is ready) do not know of this sentence and cut it (issue 2118: failed for
            // that in every run). Then it is said again after them; a sentence that stops for another reason is a failure.
            const cancel = speechSynthesis.cancel; let cut = 0, hers = false; speechSynthesis.cancel = function () { hers = true; return cancel.call(this); };
            let end, started, boundary, t0;
            do {
                if (hers) { cut++; await new Promise(ok => setTimeout(ok, 1500)); for (let i = 0; i < 40 && speechSynthesis.speaking; i++) await new Promise(ok => setTimeout(ok, 500)); }
                hers = false; started = null; boundary = 0; t0 = performance.now();
                const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; const v = speechSynthesis.getVoices().find(v => v.lang === 'zh-TW'); if (v) u.voice = v;
                end = await new Promise(ok => { u.onstart = () => started = performance.now() - t0; u.onboundary = e => boundary = e.charIndex; u.onend = () => ok('end'); u.onerror = e => ok('error ' + e.error); setTimeout(() => ok('timeout'), 30000); speechSynthesis.speak(u); });
            } while (end !== 'end' && hers && cut < 3);
            delete speechSynthesis.cancel;
            r.stop();
            document.removeEventListener('visibilitychange', seen); seen();
            return JSON.stringify({end, seconds: Math.round(performance.now() - t0) / 1000, started, lastChar: boundary, length: text.length, cutByHer: cut, heard: heard.slice(-6), hidden: hid});
            """) as? String
        // Hidden meanwhile (the stress run hides the app at random, 2026-12-15): the app stops speaking in the
        // background on purpose, so the sentence is not measured then.
        let hiddenMeanwhile = longSpeech?.contains("\"hidden\":true") == true && longSpeech?.contains("\"end\":\"end\"") != true
        record("long sentence plays to the end while listening", hiddenMeanwhile ? nil : longSpeech?.contains("\"end\":\"end\"") == true, longSpeech ?? "error")

        // The system's own AI (Apple Intelligence): used first when it is there; only reported, since many devices have none.
        let system = SystemLLM.status()
        record("Apple Intelligence (system AI)", system["available"] as? Bool == true ? true : nil, system)
        // The local AI: load, the fixed phrases with it on, then questions only it can answer.
        let ready = await wait("const t = document.getElementById('local-ai-status').textContent; return t.startsWith('AI 對話已開啟') ? t : (/失敗|無法|錯誤/.test(t) ? 'ERROR ' + t : null)", seconds: 1200) as? String
        record("local AI loads", ready.map { !$0.hasPrefix("ERROR") }, ready ?? "timeout")
        // Which AI answered: Apple Intelligence (「Apple 內建 AI」) or Gemma 4, from the status line.
        let aiModel = ready.map { $0.lowercased().contains("gemma") ? "gemma-4-E2B" : "system" } ?? "none"
        if let ready, !ready.hasPrefix("ERROR") {
            for (text, speed) in [("太快了我跟不上", 0.5), ("速度恢復正常", 1.0)] {
                _ = await js("document.getElementById('voice-reply').textContent=''; document.getElementById('voice-input').value=\(String(reflecting: text)); document.getElementById('voice-form').requestSubmit(); return true")
                let reply = await wait("const r = document.getElementById('voice-reply').textContent; return r ? r : null", seconds: 60)
                try? await Task.sleep(nanoseconds: 800_000_000)
                let shown = await js("return {speed: Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed), transcript: document.getElementById('voice-transcript').textContent}") as? [String: Any]
                record("the fixed rules run 「\(text)」 with the AI on", (shown?["speed"] as? Double) == speed, ["reply": reply ?? "none", "app": shown ?? [:]])
            }
            // Only the AI can answer these (issue 2433, src/coach/talk/ai-check.js): its own words must be what is shown.
            let answers = await js("return window.__yoga2AiCheck ? await window.__yoga2AiCheck() : null") as? [[String: Any]] ?? []
            if answers.isEmpty { record("the AI answers", false, "the page has no check of its AI") }
            for answer in answers { record("the AI answers 「\(answer["question"] as? String ?? "?")」", answer["ok"] as? Bool == true, answer) }
        }

        // Camera: only when macOS already allows it.
        let camera = AVCaptureDevice.authorizationStatus(for: .video)
        if camera == .authorized && CommandLine.arguments.contains("--camera") {
            let video = await js("try { const s = await navigator.mediaDevices.getUserMedia({video: true}); const n = s.getVideoTracks().length; s.getTracks().forEach(t => t.stop()); return 'video tracks ' + n; } catch (e) { return 'ERROR ' + e.name; }") as? String
            record("camera in the page", video?.hasPrefix("video") == true, video ?? "error")
        } else { record("camera in the page", nil, "not opened (mac/test.sh --camera opens it; macOS may hand over the iPhone nearby). Permission: \(camera.rawValue) (0 not asked, 2 denied, 3 allowed)") }
        let microphone = AVCaptureDevice.authorizationStatus(for: .audio), speech = SFSpeechRecognizer.authorizationStatus()
        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-TW"))
        record("zh-TW speech recognizer", recognizer?.isAvailable == true, ["onDevice": recognizer?.supportsOnDeviceRecognition ?? false, "microphone": microphone.rawValue, "speechPermission": speech.rawValue])

        // 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
        // issue 1189 (「只有瑜伽的時候才需要Gemma」): with Gemma loaded, the town lets go of the model (the app's own
        // memory falls to less than half: the model file is mapped, so its pages are not all counted; Mac 483 → 103 MB) and the hall loads it again. Skipped where Apple's AI runs (no model in the app).
        let aiHeld = await js("return (window.__yoga2Gpu && window.__yoga2Gpu().holders.ai) || 0") as? Double ?? 0
        if aiHeld > 1e9 {
            let loadedMB = Self.footprintMB()
            _ = await js("window.__yoga2Tools.call('set_play_mode', {on: true}); return true")
            var townMB = loadedMB, ledgerAI: Double = aiHeld
            for _ in 0..<40 { try? await Task.sleep(nanoseconds: 500_000_000); townMB = Self.footprintMB(); ledgerAI = await js("return window.__yoga2Gpu().holders.ai || 0") as? Double ?? 0; if townMB < loadedMB / 2 { break } }
            _ = await js("window.__yoga2Tools.call('back_to_practice', {}); return true")
            var backAI: Double = 0
            for _ in 0..<240 { try? await Task.sleep(nanoseconds: 500_000_000); backAI = await js("return window.__yoga2Gpu().holders.ai || 0") as? Double ?? 0; if backAI > 1e9 { break } }
            record("issue 1189: the town lets go of Gemma, the hall loads it again", townMB < loadedMB / 2 && ledgerAI == 0 && backAI > 1e9,
                   ["loadedMB": Int(loadedMB), "townMB": Int(townMB), "ledgerInTown": ledgerAI, "ledgerBack": backAI])
        }
        let level = await js("return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null") as? [String: Any]
        record("level 1: show, lesson, back to the map", level?["ok"] as? Bool ?? false, level ?? "no levels")
        let editor = await js("return window.__yoga2LookEditor ? await window.__yoga2LookEditor() : null") as? [String: Any]
        record("the look editor opens in this app, its coach comes out as a GLB, and it shuts (#3124)", editor?["ok"] as? Bool ?? false, editor ?? "no editor")
        // The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
        let custom = await js("return window.__yoga2Custom ? window.__yoga2Custom() : null") as? [String: Any]
        record("no player-made outfits, pets or buildings in the app (#1650)", custom?["ok"] as? Bool ?? false, custom ?? "no report")

        #if REMOTE_CHECK
        await remote()
        #endif
        await finish(aiModel: aiModel)
    }

    /// The last check and the report.
    @MainActor private func finish(aiModel: String) async {
        // WebGL shares WebKit's GPU process with WebGPU: the coach must still be drawing at the end.
        let scene3D = await js("const c = [...document.querySelectorAll('canvas')].map(c => c.getContext('webgl2') || c.getContext('webgl')).find(Boolean); return c ? (c.isContextLost() ? 'lost' : 'drawing') : 'no canvas'") as? String
        record("3D coach still drawing at the end", scene3D == "drawing", scene3D ?? "error")

        await snapshot("self-test-end")
        let failed = checks.filter { $0["status"] as? String == "fail" }.count
        let report: [String: Any] = ["offline": arguments.contains("--offline"), "url": siteURL.absoluteString, "aiModel": aiModel, "macOS": ProcessInfo.processInfo.operatingSystemVersionString,
                                     "seconds": Int(Date().timeIntervalSince(started)), "failed": failed, "checks": checks]
        if let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]) { try? data.write(to: output) }
        exit(failed == 0 ? 0 : 1)
    }
}
