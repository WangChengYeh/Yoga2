#if os(iOS) || REMOTE_CHECK
import Foundation
import Network
import Security
import WebKit

/// The self-test of 「讓 AI 操作」, the same for the iPhone and the Mac app (issues 2271, 2783). It presses the switch and 「同意並開啟」 by itself, so on a Mac, where
/// any program can start an app with arguments, it is only in the app mac/test.sh builds (REMOTE_CHECK, mac/build.sh).
extension SelfTest {
    /// 「讓 AI 操作」 (issue 2271, docs/REMOTE.md): off nothing answers; turned on in the menu as a person does, it answers over the Wi-Fi's address,
    /// only with the key; off again, nothing does. It is left as it was. `--remote` runs this alone; in the simulator and on a Mac `--hold <seconds>` then keeps it on
    /// for a client on the Mac (its address and key in test-remote.json beside the report, as long as it lasts).
    @MainActor func remote() async {
        guard let net = RemoteServer.places().first else { record("an AI works the app (#2271)", nil, "no Wi-Fi"); return }
        let toggle = "document.getElementById('remote-toggle')"
        guard await wait("return document.getElementById('remote-control')?.hidden === false ? true : null", seconds: 20) != nil else { record("an AI works the app (#2271)", false, "no switch in the menu"); return }
        let was = await js("return \(toggle).checked") as? Bool ?? false
        if was { _ = await js("document.getElementById('ai-mode-local').click(); return true"); try? await Task.sleep(nanoseconds: 1_500_000_000) }
        var silent = true; for port in UInt16(47200)...47203 where await http(net.text, port, "GET /state HTTP/1.1\r\nHost: \(net.text):\(port)\r\n\r\n", trusting: nil) != nil { silent = false }
        record("off, nothing answers on the Wi-Fi (#2271)", silent, silent ? "" : "something answered")
        #if os(macOS)
        let filmed = await drawnCamera()
        #endif
        _ = await js("\(toggle).click(); return true"); try? await Task.sleep(nanoseconds: 1_000_000_000)
        let asks = await js("return document.getElementById('ai-consent').open && document.getElementById('ai-consent').offsetHeight > 200 && document.getElementById('remote-details').hidden") as? Bool == true, early = await http(net.text, 47200, "GET /state HTTP/1.1\r\nHost: \(net.text):47200\r\n\r\n", trusting: nil) == nil
        record("before the person agrees that everything goes to an outside AI, nothing is open (#2297)", asks && early); await snapshot("self-test-consent")
        _ = await js("document.getElementById('ai-consent-yes').click(); return true")
        guard let address = await wait("const at = document.getElementById('remote-address').textContent; return at.startsWith('http') ? at : null", seconds: 15) as? String, let url = URL(string: address), let port = url.port.map({ UInt16($0) }) else { record("an AI works the app (#2271)", false, await js("return document.getElementById('remote-status').textContent") ?? "no address"); return }
        #if os(macOS)
        // Before anybody can come in: read as the address is there.
        let left = await js("const c = window.__testCamera; return { camera: c?.stream ? c.stream.getTracks().map(t => t.readyState) : [], button: document.getElementById('camera-toggle').getAttribute('aria-pressed') }") as? [String: Any]
        record("the camera was on, and is shut as the switch opens (#2783)", filmed["phase"] as? String == "active" && filmed["live"] as? Bool == true && left?["camera"] as? [String] == ["ended"] && left?["button"] as? String == "false", ["filmed": filmed, "left": left ?? [:]] as [String: Any])
        #endif
        let key = await js("const b = document.getElementById('remote-key-show'); b.click(); const k = document.getElementById('remote-key').textContent; b.click(); return k") as? String ?? ""
        let pem = RemoteCertificate.authorityPEM
        let host = "\(net.text):\(port)", good = "Authorization: Bearer \(key)\r\n"
        func ask(_ first: String, _ more: String, _ body: String = "") async -> String { await http(net.text, port, "\(first) HTTP/1.1\r\nHost: \(host)\r\n\(more)Content-Length: \(body.utf8.count)\r\n\r\n\(body)", trusting: pem) ?? "no answer" }
        let other = SecKeyCreateRandomKey([kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits as String: 256] as CFDictionary, nil).flatMap { PhoneCertificate.authority($0, called: "Yoga 3D City phone") }.map(PhoneCertificate.pem) ?? ""
        let knock = "GET /state HTTP/1.1\r\nHost: \(host)\r\n\(good)\r\n", plain = await http(net.text, port, knock, trusting: nil), stranger = await http(net.text, port, knock, trusting: other), trusted = await http(net.text, port, knock, trusting: pem)
        record("HTTPS only: with this phone's certificate it answers; with another of the same name, or with http, nothing (#2477)", address.hasPrefix("https://") && plain?.hasPrefix("HTTP/") != true && !other.isEmpty && stranger == nil && trusted?.hasPrefix("HTTP/1.1 200") == true, ["http": plain?.count ?? 0, "another certificate": stranger?.count ?? 0, "its own": String((trusted ?? "nothing").prefix(12))])
        let status = { (answer: String) in String(answer.dropFirst(9).prefix(3)) }
        let refused = [status(await ask("GET /state", "")), status(await ask("GET /state", "Authorization: Bearer \(key)x\r\n")), status(await ask("GET /state", good + "Origin: http://\(host)\r\n"))]
        record("no key, a wrong key, a web page: refused (#2271)", refused == ["401", "401", "403"] && key.count == 26, refused)
        let state = await ask("GET /state", good), guide = await ask("GET /agent.md", good), picture = await ask("GET /screenshot", good)
        let hello = await ask("POST /mcp", good, #"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"self-test","version":"1"}}}"#)
        _ = await ask("POST /tools/speed", good, #"{"rate":0.5}"#); let slow = await js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)") as? Double
        _ = await ask("POST /tools/speed", good, #"{"rate":1}"#)
        record("an AI works the app: REST, MCP, the picture (#2271)", status(state) == "200" && state.contains("Yoga 3D City") && guide.contains("start_lesson") && status(picture) == "200" && picture.contains("image/jpeg") && hello.contains("protocolVersion") && slow == 0.5,
               ["state": status(state), "guide": guide.count, "picture": picture.count, "mcp": status(hello), "speed": slow ?? 0])
        #if os(macOS)
        _ = await js("document.getElementById('practice-settings').open = true; await new Promise(r => setTimeout(r, 500)); const card = document.getElementById('remote-control'); for (let up = card; up; up = up.parentElement) if (up.tagName === 'DETAILS') up.open = true; card.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 500)); return true")
        await snapshot("self-test-remote-menu"); _ = await js("document.getElementById('practice-settings').open = false; return true")
        // Minimised, the page is hidden: the AI is answered all the same, the 3D picture too.
        let window = webView.window; window?.level = .normal; window?.miniaturize(nil); try? await Task.sleep(nanoseconds: 4_000_000_000)
        let hidden = await js("return document.hidden") as? Bool ?? false, asked = Date(), away = await ask("GET /state", good), took = Date().timeIntervalSince(asked), pictured = await ask("GET /screenshot", good)
        record("minimised, it still answers (#2783)", hidden && status(away) == "200" && status(pictured) == "200" && took < 5, ["hidden": hidden, "state": status(away), "seconds": took, "picture": pictured.count])
        #endif
        #if targetEnvironment(simulator) || os(macOS)
        if let hold = CommandLine.arguments.firstIndex(of: "--hold").flatMap({ $0 + 1 < CommandLine.arguments.count ? Double(CommandLine.arguments[$0 + 1]) : nil }), CommandLine.arguments.contains("--remote") {
            let file = output.deletingLastPathComponent().appendingPathComponent("test-remote.json")
            try? JSONSerialization.data(withJSONObject: ["address": address, "network": await js("return document.getElementById('remote-network').textContent") ?? "", "key": key, "certificate": pem]).write(to: file); try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path); log("  on for \(Int(hold)) s")
            try? await Task.sleep(nanoseconds: UInt64(hold * 1e9)); try? FileManager.default.removeItem(at: file)
        }
        #endif
        #if os(macOS)
        window?.deminiaturize(nil); window?.level = .floating; try? await Task.sleep(nanoseconds: 1_000_000_000)
        #endif
        _ = await js("document.getElementById('ai-mode-local').click(); return true"); try? await Task.sleep(nanoseconds: 1_500_000_000)
        record("turned off, it answers no more (#2271)", await http(net.text, port, "GET /state HTTP/1.1\r\nHost: \(host)\r\n\(good)\r\n", trusting: pem) == nil)
        if was { _ = await js("\(toggle).click(); document.getElementById('ai-consent-yes').click(); return true") }
    }
    #if os(macOS)
    /// A drawn picture for a camera (the Mac's own stays shut, and no light goes on), turned on by its button. → how it is then
    @MainActor private func drawnCamera() async -> [String: Any] {
        await js("""
        const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), test = window.__testCamera = {}; canvas.width = 640; canvas.height = 480;
        const draw = () => { pen.fillStyle = Math.floor(performance.now() / 100) % 2 ? '#c8c4b8' : '#c9c5b9'; pen.fillRect(0, 0, 640, 480); setTimeout(draw, 66); }; draw();
        navigator.mediaDevices.getUserMedia = async () => (test.stream = canvas.captureStream(15));
        const phase = () => window.__yoga2Camera().phase, button = document.getElementById('camera-toggle'), until = async (ok, s) => { for (let i = 0; i < s * 4 && !ok(); i++) await new Promise(r => setTimeout(r, 250)); return ok(); };
        if (button.getAttribute('aria-pressed') === 'true') { button.click(); await until(() => phase() !== 'active', 5); }
        button.click(); await until(() => phase() === 'active', 90); const { mode, summary } = window.__yoga2Camera(); return { phase: phase(), live: test.stream?.getTracks().every(t => t.readyState === 'live') === true, mode, says: summary?.message ?? null, why: (window.__yoga2Failures?.() || []).slice(-2).map(f => `${f.module} ${f.code} ${f.stage || ''} ${f.error?.name || ''}: ${String(f.error?.message || '').slice(0, 200)}`) };
        """) as? [String: Any] ?? [:]
    }
    #endif
    /// One request to an address, plain; the answer as text (its bytes one by one), nil when nobody answers in 20 s.
    /// `trusting`: the phone's own certificate (PEM), as the computer has it; nothing else is believed. nil: no TLS at all, as before it.
    @MainActor private func http(_ to: String, _ port: UInt16, _ request: String, trusting pem: String?) async -> String? {
        let parameters: NWParameters
        if let pem {
            let secure = NWProtocolTLS.Options(), text = pem.split(separator: "\n").filter { !$0.hasPrefix("-----") }.joined()
            guard let data = Data(base64Encoded: text), let anchor = SecCertificateCreateWithData(nil, data as CFData) else { return nil }
            sec_protocol_options_set_verify_block(secure.securityProtocolOptions, { _, trust, answer in
                let trust = sec_trust_copy_ref(trust).takeRetainedValue()
                SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, to as CFString)); SecTrustSetAnchorCertificates(trust, [anchor] as CFArray); SecTrustSetAnchorCertificatesOnly(trust, true)
                answer(SecTrustEvaluateWithError(trust, nil))
            }, DispatchQueue(label: "yoga2.self-test.trust"))
            parameters = NWParameters(tls: secure)
        } else { parameters = .tcp }
        let connection = NWConnection(host: NWEndpoint.Host(to), port: NWEndpoint.Port(rawValue: port)!, using: parameters), queue = DispatchQueue(label: "yoga2.self-test.http")
        return await withCheckedContinuation { (done: CheckedContinuation<String?, Never>) in
            var got = Data(), over = false
            let end = { if over { return }; over = true; connection.cancel(); done.resume(returning: got.isEmpty ? nil : String(data: got, encoding: .isoLatin1)) }
            func more() { connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, last, error in if let data { got.append(data) }; if last || error != nil { end() } else { more() } } }
            connection.stateUpdateHandler = { state in switch state { case .ready: connection.send(content: Data(request.utf8), completion: .contentProcessed { _ in }); more(); case .failed, .waiting: end(); default: break } }
            connection.start(queue: queue); queue.asyncAfter(deadline: .now() + 20, execute: end)
        }
    }
}
#endif
