#if NO_LINE
import WebKit

/// The app that is sent in for review has no line to a host (issue 2387, ios/package.sh --store): the one below is for the owner's own phone.
final class CloudLink: NSObject {
    weak var webView: WKWebView?
    var changed: () -> Void = {}
    func front() {}
    func back() {}
    func ask(_ what: String, _ typed: String?, _ done: @escaping ([String: Any]) -> Void) { done(["offered": false]) }
}
#else
import Foundation
import UIKit
import WebKit

/// 「讓雲端的 AI 操作」 (issue 2297, docs/REMOTE.md): the phone calls the owner's host and stays on the line (a WebSocket), so an AI in the cloud can work
/// the app through it, on any network. Off until the owner turns it on, and of no use without a pairing code made on the host's Mac. This side has the
/// switch, the key and the line; what a question means is the page's (src/flow/remote-http.js), the same as over the Wi-Fi. Only while the app is in front.
/// Not in an App Store install: it is for the owner's own phone.
final class CloudLink: NSObject {
    /// The host's one address that never changes (report-server/README.md). In the simulator a test may name a host on this Mac: --cloud-host 127.0.0.1:<port>.
    static let base: String = {
        #if targetEnvironment(simulator)
        if let at = CommandLine.arguments.firstIndex(of: "--cloud-host"), at + 1 < CommandLine.arguments.count { return "://" + CommandLine.arguments[at + 1] }
        #endif
        return "s://clad-unreached-thrill.ngrok-free.dev"
    }()
    static let offered = takesTestArguments
    private static let wish = "remote.cloud.on.agreed-2", most = 4 << 20, together = 8
    weak var webView: WKWebView?
    /// Something changed that the menu shows.
    var changed: () -> Void = {}
    // Not waitsForConnectivity: a call to a host that was just being started again was then held for good; `gone` calls again itself.
    private let session: URLSession = { let c = URLSessionConfiguration.ephemeral; c.httpCookieStorage = nil; c.urlCache = nil; return URLSession(configuration: c, delegate: nil, delegateQueue: .main) }()
    // All on the main queue.
    private var line: URLSessionWebSocketTask?, up = false, tries = 0, answering = 0, again: DispatchWorkItem?, pinging: Timer?
    /// What the AI asked by its name at the relay, the last of them: the same one is never done twice. The relay's clock when it said it, and this phone's time since it was started then.
    private var had: [String] = [], theirs: (now: Double, at: TimeInterval)?
    private var problem: String?, code: (text: String, until: Date)?, ais: [String] = [], url = "" // for the AI, as the host says it
    private var on: Bool { get { UserDefaults.standard.bool(forKey: Self.wish) } set { UserDefaults.standard.set(newValue, forKey: Self.wish) } }

    func front() { if Self.offered, on, line == nil { call() } }
    func back() { hangUp() }

    /// What the menu asks: → the state, when it is known.
    func ask(_ what: String, _ typed: String?, _ done: @escaping ([String: Any]) -> Void) {
        guard Self.offered else { return done(["offered": false]) }
        switch what {
        case "cloud-on": guard typed == RemoteGuard.agreed else { return done(state) }; on = true; problem = nil; tries = 0; if CloudKey.current != nil { call() }; done(state)
        case "cloud-off": on = false; hangUp(); problem = nil; code = nil; done(state)
        case "cloud-pair": pair(typed ?? "") { done(self.state) }
        case "cloud-code": code = nil; send(["do": "code"]); done(state)
        case "cloud-new-key": code = nil; if up { send(["do": "new-key"]) } else { problem = "連上主機才能換 key。" }; done(state)
        case "cloud-now": done(state) // after `changed`: asking the host here would change it again, without an end
        default: if up { send(["do": "state"]) } else if on, line == nil, CloudKey.current != nil { call() }; done(state) // the menu opened: tried now, not at its next turn
        }
    }
    private var state: [String: Any] {
        var out: [String: Any] = ["offered": true, "on": on, "paired": CloudKey.current != nil || CloudKey.unread, "up": up, "ais": ais, "url": url]
        if CloudKey.unread { out["problem"] = "現在讀不到這支手機存的配對，不用重新配對。解鎖手機，再打開選單。" } else if let problem { out["problem"] = problem }
        if let code, code.until > Date() { out["code"] = code.text; out["lasts"] = Int(code.until.timeIntervalSinceNow) }
        return out
    }

    private func request(_ path: String, _ scheme: String = "http") -> URLRequest {
        var request = URLRequest(url: URL(string: scheme + Self.base + path)!); request.timeoutInterval = 20
        request.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning"); return request
    }
    private func pair(_ typed: String, _ done: @escaping () -> Void) {
        var asked = request("/api/remote/pair"); asked.httpMethod = "POST"; asked.setValue("application/json", forHTTPHeaderField: "Content-Type")
        asked.httpBody = try? JSONSerialization.data(withJSONObject: ["code": String(typed.prefix(16))])
        session.dataTask(with: asked) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode, key = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }?["key"] as? String
            if status == 200, let key { CloudKey.keep(key); self.problem = nil; self.tries = 0; self.hangUp(); self.call() }
            else { self.problem = status == 403 ? "配對碼不對，或過期了。配對碼是 Mac 產生的，不是登入碼；請在 Mac 上再產生一個。" : status == 429 ? "試太多次了，一小時後再試。" : status == 404 ? "主機沒有開這個功能。" : "連不到主機。" }
            done()
        }.resume()
    }

    // MARK: the line

    private func call() {
        guard on, let key = CloudKey.current, UIApplication.shared.applicationState != .background else { return }
        again?.cancel(); drop()
        var asked = request("/api/remote/phone", "ws"); asked.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        let line = session.webSocketTask(with: asked); line.maximumMessageSize = Self.most; self.line = line
        line.resume(); listen(line)
        pinging = Timer.scheduledTimer(withTimeInterval: 25, repeats: true) { [weak self, weak line] _ in line?.sendPing { error in DispatchQueue.main.async { if error != nil, let self, let line, self.line === line { self.gone(line) } } } }
    }
    private func listen(_ line: URLSessionWebSocketTask) {
        line.receive { [weak self] result in DispatchQueue.main.async {
            guard let self, self.line === line else { return }
            guard case .success(let message) = result else { return self.gone(line) }
            var data = Data(); switch message { case .string(let text): data = Data(text.utf8); case .data(let bytes): data = bytes; @unknown default: break }
            if let said = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { self.heard(said, line) }
            self.listen(line)
        } }
    }
    private func heard(_ said: [String: Any], _ line: URLSessionWebSocketTask) {
        if let why = said["refused"] as? String { // not called again: two phones with one key took the line from each other for ever (#2808)
            hangUp(); code = nil; ais = []
            if why == "moved" { on = false; problem = "另一支手機接手了，這裡關掉了。" } else { CloudKey.forget(); problem = "這支手機的配對取消了，要再配對一次。" }
            return changed()
        }
        up = true; tries = 0; problem = nil
        if let id = said["id"] as? String { return answer(id, said, line) }
        if let key = said["key"] as? String { CloudKey.keep(key); if CloudKey.current == key { send(["do": "has-key"], on: line) } } // kept, and only then the old one may end
        if let text = said["code"] as? String { code = (text, Date().addingTimeInterval((said["lasts"] as? NSNumber)?.doubleValue ?? 300)) }
        if let state = said["state"] as? [String: Any] { if let now = (state["now"] as? NSNumber)?.doubleValue { theirs = (now, ProcessInfo.processInfo.systemUptime) }; ais = state["ais"] as? [String] ?? []; url = state["url"] as? String ?? "" }
        changed()
    }
    /// A question of an AI's, to the page. Only MCP comes this way. What is not done is said with its reason, as an MCP answer: 503 alone tells the AI to ask again and again.
    private func answer(_ id: String, _ said: [String: Any], _ line: URLSessionWebSocketTask) {
        guard !had.contains(id) else { return }
        had.append(id); if had.count > 200 { had.removeFirst(100) }
        let body = said["body"] as? String ?? "", loading = { self.send(["id": id, "status": 503, "type": "application/json", "body": #"{"error":"the app is loading; ask again in a few seconds"}"#], on: line) }
        let no = { (why: String) in self.send(["id": id, "type": "application/json"].merging(Self.refusal(body, why)) { $1 }, on: line) }
        guard said["path"] as? String == "/mcp", said["method"] as? String == "POST", body.utf8.count <= RemoteGuard.bodyMost else { return no("This app does not take such a request.") }
        if let until = (said["expiresAt"] as? NSNumber)?.doubleValue, let theirs, theirs.now + (ProcessInfo.processInfo.systemUptime - theirs.at) * 1000 > until { return no("This came too late and was not done. Ask again if it is still wanted.") }
        guard on else { return no("The person has turned off “Let an AI in the cloud operate the app”.") }
        guard answering < Self.together else { return no("The app is busy with other requests; this one was not done. Try again in a few seconds.") }
        guard let page = webView else { return loading() }
        answering += 1
        let asked: [String: Any] = ["method": "POST", "path": "/mcp", "headers": said["headers"] as? [String: String] ?? [:], "body": body, "relay": true]
        page.callAsyncJavaScript("return window.__yoga2Remote ? await window.__yoga2Remote.handle(request) : null", arguments: ["request": asked], in: nil, in: .page) { [weak self] result in
            self?.answering -= 1
            guard case .success(let value) = result else { return no("The app went to another page; this may have been done already. Look with get_state first.") } // it had begun: asked again, it would be done twice
            guard let answer = value as? [String: Any], let status = answer["status"] as? NSNumber, let text = answer["body"] as? String else { return loading() }
            self?.send(["id": id, "status": status, "type": answer["type"] as? String ?? "application/json", "body": text], on: line)
        }
    }
    /// A reason as MCP has it: a tool's own answer, marked as an error, which the AI reads to its person; an error for anything else; nothing for what waits for no answer.
    static func refusal(_ body: String, _ why: String) -> [String: Any] {
        let asked = (try? JSONSerialization.jsonObject(with: Data(body.utf8))) as? [String: Any]
        guard asked == nil || asked?["id"] != nil else { return ["status": 202, "body": ""] }
        var said: [String: Any] = ["jsonrpc": "2.0", "id": asked?["id"] ?? NSNull()]
        if asked?["method"] as? String == "tools/call" {
            var result: [String: Any] = ["content": [["type": "text", "text": why]], "isError": true]
            if ((asked?["params"] as? [String: Any])?["_meta"] as? [String: Any])?["io.modelcontextprotocol/protocolVersion"] != nil { result["resultType"] = "complete" }
            said["result"] = result
        } else { said["error"] = ["code": -32000, "message": why] as [String: Any] }
        return ["status": 200, "body": (try? JSONSerialization.data(withJSONObject: said)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"]
    }
    private func send(_ value: [String: Any], on: URLSessionWebSocketTask? = nil) {
        guard let line = on ?? line, line === self.line, let data = try? JSONSerialization.data(withJSONObject: value) else { return }
        line.send(.string(String(decoding: data, as: UTF8.self))) { [weak self] error in DispatchQueue.main.async { if error != nil, let self, self.line === line { self.gone(line) } } }
    }
    /// The line broke: called again, each time a little later; not when the host says the key is no good.
    private func gone(_ line: URLSessionWebSocketTask) {
        let status = (line.response as? HTTPURLResponse)?.statusCode; drop()
        if status == 401 { CloudKey.forget(); problem = "這支手機的配對取消了，要再配對一次。"; return changed() }
        problem = status == 404 ? "主機沒有開這個功能。" : "主機連不到，會自己再試。"; changed()
        guard on, UIApplication.shared.applicationState != .background else { return }
        let next = DispatchWorkItem { [weak self] in self?.call() }; again = next
        DispatchQueue.main.asyncAfter(deadline: .now() + [1, 2, 5, 10, 30][min(tries, 4)], execute: next); tries += 1
    }
    private func drop() { pinging?.invalidate(); pinging = nil; let was = line; line = nil; up = false; was?.cancel(with: .goingAway, reason: nil) }
    private func hangUp() { again?.cancel(); again = nil; drop() }
}

/// The phone's key for the host, in this phone's keychain only (as RemoteKey).
enum CloudKey {
    private static let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "yoga2.cloud", kSecAttrAccount as String: "key"]
    private static var kept: String?
    /// There may be a key, but the keychain does not give it now (the phone is locked): not the same as never paired, and asked to pair again the phone would be a new one.
    private(set) static var unread = false
    static var current: String? {
        if let kept { unread = false; return kept }
        var found: CFTypeRef?
        let got = SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &found); unread = got == errSecInteractionNotAllowed // only this: any other answer was taken for a locked phone too, and one never paired was told not to pair
        if got == errSecSuccess, let data = found as? Data, !data.isEmpty { kept = String(decoding: data, as: UTF8.self) }
        return kept
    }
    static func keep(_ key: String) {
        SecItemDelete(item as CFDictionary); kept = key
        SecItemAdd(item.merging([kSecValueData as String: Data(key.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]) { $1 } as CFDictionary, nil)
    }
    static func forget() { SecItemDelete(item as CFDictionary); kept = nil }
}
#endif
