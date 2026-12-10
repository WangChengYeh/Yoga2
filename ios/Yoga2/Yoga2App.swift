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
