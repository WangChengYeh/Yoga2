import Foundation
import WebKit
#if os(iOS)
import os
#endif

/// How hot the phone (or the Mac) is, as the system says it, for the page (src/devices/platform/heat.js; issue 2262). The page has it as it
/// loads, a page loaded again too (its script asks), and at every change; what to do about it is the page's.
final class HeatBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "yoga2Heat"
    static let pageScript = "window.webkit.messageHandlers.\(handlerName).postMessage(1);"
    weak var webView: WKWebView?
    private var observer: NSObjectProtocol?
    private var memory: Timer?
    /// For a self-test only (each app says whether it takes test arguments): `--heat serious` says that instead of the system's word.
    static var mayPretend = false
    private static let asked = CommandLine.arguments.firstIndex(of: "--heat").flatMap { $0 + 1 < CommandLine.arguments.count ? CommandLine.arguments[$0 + 1] : nil }

    static func word(_ state: ProcessInfo.ThermalState) -> String {
        switch state { case .nominal: return "normal"; case .fair: return "fair"; case .serious: return "serious"; case .critical: return "critical"; @unknown default: return "serious" }
    }
    /// The variable first: the page's own code may come after the event.
    static func script(_ level: String) -> String { "window.__yoga2Heat='\(level)';window.dispatchEvent(new CustomEvent('app-heat',{detail:{level:'\(level)'}}));" }

    func watch(_ view: WKWebView) {
        webView = view
        observer = NotificationCenter.default.addObserver(forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: .main) { [weak self] _ in self?.tell() }
        #if os(iOS)
        // How much memory iOS still gives this app, for the page's memory samples (src/devices/platform/free-memory.js): a number, every 5 s while in front.
        memory = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in self?.webView?.evaluateJavaScript("window.__yoga2FreeMemory=\(os_proc_available_memory())", completionHandler: nil) }
        #endif
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { tell() }
    private func tell() {
        let level = Self.mayPretend && ["normal", "fair", "serious", "critical"].contains(Self.asked ?? "") ? Self.asked! : Self.word(ProcessInfo.processInfo.thermalState)
        webView?.evaluateJavaScript(Self.script(level), completionHandler: nil)
    }
    deinit { memory?.invalidate(); if let observer { NotificationCenter.default.removeObserver(observer) } }
}
