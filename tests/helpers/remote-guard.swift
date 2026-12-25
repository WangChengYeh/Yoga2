import Foundation
// tests/remote-native.test.js: the rules asked, one line of JSON.
let key = "abcdefghjkmnpqrstuvwxyz234", host = "192.168.1.5:47200"
func ask(_ more: String, _ first: String = "GET /state HTTP/1.1", _ at: String = host) -> Int {
    switch RemoteGuard.read("\(first)\r\nHost: \(at)\r\n\(more)") {
    case .failure(let r): return r.status
    case .success(let q): return RemoteGuard.refuses(q, host: host, key: key)?.status ?? 200
    }
}
let good = "Authorization: Bearer \(key)"
let net = RemoteGuard.Net(address: [192, 168, 1, 5], mask: [255, 255, 255, 0])
let out: [String: Any] = [
    "in": [ask(good), ask("authorization: bearer \(key)"), ask(good + "\r\nContent-Length: 20", "POST /mcp HTTP/1.1")],
    "key": [ask(""), ask("Authorization: Bearer "), ask("Authorization: Bearer \(key)x"), ask("Authorization: Bearer \(key.dropLast())"), ask("Authorization: \(key)"), ask("X: 1", "GET /state?key=\(key) HTTP/1.1")],
    "page": [ask(good + "\r\nOrigin: http://192.168.1.5:47200"), ask(good + "\r\nOrigin: null"), ask(good, "GET /state HTTP/1.1", "evil.example:47200"), ask(good, "GET /state HTTP/1.1", "192.168.1.5")],
    "bad": [ask(good + "\r\n" + good), ask(good + "\r\nContent-Length: 999999"), ask(good + "\r\nContent-Length: -1"), ask(good + "\r\nTransfer-Encoding: chunked"), ask(good, "GET state HTTP/1.1"), ask(good, "HELLO"), ask("no colon here")],
    "noKey": RemoteGuard.refuses(try! RemoteGuard.read("GET / HTTP/1.1\r\nHost: \(host)\r\nAuthorization: Bearer ").get(), host: host, key: "")?.status ?? 200,
    "wifi": [RemoteGuard.onWiFi(net, local: [192, 168, 1, 5], peer: [192, 168, 1, 77]), RemoteGuard.onWiFi(net, local: [192, 168, 1, 5], peer: [192, 168, 2, 77]), RemoteGuard.onWiFi(net, local: [10, 0, 0, 1], peer: [192, 168, 1, 77]), RemoteGuard.onWiFi(net, local: [], peer: []), RemoteGuard.onWiFi(nil, local: [192, 168, 1, 5], peer: [192, 168, 1, 77])],
    "keys": (0..<200).map { _ in RemoteGuard.newKey() },
]
print(String(decoding: try! JSONSerialization.data(withJSONObject: out), as: UTF8.self))
