import CryptoKit
import Foundation

/// A relay the person installed on a computer of their own (issue 2808; the protocol: MCPTunnelKit docs/PROTOCOL.md, 1). Its page shows an address and a pairing code of twelve
/// letters. The code is never sent: each side proves that it knows it, the relay first, and an address that does not is told nothing more.
enum OwnRelay {
    struct Place: Equatable { let origin: String, host: String, /** Letters that look like others may be in it (xn--): it is shown as it is, and asked once more. */ odd: Bool }
    enum Wrong: String, Error { case address, https, `public`, code, notYours }

    /// What was typed or pasted: 「https://… ABCD-EFGH-JKLM」. Looked at before anything is sent: https and a public name, nothing else. tests: also http://127.0.0.1:<port>, in the simulator.
    static func read(_ words: String, tests: Bool = false) throws -> (place: Place, code: String) {
        let parts = words.split(whereSeparator: \.isWhitespace).map(String.init)
        guard let first = parts.first else { throw Wrong.address }
        let code = parts.dropFirst().joined().replacingOccurrences(of: "-", with: "").uppercased()
        let place = try check(first, tests: tests)
        guard code.range(of: "^[A-HJKMNP-Z2-9]{12}$", options: .regularExpression) != nil else { throw Wrong.code }
        return (place, code)
    }
    static func check(_ typed: String, tests: Bool = false) throws -> Place {
        let bare = typed.range(of: #"^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+/?$"#, options: .regularExpression) != nil
        guard let at = URLComponents(string: bare ? "https://" + typed : typed), let scheme = at.scheme?.lowercased(), let name = at.encodedHost?.lowercased() /* host would show xn-- as the letters it stands for */ else { throw Wrong.address }
        let port = at.port.map { ":\($0)" } ?? "", clean = at.user == nil && at.password == nil && at.query == nil && at.fragment == nil && ["", "/", "/mcp"].contains(at.path)
        if tests, scheme == "http", name == "127.0.0.1", !port.isEmpty, clean { return Place(origin: "http://127.0.0.1" + port, host: name + port, odd: false) }
        guard scheme == "https" else { throw Wrong.https }
        guard clean else { throw Wrong.address }
        // An AI in the cloud has to reach it too: no number, no name of a home network.
        guard name.range(of: "^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z][a-z0-9-]*[a-z0-9]$", options: .regularExpression) != nil,
              name.range(of: "(^|\\.)(localhost|local|internal|lan|home|arpa|test|invalid|example)$", options: .regularExpression) == nil else { throw Wrong.public }
        let shown = name + (port == ":443" ? "" : port)
        return Place(origin: "https://" + shown, host: shown, odd: name.contains("xn--"))
    }

    static func nonce() -> String { base64url(Data(SymmetricKey(size: .bits256).withUnsafeBytes { Array($0) })) }
    /// who: 'relay' shows it first, then 'device'. The address is in it: passed on to the real relay by somebody between, it is no proof.
    static func proof(_ who: String, code: String, origin: String, _ first: String, _ second: String) -> String {
        base64url(Data(HMAC<SHA256>.authenticationCode(for: Data("\(who)\n\(origin)\n\(first)\n\(second)".utf8), using: SymmetricKey(data: Data(code.utf8)))))
    }
    static func shows(_ given: String, _ code: String, _ origin: String, _ first: String, _ second: String) -> Bool {
        let mine = Array(proof("relay", code: code, origin: origin, first, second).utf8), theirs = Array(given.utf8)
        return mine.count == theirs.count && zip(mine, theirs).reduce(0) { $0 | ($1.0 ^ $1.1) } == 0
    }
    static func isNonce(_ text: String) -> Bool { text.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil }
    static func isKey(_ text: String) -> Bool { text.range(of: "^[A-Za-z0-9_-]{22}\\.[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil }
    private static func base64url(_ data: Data) -> String { data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }

    /// The four steps. done: the key and nil, or nil and why not, in words. Follows no other address it is sent to.
    static func pair(_ place: Place, _ code: String, name: String, session: URLSession, _ done: @escaping (String?, String?) -> Void) {
        func post(_ path: String, _ body: [String: String], _ then: @escaping (Int, [String: Any]) -> Void) {
            var asked = URLRequest(url: URL(string: place.origin + path)!); asked.timeoutInterval = 15; asked.httpMethod = "POST"; asked.setValue("application/json", forHTTPHeaderField: "Content-Type")
            if place.host.range(of: "\\.ngrok(-free)?\\.(app|dev)$", options: .regularExpression) != nil { asked.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning") }
            asked.httpBody = try? JSONSerialization.data(withJSONObject: body)
            let task = session.dataTask(with: asked) { data, response, _ in
                then((response as? HTTPURLResponse)?.statusCode ?? 0, data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:])
            }
            task.delegate = Stay.one; task.resume()
        }
        let first = nonce()
        post("/api/remote/pair/hello", ["nonce": first]) { status, said in
            guard status == 200, let second = said["nonce"] as? String, isNonce(second), let given = said["proof"] as? String else {
                return done(nil, status == 409 ? "那台電腦現在沒有在等配對。請在電腦上按「顯示配對碼」，再貼一次。" : status == 429 ? "試太多次了，一小時後再試。" : status == 0 ? "連不到這個網址，請看網路和電腦上的程式。" : "這個網址不是中轉站。") }
            guard shows(given, code, place.origin, first, second) else { return done(nil, "這不是你那台電腦，已經停下來，什麼都沒有給它。請照電腦上顯示的再貼一次。") }
            post("/api/remote/pair", ["nonce": second, "proof": proof("device", code: code, origin: place.origin, first, second), "name": name]) { status, said in
                guard status == 200, let key = said["key"] as? String, isKey(key), said["url"] as? String == place.origin + "/mcp" else {
                    return done(nil, status == 403 ? "配對碼不對，或過期了。請在電腦上再產生一個。" : "沒有配對成，請再試一次。") }
                done(key, nil)
            }
        }
    }
    private final class Stay: NSObject, URLSessionTaskDelegate {
        static let one = Stay()
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
    }
}
