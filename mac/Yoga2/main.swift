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
let siteURL = URL(string: argument("--url") ?? defaultsDomain.string(forKey: "url") ?? "https://wangchengyeh.github.io/Yoga2/")!
let modelSetting = argument("--ai-model") ?? defaultsDomain.string(forKey: "aiModel") ?? ""
let aiModel = ["0.5B", "1.5B", "3B"].contains(modelSetting) ? modelSetting : "1.5B"

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    let speech = SpeechBridge()

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.isElementFullscreenEnabled = true
        let content = config.userContentController
        // Before the page runs: AI control on, model size, and speech recognition from macOS.
        let flags = "window.__yoga2AIControl=true;window.__yoga2AIModel='\(aiModel)';window.__yoga2App='mac';"
        content.addUserScript(WKUserScript(source: flags, injectionTime: .atDocumentStart, forMainFrameOnly: true))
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
        buildMenu()
        if let output = selfTestOutput {
            // No permission prompts in a self-test: it reports what macOS has allowed.
            webView.load(URLRequest(url: siteURL))
            SelfTest(webView: webView, output: URL(fileURLWithPath: output)).start()
        } else {
            AVCaptureDevice.requestAccess(for: .video) { _ in
                DispatchQueue.main.async { self.webView.load(URLRequest(url: siteURL)) }
            }
        }
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    /// Camera and microphone for the Yoga2 page only.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == siteURL.host ? .grant : .deny)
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
