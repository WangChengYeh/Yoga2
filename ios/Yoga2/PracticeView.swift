import AVFoundation
import SwiftUI
import WebKit

/// The packed app carries the web files and the AI model (web/ in the app); a build without them opens the site.
let packedWeb = Bundle.main.resourceURL.map { $0.appendingPathComponent("web") }
    .flatMap { FileManager.default.fileExists(atPath: $0.appendingPathComponent("index.html").path) ? $0 : nil }
/// A model file put here by hand (Files app → Yoga2 → models) is used before any download.
let localModelFolder: URL = {
    let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("models")
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
}()
/// The address the app opens: http://127.0.0.1:<port>/ when packed. Pages outside it open in Safari.
var practiceURL = URL(string: "https://wangchengyeh.github.io/Yoga2/")!
/// Self-test (ios/test.sh): launch arguments --self-test <name>; the report goes to the app's Documents folder.
/// Test arguments (--self-test, and with it --report-to, --rounds, --no-system-ai) are taken by a development build and by a
/// TestFlight install (its receipt is a sandbox one: `device-test.sh --installed`), never by the App Store's (#1577).
let takesTestArguments: Bool = {
    #if STORE
    return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
    #else
    return true
    #endif
}()
let selfTestName: String? = !takesTestArguments ? nil : CommandLine.arguments.firstIndex(of: "--self-test").flatMap { $0 + 1 < CommandLine.arguments.count ? CommandLine.arguments[$0 + 1] : nil }

struct PracticeView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let controller = configuration.userContentController
        // The page uses the Web Speech API for listening; WebKit inside an app
        // does not provide it, so the app supplies it from iOS speech recognition.
        // Before the page runs: AI control on, the local model list, speech recognition from iOS.
        let flags = "window.__yoga2AIControl=true;window.__yoga2App='ios';" + languagesScript + (selfTestName != nil ? LocalServer.testInChinese : "")
        if selfTestName != nil && LocalServer.muted { controller.addUserScript(WKUserScript(source: LocalServer.muteScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        controller.addUserScript(WKUserScript(source: flags + LocalServer.localModelsScript(in: localModelFolder), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.addUserScript(WKUserScript(source: SpeechBridge.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(context.coordinator.speech, name: SpeechBridge.handlerName)
        // The coach's voice plays through the app (echo cancel); see SpeechBridge.
        let tts = SpeechBridge.ttsPageScript
        if !tts.isEmpty {
            controller.addUserScript(WKUserScript(source: tts, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            controller.add(context.coordinator.speech, name: SpeechBridge.ttsHandlerName)
        }
        // The AI runs natively (LiteRT-LM on the GPU) behind window.__yoga2NativeLLM.
        controller.addUserScript(WKUserScript(source: NativeLLM.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // The phone's text size (Dynamic Type) is the page's root size: every font is in rem (#1598).
        controller.addUserScript(WKUserScript(source: TextSize.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(context.coordinator.llm, name: NativeLLM.handlerName)
        // A lesson or a show plays: the screen stays on (src/devices/display/awake.js).
        controller.add(context.coordinator.awake, name: AwakeBridge.handlerName)
        HeatBridge.mayPretend = takesTestArguments; SoundSession.mayPretend = takesTestArguments
        controller.addUserScript(WKUserScript(source: HeatBridge.pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(context.coordinator.heat, name: HeatBridge.handlerName)
        // An AI the person lets in works the app over the Wi-Fi (issue 2271): off until the person turns it on in the menu.
        controller.addScriptMessageHandler(context.coordinator.remote, contentWorld: .page, name: RemoteServer.handlerName)
        // A refused camera or microphone: the app's page in Settings (src/devices/platform/permission-help.js, #1588).
        controller.add(context.coordinator.settings, name: SettingsBridge.handlerName)
        // Files the page saves (debug pack, course pack): WebKit in an app cannot download them.
        controller.addScriptMessageHandler(context.coordinator.files, contentWorld: .page, name: SaveFileBridge.handlerName)
        controller.addScriptMessageHandler(context.coordinator.serverCheck, contentWorld: .page, name: ServerBridge.handlerName)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        context.coordinator.heat.watch(webView)
        context.coordinator.remote.isPage = { $0.securityOrigin.host == practiceURL.host && $0.securityOrigin.port == (practiceURL.port ?? 0) }
        context.coordinator.remote.watch(webView)
        // The phone's text size changed while the app is open: the page follows at once (#1598).
        context.coordinator.textSize = NotificationCenter.default.addObserver(forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main) { [weak webView] _ in
            webView?.evaluateJavaScript(TextSize.script, completionHandler: nil)
        }
        webView.uiDelegate = context.coordinator
        webView.navigationDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never // the page keeps clear of the home bar itself (env(safe-area-inset-bottom)); with both, an empty strip stood under it
        // Safari's Web Inspector: test builds only; a store build (ios/package.sh --store: STORE) cannot be inspected (#1577).
        #if !STORE
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        context.coordinator.speech.webView = webView
        context.coordinator.llm.webView = webView
        context.coordinator.files.webView = webView
        SoundSession.shared.onCall = { [weak speech = context.coordinator.speech] on in if on { speech?.microphoneOff() } } // the call goes first
        SoundSession.shared.onReset = { [weak speech = context.coordinator.speech] in speech?.soundReset() }
        SoundSession.shared.begin(webView)
        let coordinator = context.coordinator
        if let web = packedWeb {
            // Offline: everything comes from inside the app.
            let server = LocalServer(root: web, models: localModelFolder); coordinator.server = server
            // Back at the front: the listener is checked and started again on the same port if iOS took it
            // away (issue 574); what happened to it goes to the page for the debug bundle.
            coordinator.foreground = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak server, weak webView] _ in
                server?.ensureRunning()
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                    guard let server, let data = try? JSONSerialization.data(withJSONObject: ["port": server.port ?? 0, "notes": server.notes]) else { return }
                    webView?.evaluateJavaScript("window.__yoga2LocalServer=" + String(decoding: data, as: UTF8.self) + ";", completionHandler: nil)
                }
            }
            // Asked every minute while the app is in front, not only when it comes back (issue 1417: it stopped answering
            // in the front, and nothing asked until the page had failed for minutes).
            coordinator.watch = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak server] _ in
                if UIApplication.shared.applicationState == .active { server?.check() }
            }
            server.start { url in
                guard let url else { _ = webView.loadHTMLString("<meta charset=utf-8><body style='font:17px -apple-system;padding:40px'>\(inEnglish("The app couldn’t start. Close it and open it again.", "無法啟動 App 內的網頁伺服器。"))</body>", baseURL: nil); return }
                practiceURL = url; coordinator.open(webView)
            }
        } else { coordinator.open(webView) }
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate, WKNavigationDelegate {
        let speech = SpeechBridge()
        let llm = NativeLLM(folder: localModelFolder)
        let awake = AwakeBridge()
        let heat = HeatBridge() // how hot the phone is, for the page (issue 2262)
        let remote = RemoteServer() // an AI works the app (issue 2271)
        let settings = SettingsBridge()
        let files = SaveFileBridge()
        let serverCheck = ServerBridge()
        var server: LocalServer? { didSet { serverCheck.server = server } }
        var watch: Timer?
        var foreground: NSObjectProtocol?
        var textSize: NSObjectProtocol?

        func open(_ webView: WKWebView) {
            webView.load(URLRequest(url: practiceURL))
            if let name = selfTestName {
                NativeLLM.neverDownload = true; NativeLLM.forgetFailures() // starts like a fresh install
                NativeLLM.skipSystem = CommandLine.arguments.contains("--no-system-ai") // the Gemma 4 pass
                let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                SelfTest(webView: webView, output: folder.appendingPathComponent(name)).start()
            }
        }

        // Camera and microphone for the practice site only; iOS still asks the person once.
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(origin.host == practiceURL.host && origin.port == (practiceURL.port ?? 0) ? .grant : .deny)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.cancel) }
            if AppGuard.stays(url, site: practiceURL) { return decisionHandler(.allow) }
            if action.navigationType == .linkActivated, AppGuard.forBrowser(url) { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }

        // Links that open a new window (target=_blank) go to Safari: web addresses only (issue 680; the
        // Windows app does the same), never another app's scheme.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, AppGuard.forBrowser(url) { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: inEnglish("OK", "好"), style: .default) { _ in completionHandler() })
            webView.window?.rootViewController?.present(alert, animated: true)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: inEnglish("Cancel", "取消"), style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: inEnglish("OK", "好"), style: .default) { _ in completionHandler(true) })
            webView.window?.rootViewController?.present(alert, animated: true)
        }

        // #1663: a page killed in the middle of a lesson cannot say 「off」: the screen may lock again until the new page asks.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { UIApplication.shared.isIdleTimerDisabled = false; webView.reload() }
        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { UIApplication.shared.isIdleTimerDisabled = false }
    }
}

/// A file the page saves (src/devices/platform/save-file.js: the debug pack ZIP, a course pack): WebKit in an app has
/// no downloads (the person, 2026-12-12: 「ZIP 無法下載」), so the page sends it here and the share
/// sheet opens: 儲存到「檔案」, AirDrop, mail… The page's postMessage is answered when the sheet closes
/// (issue 666: it used to be told only that the sheet opened): "saved" (the person picked a place and it
/// finished), "cancelled" (closed without one), "failed" (the file could not be written or shown).
/// The page's question 「does the app's server answer?」 (issue 1417): the page could not load a file; LocalServer asks
/// itself, starts the listener again if it does not answer, and replies { answers, notes } for the debug bundle.
final class ServerBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let handlerName = "yoga2Server"
    weak var server: LocalServer?

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let server else { return replyHandler(["answers": false, "notes": ["no server"]], nil) }
        server.check { answers in DispatchQueue.main.async { replyHandler(["answers": answers, "notes": server.notes], nil) } }
    }
}

final class SaveFileBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let handlerName = "yoga2SaveFile"
    weak var webView: WKWebView?

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let name = body["name"] as? String,
              let text = body["data"] as? String, let data = Data(base64Encoded: text) else { return replyHandler("failed", nil) }
        let safe = name.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("save", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(safe.isEmpty ? "yoga2-file" : safe)
        guard (try? data.write(to: file, options: .atomic)) != nil else { return replyHandler("failed", nil) }
        DispatchQueue.main.async { [weak self] in
            guard let self, self.share(file, done: { replyHandler($0, nil) }) else { return replyHandler("failed", nil) }
        }
    }

    /// Opens the share sheet; done("saved" | "cancelled" | "failed") when it closes. False when it cannot open.
    private func share(_ file: URL, done: @escaping (String) -> Void) -> Bool {
        guard let webView, var top = webView.window?.rootViewController else { return false }
        while let next = top.presentedViewController { top = next }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, completed, _, error in
            try? FileManager.default.removeItem(at: file)
            done(error != nil ? "failed" : completed ? "saved" : "cancelled")
        }
        if let popover = sheet.popoverPresentationController {   // iPad: point at the middle of the page
            popover.sourceView = webView
            popover.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        top.present(sheet, animated: true)
        return true
    }
}

/// The screen stays on while a lesson or a show plays (the quality check, 2026-12-21: 「練習中 iPhone 自動鎖定」): the person
/// stands away from the phone and touches nothing, and iOS locked it after its usual minute. The page says when
/// something plays (window.webkit.messageHandlers.yoga2Awake, true or false); when nothing does the phone locks as always.
final class AwakeBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Awake"
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let on = (message.body as? Bool) ?? ((message.body as? NSNumber)?.boolValue ?? false)
        DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on }
    }
}

/// The app's own page in Settings (#1588: a camera or microphone refused had no way back; the page said 「請在瀏覽器允許」).
/// The page asks for it when the person taps the camera or microphone button that shows it was refused.
final class SettingsBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2OpenSettings"
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        }
    }
}

/// The root font size from the phone's text size (Settings → Display & Brightness → Text Size, and Accessibility's larger
/// sizes): 16 px at the default, scaled as the system scales body text, kept between 14 and 26 px so the 3D stage's bars
/// still fit (#1598).
enum TextSize {
    static var px: Int { Int(min(26, max(14, UIFontMetrics(forTextStyle: .body).scaledValue(for: 16)).rounded())) }
    static var script: String { "(function(){var set=function(){document.documentElement.style.fontSize='\(px)px';};if(document.documentElement)set();else document.addEventListener('DOMContentLoaded',set);})();" }
}
