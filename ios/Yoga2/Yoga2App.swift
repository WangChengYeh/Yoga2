import SwiftUI

// Yoga2 for iPhone: the published practice room in a full-screen web view,
// with the camera, microphone and on-device speech recognition passed through.
@main
struct Yoga2App: App {
    var body: some Scene {
        WindowGroup {
            PracticeView()
                .ignoresSafeArea(.container, edges: .bottom)
                .preferredColorScheme(.light)
        }
    }
}
