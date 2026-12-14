import SwiftUI

// Yoga2 for iPhone: the published practice room in a full-screen web view,
// with the camera, microphone and on-device speech recognition passed through.
@main
struct Yoga2App: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    var body: some Scene {
        WindowGroup {
            PracticeView()
                .ignoresSafeArea(.container, edges: .bottom)
                // The keyboard must not shrink the page: with it up the whole practice room was squeezed
                // into the top half (coach tiny, panel jumped up) and the field being typed in was cut
                // off (issue 566 「螢幕跟menu 同時在動」, report 428 × 458 on a 428 × 926 phone).
                // The web view scrolls the focused field above the keyboard by itself.
                .ignoresSafeArea(.keyboard)
                .preferredColorScheme(.light)
        }
    }
}

/// A model download the system finished while the app was in the background or closed.
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions _: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        _ = ModelDownload.shared // reconnects to a download still going from last time
        return true
    }
    func application(_ application: UIApplication, handleEventsForBackgroundURLSession identifier: String, completionHandler: @escaping () -> Void) {
        guard identifier == ModelDownload.identifier else { return completionHandler() }
        ModelDownload.backgroundDone = completionHandler
        _ = ModelDownload.shared
    }
}
