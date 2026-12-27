#if os(macOS)
import WebKit

/// The Mac app has no way for an AI in the cloud: one on the computer or in the same network comes in over the network (RemoteServer.swift).
final class CloudLink: NSObject {
    weak var webView: WKWebView?
    var changed: () -> Void = {}
    func front() {}
    func back() {}
    func ask(_ what: String, _ typed: String?, _ done: @escaping ([String: Any]) -> Void) { done(["offered": false]) }
}
#else
import UIKit
import WebKit

/// 「讓雲端的 AI 操作」 (issues 2297, 2808, docs/REMOTE.md): the phone calls out and stays on the line (a WebSocket), so an AI in the cloud can work the app through it, on
/// any network. Off until the person turns it on. This side has the switch, the key and the line; what a question means is the page's (src/flow/remote-http.js), the same as
/// over the Wi-Fi. Only while the app is in front. Through one of three places, one at a time, each with a key of its own that goes to no other address:
///   relay  the developer's relay on Cloudflare (the repository MCPTunnelKit): for everybody; this copy of the app gets its key there by itself
///   own    a relay the person installed on a computer of their own (OwnRelay.swift): paired by the address and the code that computer shows; nothing passes the developer
///   host   the owner's own host: of no use without a pairing code made on the host's Mac. Not in an app sent to the App Store (NO_LINE)
final class CloudLink: NSObject {
    enum Way: String { case relay, own, host }
    /// Where each is: the relay's address is empty until it is open to everybody. In the simulator a test names one on this Mac: --relay or --cloud-host 127.0.0.1:<port>.
    /// The relay on trial (#2808) is closed: only a phone that brings the invitation gets a key there. A test gives it once, --relay-invite <words>, to the owner's own build; it
    /// stays in this phone's keychain and stands in no file of ours. With it the way through the relay is in the menu, at the trial's address.
    private static let invite: String? = {
        #if NO_LINE
        return nil
        #else
        guard takesTestArguments else { return nil }
        if let at = CommandLine.arguments.firstIndex(of: "--relay-invite"), at + 1 < CommandLine.arguments.count { let given = CommandLine.arguments[at + 1]; if given == "none" { CloudKey.invite.forget() } else { CloudKey.invite.keep(given) } }
        return CloudKey.invite.current
        #endif
    }()
    /// The relay for everybody, in every kind of build. Empty: not open yet. It, scripts/store-page.mjs (RELAY), CloudLink.java and the policies change together (issue 2880).
    private static let relayAt = "s://relay.yoga3dcity.workers.dev"
    fileprivate static func base(_ way: Way) -> String {
        if way == .own { let at = UserDefaults.standard.string(forKey: ownAt) ?? ""; return at.hasPrefix("http") ? String(at.dropFirst(4)) : "" } // what the person gave, kept only after it was paired
        #if targetEnvironment(simulator)
        if let at = CommandLine.arguments.firstIndex(of: way == .relay ? "--relay" : "--cloud-host"), at + 1 < CommandLine.arguments.count { return "://" + CommandLine.arguments[at + 1] }
        #endif
        #if NO_LINE
        return way == .relay ? relayAt : ""
        #else
        return way == .relay ? relayAt : "s://clad-unreached-thrill.ngrok-free.dev"
        #endif
    }
    static let ways: [Way] = {
        var out: [Way] = relayAt.isEmpty ? [] : [.relay, .own] // the developer's relay, and one's own beside it (#2880)
        #if !NO_LINE
        if takesTestArguments { out.append(.host) } // not in an App Store install
        #endif
        return out
    }()
    static var offered: Bool { !ways.isEmpty }
    private static let ownAt = "remote.own.address", picked = "remote.cloud.way", most = 4 << 20, together = 8
    /// Whoever used the host before there was a choice stays with it.
    private lazy var way: Way = {
        #if targetEnvironment(simulator)
        for (name, way) in [("--relay", Way.relay), ("--relay-trial", .relay), ("--cloud-host", .host)] where CommandLine.arguments.contains(name) && Self.ways.contains(way) { return way } // a test means the one it names: the keychain keeps the keys of the tests before
        #endif
        if let kept = UserDefaults.standard.string(forKey: Self.picked).flatMap(Way.init), Self.ways.contains(kept) { return kept }
        return Self.ways.contains(.host) && CloudKey.host.current != nil ? .host : Self.ways.first ?? .relay
    }()
    private var key: CloudKey { way == .relay ? .relay : way == .own ? CloudKey.at(Self.base(.own)) : .host }
    private var wish: String { way == .relay ? "remote.relay.on.agreed-2" : way == .own ? "remote.own.on.agreed-2" : "remote.cloud.on.agreed-2" }
    /// The relay's own rules hold for both of its kinds: the word 「ping」, the reasons, 「刪掉這個連線」.
    private var relays: Bool { way != .host }
    private var odd: String? // an address with letters that look like others: asked once more
    weak var webView: WKWebView?
    /// Something changed that the menu shows.
    var changed: () -> Void = {}
    // Not waitsForConnectivity: a call to a host that was just being started again was then held for good; `gone` calls again itself.
    private let session: URLSession = { let c = URLSessionConfiguration.ephemeral; c.httpCookieStorage = nil; c.urlCache = nil; return URLSession(configuration: c, delegate: nil, delegateQueue: .main) }()
    // All on the main queue.
    private var line: URLSessionWebSocketTask?, up = false, tries = 0, answering = 0, enrolling = false, heardAt: TimeInterval = 0, again: DispatchWorkItem?, pinging: Timer?
    /// What the AI asked by its name at the relay, the last of them: the same one is never done twice. The relay's clock when it said it, and this phone's time since it was started then.
    private var had: [String] = [], theirs: (now: Double, at: TimeInterval)?
    /// 「刪掉這個連線」 is under way: this phone keeps its key till the relay says that all is gone (#2898). undeleted: it did not say so.
    private var leaving = false, toldToForget = false, undeleted = false, patience: DispatchWorkItem?
    private var problem: String?, code: (text: String, until: Date)?, ais: [String] = [], url = "" // for the AI, as the host says it
    private var on: Bool { get { UserDefaults.standard.bool(forKey: wish) } set { UserDefaults.standard.set(newValue, forKey: wish) } }

    func front() { if Self.offered, on, line == nil { call() } }
    func back() { hangUp() }

    /// What the menu asks: → the state, when it is known.
    func ask(_ what: String, _ typed: String?, _ done: @escaping ([String: Any]) -> Void) {
        guard Self.offered else { return done(["offered": false]) }
        switch what {
        case "cloud-on": guard typed == RemoteGuard.agreed else { return done(state) }; on = true; problem = nil; undeleted = false; tries = 0; if key.current != nil { call() } else if way == .relay { enrol() }; done(state)
        case "cloud-way": if let to = Way(rawValue: typed ?? ""), Self.ways.contains(to), to != way, !leaving { on = false; hangUp(); problem = nil; undeleted = false; code = nil; ais = []; url = ""; way = to; UserDefaults.standard.set(to.rawValue, forKey: Self.picked) }; done(state) // the one before is off first; to open the other is the person's own press
        case "cloud-forget": forget(); done(state)
        case "cloud-off": on = false; if !leaving { hangUp() }; problem = nil; code = nil; done(state)
        case "cloud-pair": if way == .own { return pairOwn(typed ?? "") { done(self.state) } }; guard way == .host else { return done(state) }; pair(typed ?? "") { done(self.state) }
        case "cloud-code": code = nil; send(["do": "code"]); done(state)
        case "cloud-new-key": code = nil; if up { send(["do": "new-key"]) } else { problem = "連上主機才能換 key。" }; done(state)
        case "cloud-now": done(state) // after `changed`: asking the host here would change it again, without an end
        default: if up { send(["do": "state"]) } else if on, line == nil { if key.current != nil { call() } else if way == .relay { enrol() } }; done(state) // the menu opened: tried now, not at its next turn
        }
    }
    private var state: [String: Any] {
        var out: [String: Any] = ["offered": true, "way": way.rawValue, "ways": Self.ways.map(\.rawValue), "on": on, "paired": key.current != nil || key.unread, "up": up, "ais": ais, "url": url, "leaving": leaving]
        if key.unread { out["problem"] = "現在讀不到這支手機存的配對，不用重新配對。解鎖手機，再打開選單。" } else if undeleted { out["problem"] = "還沒刪掉：連不到中轉站。連上網路，再按一次「刪掉這個連線」。" } else if let problem { out["problem"] = problem }
        if let code, code.until > Date() { out["code"] = code.text; out["lasts"] = Int(code.until.timeIntervalSinceNow) }
        return out
    }

    /// The relay forgets this phone whole; it says so, and only then the phone drops its key (heard): without the key nobody could ask for it again. Off or away from the line it calls for this alone.
    private func forget() {
        guard !leaving else { return }
        undeleted = false; problem = nil; code = nil
        guard key.current != nil else { if key.unread { return }; on = false; hangUp(); dropKey(); ais = []; url = ""; return } // it never had anything there
        leaving = true; toldToForget = false
        let late = DispatchWorkItem { [weak self] in self?.notForgotten() }; patience = late; DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: late)
        if up { tellToForget() } else { again?.cancel(); tries = 0; call() }
    }
    private func tellToForget() { toldToForget = true; send(["do": "forget"]) }
    private func forgotten() { leaving = false; patience?.cancel(); patience = nil }
    private func notForgotten() {
        guard leaving else { return }
        forgotten(); code = nil; ais = []; url = ""
        // One's own relay may be gone with its computer: this phone lets go of it, and says where the rest is.
        if way == .own { hangUp(); dropKey(); problem = "這支手機忘掉了，但連不到你的電腦。電腦上的要在那裡的頁面刪掉。" } else { undeleted = true; if !on { hangUp() } }
        changed()
    }
    private func dropKey() { key.forget(); if way == .own { UserDefaults.standard.removeObject(forKey: Self.ownAt) } }

    private func request(_ path: String, _ scheme: String = "http") -> URLRequest {
        var request = URLRequest(url: URL(string: scheme + Self.base(way) + path)!); request.timeoutInterval = 20
        if way != .relay { request.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning") }; return request
    }
    private func pair(_ typed: String, _ done: @escaping () -> Void) {
        var asked = request("/api/remote/pair"); asked.httpMethod = "POST"; asked.setValue("application/json", forHTTPHeaderField: "Content-Type")
        asked.httpBody = try? JSONSerialization.data(withJSONObject: ["code": String(typed.prefix(16))])
        session.dataTask(with: asked) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode, key = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }?["key"] as? String
            if status == 200, let key { CloudKey.host.keep(key); self.problem = nil; self.tries = 0; self.hangUp(); self.call() }
            else { self.problem = status == 403 ? "配對碼不對，或過期了。配對碼是 Mac 產生的，不是登入碼；請在 Mac 上再產生一個。" : status == 429 ? "試太多次了，一小時後再試。" : status == 404 ? "主機沒有開這個功能。" : "連不到主機。" }
            done()
        }.resume()
    }

    /// 「https://… ABCD-EFGH-JKLM」, as the computer shows it.
    private func pairOwn(_ typed: String, _ done: @escaping () -> Void) {
        var tests = false
        #if targetEnvironment(simulator)
        tests = true
        #endif
        let read: (place: OwnRelay.Place, code: String)
        do { read = try OwnRelay.read(typed, tests: tests) } catch {
            switch error as? OwnRelay.Wrong { case .https?: problem = "網址要是 https 開頭的。"; case .public?: problem = "這是家裡的網址，雲端的 AI 連不到。請貼電腦上顯示的那一個。"; case .code?: problem = "配對碼是 12 個字，接在網址後面。請把電腦上顯示的整串貼上。"; default: problem = "看不懂這個網址，請把電腦上顯示的整串貼上。" }
            return done()
        }
        if read.place.odd, odd != read.place.origin { odd = read.place.origin; problem = "網址裡有看起來像別的字的字：\(read.place.host)。確定是你電腦上顯示的，就再按一次「連上」。"; return done() }
        OwnRelay.pair(read.place, read.code, name: UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone", session: session) { key, why in
            guard self.way == .own else { return done() }
            if let key { self.hangUp(); UserDefaults.standard.set(read.place.origin, forKey: Self.ownAt); self.key.keep(key); self.odd = nil; self.problem = nil; self.tries = 0; self.call() } else { self.problem = why }
            done()
        }
    }
    /// The relay gives this copy of the app a key of its own: nothing to type, no account.
    private func enrol() {
        guard !enrolling, key.current == nil, !key.unread else { return }; enrolling = true
        var asked = request("/api/remote/enrol"); asked.httpMethod = "POST"; asked.setValue("application/json", forHTTPHeaderField: "Content-Type")
        asked.httpBody = try? JSONSerialization.data(withJSONObject: ["name": UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"].merging(Self.invite.map { ["invite": $0] } ?? [:]) { $1 })
        session.dataTask(with: asked) { data, response, _ in
            self.enrolling = false; guard self.way == .relay, self.on else { return }
            let status = (response as? HTTPURLResponse)?.statusCode, said = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
            if status == 200, let given = said?["key"] as? String, given.range(of: #"^[\w-]{22}\.[\w-]{43}$"#, options: .regularExpression) != nil, said?["url"] as? String == self.mcp { self.key.keep(given); self.problem = nil; self.tries = 0; self.call() }
            else { self.problem = status == 403 ? "現在不收新的連線，晚一點再試。" : status == 429 ? "試太多次了，一小時後再試。" : "連不到中轉站，請看網路，再打開一次。"; self.on = false }
            self.changed()
        }.resume()
    }
    /// The address for the AI. The relay says it too; another one is not taken.
    private var mcp: String { "http" + Self.base(way) + "/mcp" }

    // MARK: the line

    private func call() {
        guard on || leaving, let key = key.current, UIApplication.shared.applicationState != .background else { return }
        again?.cancel(); drop()
        var asked = request("/api/remote/phone", "ws"); asked.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        let line = session.webSocketTask(with: asked); line.maximumMessageSize = Self.most; self.line = line
        line.resume(); listen(line)
        heardAt = ProcessInfo.processInfo.systemUptime; let relay = relays
        pinging = Timer.scheduledTimer(withTimeInterval: 25, repeats: true) { [weak self, weak line] _ in
            guard let self, let line, self.line === line else { return }
            if relay { // the relay answers the word 「ping」 without waking up; a minute without a word: the line is dead
                if ProcessInfo.processInfo.systemUptime - self.heardAt > 60 { return self.gone(line) }
                line.send(.string("ping")) { error in DispatchQueue.main.async { if error != nil, self.line === line { self.gone(line) } } }
            } else { line.sendPing { error in DispatchQueue.main.async { if error != nil, self.line === line { self.gone(line) } } } }
        }
    }
    private func listen(_ line: URLSessionWebSocketTask) {
        line.receive { [weak self] result in DispatchQueue.main.async {
            guard let self, self.line === line else { return }
            guard case .success(let message) = result else { return self.gone(line) }
            self.heardAt = ProcessInfo.processInfo.systemUptime; var data = Data(); switch message { case .string(let text): data = Data(text.utf8); case .data(let bytes): data = bytes; @unknown default: break }
            if let said = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { self.heard(said, line) }
            self.listen(line)
        } }
    }
    private func heard(_ said: [String: Any], _ line: URLSessionWebSocketTask) {
        if let why = said["refused"] as? String { // not called again: two phones with one key took the line from each other for ever (#2808)
            let asked = leaving; forgotten(); hangUp(); code = nil; ais = []
            if why == "moved" { on = false; problem = "另一支手機接手了，這裡關掉了。" } else { if asked { url = ""; dropKey() } else { key.forget() }; problem = said["forgotten"] != nil || asked ? nil : lost; if relays { on = false } }
            return changed()
        }
        up = true; tries = 0; problem = nil; if leaving, !toldToForget { tellToForget() }
        if let id = said["id"] as? String { return answer(id, said, line) }
        if let key = said["key"] as? String { self.key.keep(key); if self.key.current == key { send(["do": "has-key"], on: line) } } // kept, and only then the old one may end
        if let text = said["code"] as? String { code = (text, Date().addingTimeInterval((said["lasts"] as? NSNumber)?.doubleValue ?? 300)) }
        if let state = said["state"] as? [String: Any] { if let now = (state["now"] as? NSNumber)?.doubleValue { theirs = (now, ProcessInfo.processInfo.systemUptime) }; ais = state["ais"] as? [String] ?? []; url = state["url"] as? String ?? ""; if relays, url != mcp { on = false; hangUp(); url = ""; problem = "中轉站的網址不對，已經關掉。"; return changed() } }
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
        guard !leaving else { return no("The person is deleting this connection.") }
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
        if status == 401 { let asked = leaving; forgotten(); if asked { dropKey() } else { key.forget() }; problem = asked ? nil : lost; /* unknown there: nothing of it is left */ if relays { on = false }; return changed() }
        toldToForget = false; problem = relays ? "中轉站連不到，會自己再試。" : status == 404 ? "主機沒有開這個功能。" : "主機連不到，會自己再試。"; changed()
        guard on || leaving, UIApplication.shared.applicationState != .background else { return }
        let next = DispatchWorkItem { [weak self] in self?.call() }; again = next
        DispatchQueue.main.asyncAfter(deadline: .now() + [1, 2, 5, 10, 30][min(tries, 4)], execute: next); tries += 1
    }
    private var lost: String { way == .own ? "這個連線不能用了，要再貼一次電腦上顯示的網址和配對碼。" : way == .relay ? "這個連線不能用了。再打開一次，會給一把新的 key，AI 要重新登入。" : "這支手機的配對取消了，要再配對一次。" }
    private func drop() { pinging?.invalidate(); pinging = nil; let was = line; line = nil; up = false; was?.cancel(with: .goingAway, reason: nil) }
    private func hangUp() { again?.cancel(); again = nil; drop() }
}

/// The phone's key for one address, in this phone's keychain only (as RemoteKey).
final class CloudKey {
    static let host = CloudKey("key"), relay = CloudKey("relay at " + CloudLink.base(.relay)) /* a key goes to the address that gave it and to no other */, invite = CloudKey("relay-invite")
    /// One's own relay's, by its address.
    static func at(_ base: String) -> CloudKey { if let had = others[base] { return had }; let made = CloudKey("relay at " + base); others[base] = made; return made }
    private static var others: [String: CloudKey] = [:]
    private let item: [String: Any]; private var kept: String?
    private init(_ account: String) { item = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "yoga2.cloud", kSecAttrAccount as String: account] }
    /// There may be a key, but the keychain does not give it now (the phone is locked): not the same as never paired, and asked to pair again the phone would be a new one.
    private(set) var unread = false
    var current: String? {
        if let kept { unread = false; return kept }
        var found: CFTypeRef?
        let got = SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &found); unread = got == errSecInteractionNotAllowed // only this: any other answer was taken for a locked phone too, and one never paired was told not to pair
        if got == errSecSuccess, let data = found as? Data, !data.isEmpty { kept = String(decoding: data, as: UTF8.self) }
        return kept
    }
    func keep(_ key: String) {
        SecItemDelete(item as CFDictionary); kept = key
        SecItemAdd(item.merging([kSecValueData as String: Data(key.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]) { $1 } as CFDictionary, nil)
    }
    func forget() { SecItemDelete(item as CFDictionary); kept = nil }
}
#endif
