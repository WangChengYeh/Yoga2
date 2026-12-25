import Foundation

/// Who may work the app over the Wi-Fi (issue 2271, docs/REMOTE.md): one set of rules, asked for every request before the page hears of it.
/// Only Foundation here, so the unit test builds and runs it as it is (tests/remote-native.test.js).
enum RemoteGuard {
    /// What the page sends once the person has read that everything goes to an outside AI and agreed (src/devices/platform/ai-consent.js).
    static let agreed = "agreed-2"
    static let headMost = 16 << 10, bodyMost = 64 << 10

    struct Request { let method: String, path: String, headers: [String: String], length: Int }
    struct Refusal: Error, Equatable { let status: Int, words: String }

    /// The request's first lines (up to the empty one) as a request, or why not.
    static func read(_ head: String) -> Result<Request, Refusal> {
        let lines = head.components(separatedBy: "\r\n"), first = lines[0].components(separatedBy: " ")
        guard first.count == 3, first[2].hasPrefix("HTTP/1."), first[1].hasPrefix("/") else { return .failure(Refusal(status: 400, words: "bad request")) }
        var headers: [String: String] = [:]
        for line in lines.dropFirst() where !line.isEmpty {
            guard let colon = line.firstIndex(of: ":"), colon != line.startIndex, !line.hasPrefix(" "), !line.hasPrefix("\t") else { return .failure(Refusal(status: 400, words: "bad header")) }
            let name = line[..<colon].lowercased(), value = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
            if headers[name] != nil, ["host", "authorization", "origin", "content-length"].contains(name) { return .failure(Refusal(status: 400, words: "header given twice")) }
            headers[name] = value
        }
        if headers["transfer-encoding"] != nil { return .failure(Refusal(status: 411, words: "send Content-Length")) }
        guard let length = Int(headers["content-length"] ?? "0"), length >= 0 else { return .failure(Refusal(status: 400, words: "bad Content-Length")) }
        if length > bodyMost { return .failure(Refusal(status: 413, words: "too much")) }
        return .success(Request(method: first[0], path: first[1], headers: headers, length: length))
    }

    /// nil: let it in. A page in a browser says where it comes from (Origin) and is refused; a name pointed at the phone's address says its own
    /// name in Host; then the key.
    static func refuses(_ request: Request, host: String, key: String) -> Refusal? {
        if request.headers["origin"] != nil { return Refusal(status: 403, words: "not from a web page") }
        if request.headers["host"]?.lowercased() != host { return Refusal(status: 403, words: "wrong Host") }
        let given = request.headers["authorization"] ?? ""
        guard !key.isEmpty, given.lowercased().hasPrefix("bearer "), same(given.dropFirst(7).trimmingCharacters(in: .whitespaces), key) else { return Refusal(status: 401, words: "key needed: Authorization: Bearer <key>") }
        return nil
    }

    /// The whole of both is looked at, however early they differ.
    static func same(_ a: String, _ b: String) -> Bool {
        let a = Array(a.utf8), b = Array(b.utf8)
        var differs = a.count == b.count ? 0 : 1
        for i in b.indices { differs |= Int(b[i] ^ (i < a.count ? a[i] : 0)) }
        return differs == 0
    }

    /// The phone's place on its Wi-Fi: its IPv4 address and the mask of the network.
    struct Net: Equatable { let address: [UInt8], mask: [UInt8]; var text: String { address.map(String.init).joined(separator: ".") } }

    /// Came in on the Wi-Fi's own address, from a machine of the same network. The mobile network, a VPN and another subnet do not.
    static func onWiFi(_ net: Net?, local: [UInt8], peer: [UInt8]) -> Bool {
        guard let net, net.address.count == 4, net.mask.count == 4, peer.count == 4, local == net.address else { return false }
        return zip(zip(net.address, peer), net.mask).allSatisfy { ($0.0 & $1) == ($0.1 & $1) }
    }

    /// 26 letters and digits from the system's own random numbers, about 128 bits; none that look alike.
    static func newKey() -> String { let letters = Array("abcdefghjkmnpqrstuvwxyz23456789"); return String((0..<26).map { _ in letters.randomElement()! }) }
}
