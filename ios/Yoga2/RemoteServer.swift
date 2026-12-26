import Foundation
import Network
import Security
#if os(iOS)
import UIKit
#endif
import WebKit

/// 「讓 AI 操作」 (issue 2271, docs/REMOTE.md): a small HTTPS server on the phone's Wi-Fi, with a certificate the phone makes itself (PhoneCertificate.swift), for an AI the person gives the key to. Off until the person
/// turns it on in the menu. This side has the switch, the key, the Wi-Fi rule (RemoteGuard) and the sending; what a request means is the
/// page's (src/flow/remote-http.js, REST and MCP). A phone listens only while the app is in front.
/// The Mac app is built from this file too (issue 2783). What a Mac does otherwise: it has two places to be called at (mac/Yoga2/RemotePlace.swift), itself for an AI on the
/// same Mac and its address on the network for others; the key and the certificates are kept by mac/Yoga2/RemoteKeys.swift; and it goes on answering while another
/// window is in front (awake, below).
final class RemoteServer: NSObject, WKScriptMessageHandlerWithReply {
    static let handlerName = "yoga2Remote"
    private static let ports: [UInt16] = [47200, 47201, 47202, 47203], wish = "remote.on.agreed-2" // a new name with new words: on before them is off now
    private static let together = 8, longest = 30.0 // connections at once; seconds for one
    weak var webView: WKWebView?
    /// The line to the owner's host, for an AI in the cloud (issue 2297): the menu asks both over this one bridge.
    private let cloud = CloudLink()
    /// The page's own address: only it may ask for the switch and the key.
    var isPage: (WKFrameInfo) -> Bool = { _ in false }
    private let queue = DispatchQueue(label: "yoga2.remote")
    private var listeners: [String: NWListener] = [:], open = 0, live: [ObjectIdentifier: NWConnection] = [:]          // on `queue`; by the address each is for
    private var ports: [String: UInt16] = [:], problem: String?, stops = 0, front: [NSObjectProtocol] = []   // on the main queue; where it is open: address → port
    private var waiting: [() -> Void] = []                                          // who asked while it was being opened
    private let paths = NWPathMonitor()                                              // the Wi-Fi may give another address
    private var on: Bool { get { UserDefaults.standard.bool(forKey: Self.wish) } set { UserDefaults.standard.set(newValue, forKey: Self.wish) } }

    func watch(_ view: WKWebView) {
        webView = view; cloud.webView = view
        cloud.changed = { [weak view] in view?.evaluateJavaScript("window.dispatchEvent(new Event('app-cloud'))", completionHandler: nil) }; cloud.front()
        #if os(iOS)
        let center = NotificationCenter.default
        front = [center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in self?.cloud.front(); guard let self, self.on, self.moved else { return }; self.start { } },
                 center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.cloud.back(); self?.stop() }]
        #endif
        paths.pathUpdateHandler = { [weak self] _ in guard let self, self.on, self.moved, Self.heard else { return }; self.start { } }
        paths.start(queue: .main)
        if on { start { } }
    }
    deinit { front.forEach(NotificationCenter.default.removeObserver); paths.cancel(); listeners.values.forEach { $0.cancel() } }
    /// May it listen now? A phone: with the app in front only. A computer: as long as the app is open, since the person is then in their AI's window.
    private static var heard: Bool {
        #if os(iOS)
        return UIApplication.shared.applicationState == .active
        #else
        return true
        #endif
    }
    #if os(macOS)
    private var held: NSObjectProtocol?, before: WKPreferences.InactiveSchedulingPolicy?
    /// While it is on, macOS does not slow the app down behind other windows (App Nap), nor WebKit the page: an AI's request would wait. The Mac itself may sleep.
    private func awake(_ on: Bool) {
        if let page = webView?.configuration.preferences {
            if on, before == nil { before = page.inactiveSchedulingPolicy; page.inactiveSchedulingPolicy = .none }
            if !on, let was = before { page.inactiveSchedulingPolicy = was; before = nil }
        }
        if on, held == nil { held = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "An AI may work the app") }
        if !on, let was = held { ProcessInfo.processInfo.endActivity(was); held = nil }
    }
    #endif
    /// Not open yet, or another address since: the certificate says the old one.
    private var moved: Bool { Set(Self.places().map(\.text)) != Set(ports.keys) || ports.isEmpty }

    // The page's menu: look, on, off, new-key → { on, address, network, key, certificate, problem }. network: a Mac's address for the other machines of its network.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, isPage(message.frameInfo), let asked = message.body as? [String: Any], let what = asked["do"] as? String else { return replyHandler(nil, "refused") }
        if what.hasPrefix("cloud-") { return cloud.ask(what, asked["typed"] as? String) { replyHandler($0, nil) } }
        let answer = { replyHandler(self.state, nil) }
        switch what {
        case "on": guard asked["typed"] as? String == RemoteGuard.agreed else { return answer() }; on = true; start(answer)
        case "off": on = false; problem = nil; stop(); answer()
        case "new-key": RemoteKey.forget(); answer()
        default: if on, moved { start(answer) } else { answer() }
        }
    }
    private var state: [String: Any] {
        guard on else { return ["on": false] }
        let places = Self.places(); guard let first = places.first else { return ["on": true, "address": "", "key": RemoteKey.current, "problem": "手機沒有連上 Wi-Fi，AI 連不進來。連上和 AI 同一個 Wi-Fi，再打開選單，就會有位置。"] }
        guard let port = ports[first.text] else { return ["on": true, "address": "", "key": RemoteKey.current, "problem": problem ?? "還沒開好，等一下再看。"] }
        var now: [String: Any] = ["on": true, "address": "https://\(first.text):\(port)", "key": RemoteKey.current, "certificate": RemoteCertificate.authorityPEM]
        if let other = places.dropFirst().first, let port = ports[other.text] { now["network"] = "https://\(other.text):\(port)" }
        return now
    }

    // MARK: listening

    /// Opened once however many ask meanwhile; each is told when it is. A place where it is open already stays as it is: an AI there is not cut because the Wi-Fi changed.
    private func start(_ done: @escaping () -> Void) {
        waiting.append(done); guard waiting.count == 1 else { return }
        let places = Self.places()
        guard !places.isEmpty else { return stop() } // no address, no certificate; the Wi-Fi back, it opens (paths)
        #if os(macOS)
        awake(true)
        #endif
        let gone = ports.keys.filter { text in !places.contains { $0.text == text } }
        gone.forEach { ports[$0] = nil }; queue.async { gone.forEach { self.shut($0) } }
        let all = DispatchGroup(), begun = stops; problem = nil // stopped meanwhile: what comes then is nobody's
        for net in places where ports[net.text] == nil {
            guard let identity = RemoteCertificate.identity(for: net.address) else { problem = "做不出這條連線的憑證，請重新開啟 App 再試。"; continue }
            all.enter(); listen(at: net, identity) { port in
                if self.stops == begun { self.ports[net.text] = port; if port == nil { self.problem = "打不開，請重新開啟 App 再試。" } }
                all.leave()
            }
        }
        all.notify(queue: .main) { if self.stops == begun { self.answerAll() } }
    }

    /// On the first free one of the ports. `opened` is called once, on the main queue: the port, or nil.
    private func listen(at net: RemoteGuard.Net, _ identity: sec_identity_t, _ opened: @escaping (UInt16?) -> Void) {
        let secure = NWProtocolTLS.Options()
        sec_protocol_options_set_local_identity(secure.securityProtocolOptions, identity)
        sec_protocol_options_set_min_tls_protocol_version(secure.securityProtocolOptions, .TLSv12)
        var left = Self.ports, told = false
        let end = { (port: UInt16?) in if told { return }; told = true; DispatchQueue.main.async { opened(port) } }
        func next() {
            guard let port = left.first, let at = NWEndpoint.Port(rawValue: port) else { return end(nil) }
            left.removeFirst()
            let parameters = NWParameters(tls: secure); parameters.allowLocalEndpointReuse = true
            (parameters.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options)?.version = .v4
            #if os(macOS)
            // At that one address only: a computer has others (a VPN's, a virtual machine's), and at 127.0.0.1 the Mac's firewall has nothing to ask.
            guard let mine = IPv4Address(Data(net.address)) else { return end(nil) }
            parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(mine), port: at)
            let made = try? NWListener(using: parameters)
            #else
            let made = try? NWListener(using: parameters, on: at)
            #endif
            guard let listener = made else { return next() }
            listener.newConnectionHandler = { [weak self] in self?.take($0, port) }
            listener.stateUpdateHandler = { [weak self, weak listener] state in
                guard let self, let listener, self.listeners[net.text] === listener else { return }
                switch state {
                case .ready: end(port)
                case .failed, .waiting: self.shut(net.text); if told { DispatchQueue.main.async { self.ports[net.text] = nil } } else { next() }
                default: break
                }
            }
            shut(net.text); listeners[net.text] = listener
            listener.start(queue: queue)
        }
        queue.async(execute: next)
    }
    private func shut(_ text: String) { let one = listeners.removeValue(forKey: text); one?.stateUpdateHandler = nil; one?.cancel() }
    private func answerAll() { let all = waiting; waiting = []; all.forEach { $0() } }
    private func stop() {
        #if os(macOS)
        if !on { awake(false) }
        #endif
        stops += 1; ports = [:]; answerAll(); queue.async { self.listeners.keys.forEach { self.shut($0) }; self.live.values.forEach { $0.cancel() } } // the one being answered too (issue 2411)
    }

    // MARK: one connection, one request

    private func take(_ connection: NWConnection, _ port: UInt16) {
        guard open < Self.together else { return connection.cancel() }
        open += 1; live[ObjectIdentifier(connection)] = connection; var closed = false
        connection.stateUpdateHandler = { [weak self, weak connection] state in
            guard let self, let connection else { return }
            switch state {
            case .ready:
                let local = Self.bytes(connection.currentPath?.localEndpoint), peer = Self.bytes(connection.currentPath?.remoteEndpoint ?? connection.endpoint)
                guard let net = Self.places().first(where: { net in RemoteGuard.onWiFi(net, local: local, peer: peer) }) else { return connection.cancel() }
                self.receive(connection, host: "\(net.text):\(port)", Data())
            case .failed: connection.cancel()
            case .cancelled: if !closed { closed = true; self.open -= 1; self.live[ObjectIdentifier(connection)] = nil }
            default: break
            }
        }
        connection.start(queue: queue)
        queue.asyncAfter(deadline: .now() + Self.longest) { [weak connection] in connection?.cancel() }
    }

    private func receive(_ connection: NWConnection, host: String, _ had: Data, _ known: (RemoteGuard.Request, Int)? = nil) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, error in
            guard let self, error == nil else { return connection.cancel() }
            let all = had + (data ?? Data()); var known = known
            if known == nil, let end = all.range(of: Data("\r\n\r\n".utf8)) {
                switch RemoteGuard.read(String(decoding: all[..<end.lowerBound], as: UTF8.self)) {
                case .failure(let refusal): return self.refuse(connection, refusal)
                case .success(let request):
                    // The key before the body: whoever has none is not listened to.
                    if let refusal = RemoteGuard.refuses(request, host: host, key: RemoteKey.current) { return self.refuse(connection, refusal) }
                    known = (request, end.upperBound)
                }
            }
            if let (request, start) = known {
                if all.count - start >= request.length { return self.ask(connection, request, String(decoding: all[start..<(start + request.length)], as: UTF8.self)) }
            } else if all.count > RemoteGuard.headMost { return self.refuse(connection, .init(status: 431, words: "too much")) }
            if done { return connection.cancel() }
            self.receive(connection, host: host, all, known)
        }
    }

    private func refuse(_ connection: NWConnection, _ refusal: RemoteGuard.Refusal) {
        let body = (try? JSONSerialization.data(withJSONObject: ["ok": false, "error": refusal.words])) ?? Data()
        send(connection, refusal.status, "application/json; charset=utf-8", body, refusal.status == 401 ? ["WWW-Authenticate": "Bearer"] : [:])
    }

    /// The page answers (window.__yoga2Remote, src/flow/remote.js). A page that loads or does not know it yet: 503, ask again.
    private func ask(_ connection: NWConnection, _ request: RemoteGuard.Request, _ body: String) {
        var headers = request.headers; headers["authorization"] = nil // the page has no need of the key
        let asked: [String: Any] = ["method": request.method, "path": request.path, "headers": headers, "body": body]
        DispatchQueue.main.async { [weak self] in
            let busy = { self?.queue.async { self?.refuse(connection, .init(status: 503, words: "the app is loading; ask again in a few seconds")) } }
            guard let self, self.on, let page = self.webView else { return connection.cancel() }
            page.callAsyncJavaScript("return window.__yoga2Remote ? await window.__yoga2Remote.handle(request) : null", arguments: ["request": asked], in: nil, in: .page) { result in
                guard case .success(let value) = result, let answer = value as? [String: Any], let status = (answer["status"] as? NSNumber)?.intValue, let text = answer["body"] as? String else { busy(); return }
                let data = (answer["base64"] as? Bool) == true ? Data(base64Encoded: text) ?? Data() : Data(text.utf8)
                self.queue.async { self.send(connection, status, answer["type"] as? String ?? "text/plain", data, answer["headers"] as? [String: String] ?? [:]) }
            }
        }
    }

    private func send(_ connection: NWConnection, _ status: Int, _ type: String, _ body: Data, _ more: [String: String] = [:]) {
        let words = HTTPURLResponse.localizedString(forStatusCode: status)
        var head = "HTTP/1.1 \(status) \(words)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n"
        for (name, value) in more { head += "\(name): \(value)\r\n" }
        connection.send(content: Data((head + "\r\n").utf8) + body, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in connection.cancel() })
    }

    // MARK: where

    private static func bytes(_ endpoint: NWEndpoint?) -> [UInt8] { if case .hostPort(host: .ipv4(let address), port: _)? = endpoint { return [UInt8](address.rawValue) }; return [] }

    #if os(iOS)
    static func places() -> [RemoteGuard.Net] { wifi().map { [$0] } ?? [] }
    /// The Wi-Fi's IPv4 address (en0 on an iPhone and an iPad). In the simulator the Mac's own loopback stands for it: the Mac's firewall holds
    /// whatever comes to a new program on its Wi-Fi address.
    static func wifi() -> RemoteGuard.Net? {
        var first: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&first) == 0 else { return nil }
        defer { freeifaddrs(first) }
        let four = { (at: UnsafeMutablePointer<sockaddr>) in at.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { withUnsafeBytes(of: $0.pointee.sin_addr) { [UInt8]($0) } } }
        for one in sequence(first: first, next: { $0?.pointee.ifa_next }) {
            guard let it = one?.pointee, let address = it.ifa_addr, let mask = it.ifa_netmask, address.pointee.sa_family == UInt8(AF_INET), it.ifa_flags & UInt32(IFF_UP | IFF_RUNNING) == UInt32(IFF_UP | IFF_RUNNING) else { continue }
            let name = String(cString: it.ifa_name)
            #if targetEnvironment(simulator)
            let right = name == "lo0"
            #else
            let right = name == "en0"
            #endif
            if right { return RemoteGuard.Net(address: four(address), mask: four(mask)) }
        }
        return nil
    }
    #else
    static func places() -> [RemoteGuard.Net] { RemotePlace.now() }
    #endif
}

#if os(iOS)
/// The key, in this phone's keychain only: not in a backup for another phone, not in a file, never in a log.
enum RemoteKey {
    private static let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "yoga2.remote", kSecAttrAccount as String: "key"]
    private static let lock = NSLock()
    private static var kept: String?
    static var current: String {
        lock.lock(); defer { lock.unlock() }
        if let kept { return kept }
        var found: CFTypeRef?
        if SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &found) == errSecSuccess, let data = found as? Data, data.count == 26 { kept = String(decoding: data, as: UTF8.self); return kept! }
        let key = RemoteGuard.newKey()
        SecItemDelete(item as CFDictionary)
        SecItemAdd(item.merging([kSecValueData as String: Data(key.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]) { $1 } as CFDictionary, nil)
        kept = key; return key
    }
    /// The next one asked for is new.
    static func forget() { lock.lock(); kept = nil; SecItemDelete(item as CFDictionary); lock.unlock() }
}

/// The certificates of PhoneCertificate, with their keys in this phone's keychain only: they cannot leave it, nor go into a backup for another phone.
/// The authority is made once and kept, so the computer trusts once; the server's own is made again when the address changes or its year is nearly over.
enum RemoteCertificate {
    private static let called = "Yoga 3D City phone", authorityTag = "yoga2.remote.authority", serverTag = "yoga2.remote.server"
    private static let access = kSecAttrAccessibleWhenUnlockedThisDeviceOnly

    private static func key(_ tag: String) -> SecKey? {
        let query: [String: Any] = [kSecClass as String: kSecClassKey, kSecAttrApplicationTag as String: Data(tag.utf8), kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecReturnRef as String: true]
        var found: CFTypeRef?
        if SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let found { return (found as! SecKey) }
        let new: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits as String: 256,
                                  kSecPrivateKeyAttrs as String: [kSecAttrIsPermanent as String: true, kSecAttrApplicationTag as String: Data(tag.utf8), kSecAttrAccessible as String: access] as [String: Any]]
        return SecKeyCreateRandomKey(new as CFDictionary, nil)
    }
    /// The authority's certificate as it was made, kept beside its key: made anew it would be another one to trust.
    private static let made: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "yoga2.remote", kSecAttrAccount as String: "authority"]
    private static func authority() -> (SecKey, Data)? {
        guard let key = key(authorityTag) else { return nil }
        var found: CFTypeRef?
        if SecItemCopyMatching(made.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &found) == errSecSuccess, let data = found as? Data, let certificate = SecCertificateCreateWithData(nil, data as CFData),
           let its = SecCertificateCopyKey(certificate).flatMap({ SecKeyCopyExternalRepresentation($0, nil) as Data? }), let point = PhoneCertificate.publicBytes(key), [UInt8](its) == point { return (key, data) }
        guard let data = PhoneCertificate.authority(key, called: called) else { return nil }
        SecItemDelete(made as CFDictionary)
        guard SecItemAdd(made.merging([kSecValueData as String: data, kSecAttrAccessible as String: access]) { $1 } as CFDictionary, nil) == errSecSuccess else { return nil }
        return (key, data)
    }
    /// What the computer is told to trust. No secret: it opens nothing.
    static var authorityPEM: String { authority().map { PhoneCertificate.pem($0.1) } ?? "" }

    private static var kept: (address: [UInt8], until: Date, identity: sec_identity_t)?
    /// The server's key and certificate for this address, as the network wants them.
    static func identity(for address: [UInt8]) -> sec_identity_t? {
        if let kept, kept.address == address, kept.until > Date() { return kept.identity }
        guard let (maker, authority) = authority(), let key = key(serverTag), let data = PhoneCertificate.server(key, address: address, authority: maker, called: called),
              let certificate = SecCertificateCreateWithData(nil, data as CFData), let above = SecCertificateCreateWithData(nil, authority as CFData) else { return nil }
        // The key and the certificate together are an identity only by way of the keychain. The one for the address before goes.
        let mine: [String: Any] = [kSecClass as String: kSecClassCertificate, kSecAttrLabel as String: serverTag]
        SecItemDelete(mine as CFDictionary)
        guard SecItemAdd([kSecValueRef as String: certificate, kSecAttrLabel as String: serverTag, kSecAttrAccessible as String: access] as CFDictionary, nil) == errSecSuccess else { return nil }
        var found: CFTypeRef?
        guard SecItemCopyMatching([kSecClass as String: kSecClassIdentity, kSecReturnRef as String: true, kSecMatchLimit as String: kSecMatchLimitAll] as CFDictionary, &found) == errSecSuccess, let all = found as? [SecIdentity] else { return nil }
        for one in all {
            var its: SecCertificate?
            guard SecIdentityCopyCertificate(one, &its) == errSecSuccess, let its, SecCertificateCopyData(its) as Data == data, let identity = sec_identity_create_with_certificates(one, [above] as CFArray) else { continue }
            kept = (address, Date() + (PhoneCertificate.lasts - PhoneCertificate.renewed) * 86400, identity); return identity
        }
        return nil
    }
}
#endif
