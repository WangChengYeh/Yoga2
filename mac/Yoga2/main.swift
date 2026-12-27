import AppKit
import AVFoundation
import WebKit

/// Yoga2 for Mac: the Yoga2 page in a window, with camera, microphone, macOS
/// speech recognition, and voice control by the AI (every sentence goes to it).
///
/// Settings (Terminal):
///   defaults write io.github.wangchengyeh.yoga2.mac url http://127.0.0.1:8094/   # a local build
///
/// Self-test (mac/test.sh): Yoga2 --self-test result.json [--url URL] [--offline]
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
/// The packed app carries the web files (Resources/web); a dev build opens the site.
let packedWeb = Bundle.main.resourceURL.map { $0.appendingPathComponent("web") }.flatMap { FileManager.default.fileExists(atPath: $0.appendingPathComponent("index.html").path) ? $0 : nil }
/// A model file put here by hand is used before any download (the files named in llm-models.json: the native
/// gemma-4-E2B-it.litertlm, the web Qwen3.5 file). Sandboxed, this is
/// ~/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support/models/
let localModelFolder: URL = {
    let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("models")
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
}()
func localModelsScript() -> String { LocalServer.localModelsScript(in: localModelFolder) }
let requestedURL = argument("--url") ?? defaultsDomain.string(forKey: "url")
var siteURL = URL(string: requestedURL ?? "https://wangchengyeh.github.io/Yoga2/")!

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    let speech = SpeechBridge()
    let llm = NativeLLM(folder: localModelFolder)
    let awake = AwakeBridge()
    let remote = RemoteServer() // an AI works the app (issue 2783), as on the iPhone
    let heat = HeatBridge() // how hot the Mac is, for the page (issue 2262)
    var server: LocalServer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.isElementFullscreenEnabled = true
        // A self-test often runs with the window hidden or the screen locked: WebKit must not pause the page.
        if selfTestOutput != nil { config.preferences.inactiveSchedulingPolicy = .none }
        let content = config.userContentController
        // Before the page runs: AI control on, the model files on this Mac, and speech recognition from macOS.
        let flags = "window.__yoga2AIControl=true;window.__yoga2App='mac';" + languagesScript + (selfTestOutput != nil ? LocalServer.testInChinese : "")
        if LocalServer.muted { content.addUserScript(WKUserScript(source: LocalServer.muteScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        content.addUserScript(WKUserScript(source: flags + localModelsScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.addUserScript(WKUserScript(source: SpeechBridge.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(speech, name: SpeechBridge.handlerName)
        HeatBridge.mayPretend = selfTestOutput != nil
        content.addUserScript(WKUserScript(source: HeatBridge.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(heat, name: HeatBridge.handlerName)
        // The AI runs natively (LiteRT-LM on the GPU) behind window.__yoga2NativeLLM.
        content.addUserScript(WKUserScript(source: NativeLLM.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(llm, name: NativeLLM.handlerName)
        content.add(awake, name: AwakeBridge.handlerName)   // #1663: the display stays on while a lesson plays, as on the iPhone
        content.addScriptMessageHandler(remote, contentWorld: .page, name: RemoteServer.handlerName)
        NativeLLM.neverDownload = selfTestOutput != nil
        // --no-system-ai: run Gemma 4 even where Apple Intelligence is on (the self-test's second pass).
        NativeLLM.skipSystem = arguments.contains("--no-system-ai")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        speech.webView = webView
        heat.watch(webView)
        remote.isPage = { $0.securityOrigin.host == siteURL.host && $0.securityOrigin.port == (siteURL.port ?? 0) }
        remote.watch(webView)
        llm.webView = webView

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Yoga 3D City"
        window.contentView = webView
        window.setFrameAutosaveName("Yoga2Main")
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.center()
        window.makeKeyAndOrderFront(nil)
        // The page starts the 3D scene only while it is visible (document.hidden): in a self-test
        // the window floats above other apps' windows, so another app cannot cover it and stall it.
        if selfTestOutput != nil { window.level = .floating }
        // Standard mode: the app opens in full screen (the page opens in its fullscreen view too).
        if selfTestOutput == nil { window.toggleFullScreen(nil) }
        buildMenu()
        if requestedURL == nil, let web = packedWeb {
            // Offline: everything comes from inside the app.
            let server = LocalServer(root: web, models: localModelFolder); self.server = server
            server.start { [weak self] url in
                guard let self, let url else { return self?.showError(inEnglish("The app couldn’t start its own web server (127.0.0.1:47123–47126 are all in use).", "無法啟動 App 內的網頁伺服器（127.0.0.1:47123–47126 都被占用）。")) ?? () }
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
            NativeLLM.forgetFailures()
            let store = WKWebsiteDataStore.default()
            store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {
                self.webView.load(URLRequest(url: siteURL)); SelfTest(webView: self.webView, output: selfTestReport(output)).start()
            }
        } else {
            // The Mac's own camera, not the iPhone nearby (Continuity Camera): 「不要一直要iPhone 跟Mac 連結 camera」.
            if #available(macOS 13.0, *), let own = AVCaptureDevice.DiscoverySession(deviceTypes: [.builtInWideAngleCamera], mediaType: .video, position: .unspecified).devices.first { AVCaptureDevice.userPreferredCamera = own }
            // Nothing is asked at launch (issue 1783): macOS asks for the camera when the page first opens it, as on the web
            // and the other apps (src/devices/platform/media-wish.js, issue 1582).
            webView.load(URLRequest(url: siteURL))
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
        // It opens the camera only with --camera: macOS may hand over the iPhone nearby, and a test run every few minutes kept waking it.
        let cameraToo = type == .microphone || CommandLine.arguments.contains("--camera")
        let allowed = selfTestOutput == nil || cameraToo && [AVMediaType.video, .audio].allSatisfy { kind in
            (type == .camera && kind == .audio) || (type == .microphone && kind == .video) || AVCaptureDevice.authorizationStatus(for: kind) == .authorized }
        decisionHandler(origin.host == siteURL.host && origin.port == (siteURL.port ?? 0) && allowed ? .grant : .deny)
    }

    /// Only the app's own pages load, in a frame too (AppGuard, as the iPhone app; issue 2085). A pressed link to another site opens in the browser; a file the page saves goes to the Downloads folder.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // A file the page saves (a photo, a course pack template: <a download>, save-file.js): WebKit only says it wants a
        // download; allowed as a page, the picture or the JSON was opened in place of the app.
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if AppGuard.stays(url, site: siteURL) { return decisionHandler(action.shouldPerformDownload ? .download : .allow) }
        if action.navigationType == .linkActivated, AppGuard.forBrowser(url) { NSWorkspace.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        // Web addresses only (issue 680), as the Windows app: never another app's scheme.
        if let url = action.request.url, AppGuard.forBrowser(url) { NSWorkspace.shared.open(url) }
        return nil
    }

    /// The page's <input type="file"> (course pack, coach GLB): without this WebKit does as if the person had pressed Cancel.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { answer in completionHandler(answer == .OK ? panel.urls : nil) }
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
        app.addItem(withTitle: inEnglish("About Yoga 3D City", "關於 Yoga 3D City"), action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: inEnglish("Quit Yoga 3D City", "結束 Yoga 3D City"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app
        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: inEnglish("View", "顯示"))
        view.addItem(withTitle: inEnglish("Reload", "重新載入"), action: #selector(reload), keyEquivalent: "r").target = self
        view.addItem(withTitle: inEnglish("Full Screen", "全螢幕"), action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = view
        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: inEnglish("Edit", "編輯"))
        edit.addItem(withTitle: inEnglish("Cut", "剪下"), action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: inEnglish("Copy", "拷貝"), action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: inEnglish("Paste", "貼上"), action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: inEnglish("Select All", "全選"), action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        NSApp.mainMenu = main
    }

    @objc func reload() { webView.reloadFromOrigin() }
}

extension AppDelegate: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        // The name's last part only, and a free name (issue 680: WebKit fails when the file is already there, so the
        // second course pack or debug pack of the same name did not save): name.json, name 2.json, name 3.json…
        let folder = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        let leaf = (suggestedFilename as NSString).lastPathComponent
        let name = leaf.isEmpty || leaf == "." || leaf == ".." ? "yoga2-download" : leaf
        let stem = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
        var file = folder.appendingPathComponent(name), n = 2
        while FileManager.default.fileExists(atPath: file.path) {
            file = folder.appendingPathComponent(ext.isEmpty ? "\(stem) \(n)" : "\(stem) \(n).\(ext)"); n += 1
        }
        completionHandler(file)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()

/// #1663: the screen stays on while a lesson or a show plays, as in the iPhone app (devices/display/awake.js says when, true or false).
/// The Mac had only the browser's navigator.wakeLock in WKWebView, never tested. A new page says false first (a reload mid-lesson).
final class AwakeBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Awake"
    private var activity: NSObjectProtocol?
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let on = (message.body as? Bool) ?? ((message.body as? NSNumber)?.boolValue ?? false)
        DispatchQueue.main.async {
            if on, self.activity == nil { self.activity = ProcessInfo.processInfo.beginActivity(options: [.idleDisplaySleepDisabled, .userInitiated], reason: "A Yoga 3D City lesson is playing") }
            if !on, let held = self.activity { ProcessInfo.processInfo.endActivity(held); self.activity = nil }
        }
    }
}
