import Foundation

/// What the Mac and iPhone apps let in, one set of rules for both (issues 2083, 2085, 2086): which addresses stay in the app's
/// page, who may ask the app's own server, and which AI model files may be opened and downloaded. No WebKit here, so the unit
/// test builds and runs it as it is (tests/app-guard.test.js).
enum AppGuard {
    /// Does this address stay in the app? The app's own pages (host and port), and what a page makes itself. All else is not loaded.
    static func stays(_ url: URL, site: URL) -> Bool {
        if ["about", "blob", "data"].contains(url.scheme?.lowercased() ?? "") { return true }
        return url.scheme == site.scheme && url.host == site.host && url.port == site.port
    }

    /// An address that a person's press may hand to the browser: web addresses only (issue 680), never another app's scheme.
    static func forBrowser(_ url: URL) -> Bool { ["http", "https"].contains(url.scheme?.lowercased() ?? "") }

    /// Is this request meant for our server? A page elsewhere whose name was pointed at 127.0.0.1 says its own name in Host.
    static func meant(forPort port: UInt16, head: String) -> Bool {
        let hosts = head.components(separatedBy: "\r\n").dropFirst().filter { $0.lowercased().hasPrefix("host:") }
            .map { $0.dropFirst(5).trimmingCharacters(in: .whitespaces).lowercased() }
        return hosts == ["127.0.0.1:\(port)"]
    }

    /// A model file's name: a name only, never a way out of the models folder. As ModelMemory.safeName on Android.
    static func safeName(_ name: String) -> Bool {
        name.hasSuffix(".litertlm") && name.count > 9 && !name.hasPrefix(".") && !name.contains("/") && !name.contains("\\") && !name.contains("\0")
    }

    /// Where and what to download, from the list packed in the app (src/devices/ai/llm-models.json), not from what the page says.
    struct Model: Equatable { let url: URL, bytes: Int64, sha256: String }
    static func models(_ list: Data?) -> [String: Model] {
        guard let list, let all = try? JSONSerialization.jsonObject(with: list) as? [String: Any] else { return [:] }
        var found: [String: Model] = [:]
        for model in all["native"] as? [[String: Any]] ?? [] {
            for file in model["files"] as? [[String: Any]] ?? [] {
                guard let name = file["file"] as? String, safeName(name), let text = file["url"] as? String, let url = URL(string: text), url.scheme == "https",
                      let bytes = (file["bytes"] as? NSNumber)?.int64Value, bytes > 0, let sha = file["sha256"] as? String, sha.count == 64 else { continue }
                found[name] = Model(url: url, bytes: bytes, sha256: sha)
            }
        }
        return found
    }
    static let packed = models(Bundle.main.url(forResource: "llm-models", withExtension: "json").flatMap { try? Data(contentsOf: $0) })
}

/// The app's own words outside the page (a button, the menu bar) follow the language iOS or macOS gives this app, as its permission questions do
/// (InfoPlist.strings); the page has its own choice, 中文 or English (docs/MODULES.md 「語言」).
func inEnglish(_ english: String, _ chinese: String) -> String { Bundle.main.preferredLocalizations.first?.hasPrefix("en") == true ? english : chinese }
/// For the page's first visit (src/index.html, id="language"): the language this app is given here, so the page and the permission questions are in the same one. WebKit tells
/// a page only the first of the person's languages, and iOS 17.4 not the one chosen for this app in Settings.
var languagesScript: String { "window.__yoga2Languages=['\(inEnglish("en", "zh"))'];" }
