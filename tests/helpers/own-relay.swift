import Foundation
let n = String(repeating: "n", count: 43), m = String(repeating: "m", count: 43)
func said(_ words: String, tests: Bool = false) -> String { do { let r = try OwnRelay.read(words, tests: tests); return r.place.origin + " " + r.code + (r.place.odd ? " odd" : "") } catch { return "\(error)" } }
var out: [String: Any] = ["relay": OwnRelay.proof("relay", code: "ABCDEFGHJKMN", origin: "https://a.app", n, m), "device": OwnRelay.proof("device", code: "ABCDEFGHJKMN", origin: "https://a.app", n, m)]
out["shows"] = OwnRelay.shows("T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo", "ABCDEFGHJKMN", "https://a.app", n, m); out["other"] = OwnRelay.shows("T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo", "ABCDEFGHJKMN", "https://b.app", n, m)
out["nonce"] = OwnRelay.isNonce(OwnRelay.nonce()) && OwnRelay.nonce() != OwnRelay.nonce()
let asked = try! JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile()) as! [String: Any]
out["said"] = (asked["words"] as! [String]).map { said($0) }; out["sim"] = said("http://127.0.0.1:47810 ABCD-EFGH-JKMN", tests: true)
if let live = asked["live"] as? [String: String] {
    let wait = DispatchSemaphore(value: 0); let r = try! OwnRelay.read(live["words"]!, tests: true)
    OwnRelay.pair(r.place, live["code"] ?? r.code, name: "test", session: URLSession(configuration: .ephemeral)) { key, why in out["paired"] = key != nil; out["why"] = why ?? ""; wait.signal() }; wait.wait()
}
print(String(decoding: try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]), as: UTF8.self))
