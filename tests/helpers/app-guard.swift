// Run by tests/app-guard.test.js with the apps' own AppGuard.swift and LocalServer.swift. main.swift: prints one JSON line.
import Foundation
let args = CommandLine.arguments, site = URL(string: "http://127.0.0.1:47123/")!
var out: [String: Any] = [:]
out["stays"] = ["http://127.0.0.1:47123/a.js", "about:blank", "blob:http://127.0.0.1:47123/1", "data:text/plain,a", "http://127.0.0.1:47124/", "https://e.test/", "file:///etc/hosts", "tel:1", "https://127.0.0.1:47123/"].map { AppGuard.stays(URL(string: $0)!, site: site) }
out["browser"] = ["https://e.test/", "HTTP://e.test/", "tel:1", "file:///a", "x-other://a"].map { AppGuard.forBrowser(URL(string: $0)!) }
out["names"] = ["a.litertlm", "../a.litertlm", "a/b.litertlm", "..\\a.litertlm", ".litertlm", ".a.litertlm", "a.txt", "a\0.litertlm"].map { AppGuard.safeName($0) }
let list = AppGuard.models(try? Data(contentsOf: URL(fileURLWithPath: args[1])))
out["list"] = list.mapValues { "\($0.url.absoluteString) \($0.bytes) \($0.sha256)" }
let bad = #"{"native":[{"files":[{"file":"../a.litertlm","url":"https://e.test/a","bytes":1,"sha256":"\#(String(repeating: "a", count: 64))"},{"file":"b.litertlm","url":"http://e.test/a","bytes":1,"sha256":"\#(String(repeating: "a", count: 64))"},{"file":"c.litertlm","url":"https://e.test/a","bytes":1,"sha256":""}]}]}"#
out["badList"] = AppGuard.models(Data(bad.utf8)).count
let server = LocalServer(root: URL(fileURLWithPath: args[2]))
server.start(ports: (0..<20).map { UInt16(48200 + Int(ProcessInfo.processInfo.processIdentifier) % 1000 + $0) }) { url in
    guard let url else { print("{}"); exit(1) }
    server.check { answers in
        out["port"] = url.port!; out["answers"] = answers
        print(String(decoding: try! JSONSerialization.data(withJSONObject: out), as: UTF8.self)); fflush(stdout)
    }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { exit(0) }
RunLoop.main.run()
