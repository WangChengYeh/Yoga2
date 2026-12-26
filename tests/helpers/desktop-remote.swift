import Foundation
import Security
// tests/desktop-remote.test.js: the Mac's places and what it keeps, one line of JSON. The first argument is a folder of the test's own.
typealias Card = RemotePlace.Card
let mask: [UInt8] = [255, 255, 255, 0]
let wifi = Card(name: "en0", address: [192, 168, 1, 5], mask: mask), cable = Card(name: "en7", address: [192, 168, 1, 6], mask: mask)
let vpn = Card(name: "utun4", address: [10, 8, 0, 2], mask: mask), machine = Card(name: "bridge100", address: [192, 168, 64, 1], mask: mask), virtual = Card(name: "vmnet8", address: [172, 16, 1, 1], mask: mask)
let lone = Card(name: "en5", address: [169, 254, 10, 9], mask: [255, 255, 0, 0]), itself = Card(name: "lo0", address: [127, 0, 0, 1], mask: [255, 0, 0, 0])
func at(_ cards: [Card], _ first: String?) -> String { RemotePlace.choose(cards, first: first)?.text ?? "none" }

RemoteFiles.folder = URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("remote")
let key = RemoteKey.current, pem = RemoteCertificate.authorityPEM
let rights = ["key", "authority.key", "authority.cer"].map { (try? FileManager.default.attributesOfItem(atPath: RemoteFiles.folder.appendingPathComponent($0).path)[.posixPermissions] as? Int) ?? 0 }
let folder = (try? FileManager.default.attributesOfItem(atPath: RemoteFiles.folder.path)[.posixPermissions] as? Int) ?? 0
let made = [[127, 0, 0, 1], [192, 168, 1, 5]].map { RemoteCertificate.identity(for: $0) != nil }
let kept = String(decoding: RemoteFiles.read("key") ?? Data(), as: UTF8.self)
if CommandLine.arguments.count < 3 { RemoteKey.forget() } // the first run: another key from now on
let out: [String: Any] = [
    "cards": [at([vpn, machine, cable, wifi, itself], "en0"), at([wifi, cable], "en7"), at([vpn, wifi, cable], "utun4"), at([cable, wifi], nil), at([vpn, machine, virtual, lone, itself], "utun4"), at([], nil)],
    "now": RemotePlace.now().first?.text ?? "", "key": key, "kept": kept, "next": RemoteKey.current, "pem": pem, "rights": rights, "folder": folder, "made": made,
    "backup": (try? RemoteFiles.folder.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup) ?? false,
]
print(String(decoding: try! JSONSerialization.data(withJSONObject: out), as: UTF8.self))
