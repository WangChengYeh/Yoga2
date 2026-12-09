import AppKit
import AVFoundation
import WebKit

/// Yoga2 for Mac: the Yoga2 page in a window, with camera, microphone, macOS
/// speech recognition, and voice control by the AI (every sentence goes to it).
///
/// Settings (Terminal):
///   defaults write io.github.wangchengyeh.yoga2.mac aiModel 3B     # 0.5B, 1.5B (default) or 3B
///   defaults write io.github.wangchengyeh.yoga2.mac url http://127.0.0.1:8094/   # a local build
///
/// Self-test (mac/test.sh): Yoga2 --self-test result.json [--url URL] [--ai-model 0.5B]
let defaultsDomain = UserDefaults.standard
let arguments = CommandLine.arguments
func argument(_ name: String) -> String? { arguments.firstIndex(of: name).flatMap { $0 + 1 < arguments.count ? arguments[$0 + 1] : nil } }
let selfTestOutput = argument("--self-test")
/// The report goes to ~/Downloads/Yoga2-self-test/ (the sandbox allows Downloads), so mac/test.sh
/// never reads the app's container: macOS would ask the person each time to let it read another
/// app's data.
func selfTestReport(_ name: String) -> URL {
    let home = getpwuid(getuid()).map { URL(fileURLWithPath: String(cString: $0.pointee.pw_dir)) } ?? URL(fileURLWithPath: NSHomeDirectory())
    let folder = home.appendingPathComponent("Downloads/Yoga2-self-test")
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder.appendingPathComponent((name as NSString).lastPathComponent)
}
/// The packed app carries the web files and AI model (Resources/web); a dev build opens the site.
let packedWeb = Bundle.main.resourceURL.map { $0.appendingPathComponent("web") }.flatMap { FileManager.default.fileExists(atPath: $0.appendingPathComponent("index.html").path) ? $0 : nil }
let packedModel: String? = packedWeb.flatMap { try? Data(contentsOf: $0.appendingPathComponent("ai/manifest.json")) }
    .flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }.flatMap { $0["size"] as? String }
/// A model file put here by hand is used before any download (Gemma 4 E2B web file:
/// gemma-4-E2B-it-web.litertlm). Sandboxed, this is
/// ~/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support/models/
let localModelFolder: URL = {
    let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("models")
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
}()
/// Self-test: the model file the test serves itself (--model-url), instead of the models folder.
let testModelURL = selfTestOutput != nil ? argument("--model-url") : nil
func localModelsScript() -> String {
    guard let url = testModelURL else { return LocalServer.localModelsScript(in: localModelFolder) }
    let data = (try? JSONSerialization.data(withJSONObject: [["file": (url as NSString).lastPathComponent, "url": url]])) ?? Data("[]".utf8)
    return "window.__yoga2LocalModels=" + String(decoding: data, as: UTF8.self) + ";"
}
let requestedURL = argument("--url") ?? defaultsDomain.string(forKey: "url")
var siteURL = URL(string: requestedURL ?? "https://wangchengyeh.github.io/Yoga2/")!
let modelSetting = (requestedURL == nil ? packedModel : nil) ?? argument("--ai-model") ?? defaultsDomain.string(forKey: "aiModel") ?? ""
let aiModel = ["0.5B", "1.5B", "3B"].contains(modelSetting) ? modelSetting : "1.5B"

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    let speech = SpeechBridge()
    var server: LocalServer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.isElementFullscreenEnabled = true
        // A self-test often runs with the window hidden or the screen locked: WebKit must not pause the page.
        if selfTestOutput != nil { config.preferences.inactiveSchedulingPolicy = .none }
        let content = config.userContentController
        // Before the page runs: AI control on, model size, and speech recognition from macOS.
        let local = requestedURL == nil && packedWeb != nil && packedModel != nil
        let flags = "window.__yoga2AIControl=true;window.__yoga2AIModel='\(aiModel)';window.__yoga2App='mac';" + (local ? "window.__yoga2LocalAI='./ai/';" : "")
        content.addUserScript(WKUserScript(source: flags + localModelsScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.addUserScript(WKUserScript(source: SpeechBridge.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(speech, name: SpeechBridge.handlerName)

        webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        speech.webView = webView

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Yoga2"
        window.contentView = webView
        window.setFrameAutosaveName("Yoga2Main")
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.center()
        window.makeKeyAndOrderFront(nil)
        // Standard mode: the app opens in full screen (the page opens in its fullscreen view too).
        if selfTestOutput == nil { window.toggleFullScreen(nil) }
        buildMenu()
        if requestedURL == nil, let web = packedWeb {
            // Offline: everything comes from inside the app.
            let server = LocalServer(root: web, models: localModelFolder); self.server = server
            server.start { [weak self] url in
                guard let self, let url else { return self?.showError("無法啟動 App 內的網頁伺服器（127.0.0.1:47123–47126 都被占用）。") ?? () }
                siteURL = url; self.open()
            }
        } else { open() }
    }

    private func open() {
        if let output = selfTestOutput {
            // No permission prompts in a self-test: it reports what macOS has allowed.
            // Whether anything came from outside the app is checked by the self-test itself
            // ("every file from inside the app"); WebKit content rules hung the page here.
            // Starts like a fresh install: the app clears its own page storage (a remembered AI
            // failure would skip the AI), so the test script never touches the app's container.
            let store = WKWebsiteDataStore.default()
            store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {
                self.webView.load(URLRequest(url: siteURL)); SelfTest(webView: self.webView, output: selfTestReport(output)).start()
            }
        } else {
            AVCaptureDevice.requestAccess(for: .video) { _ in
                DispatchQueue.main.async { self.webView.load(URLRequest(url: siteURL)) }
            }
        }
        NSApp.activate(ignoringOtherApps: true)
    }

    private func showError(_ text: String) {
        webView.loadHTMLString("<meta charset=utf-8><body style='font:16px -apple-system;padding:40px'>\(text)</body>", baseURL: nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    /// Camera and microphone for the Yoga2 page only.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // A self-test never makes macOS ask: it uses camera and microphone only if already allowed.
        let allowed = selfTestOutput == nil || [AVMediaType.video, .audio].allSatisfy { kind in
            (type == .camera && kind == .audio) || (type == .microphone && kind == .video) || AVCaptureDevice.authorizationStatus(for: kind) == .authorized }
        decisionHandler(origin.host == siteURL.host && allowed ? .grant : .deny)
    }

    /// Links to other sites open in the browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, action.targetFrame?.isMainFrame != false, url.host != siteURL.host, ["http", "https"].contains(url.scheme ?? "") {
            NSWorkspace.shared.open(url); return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    /// Downloads (debug pack) go to the Downloads folder.
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    private func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem(); main.addItem(appItem)
        let app = NSMenu()
        app.addItem(withTitle: "關於 Yoga2", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "結束 Yoga2", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app
        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: "顯示")
        view.addItem(withTitle: "重新載入", action: #selector(reload), keyEquivalent: "r").target = self
        view.addItem(withTitle: "全螢幕", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = view
        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "編輯")
        edit.addItem(withTitle: "剪下", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "拷貝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "貼上", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "全選", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        NSApp.mainMenu = main
    }

    @objc func reload() { webView.reloadFromOrigin() }
}

extension AppDelegate: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let folder = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        completionHandler(folder.appendingPathComponent(suggestedFilename))
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
