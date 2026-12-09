# Yoga2 iPhone app

A small iOS app that opens the published practice room
(https://wangchengyeh.github.io/Yoga2/) full screen in WebKit (`WKWebView`).
Website updates reach the app without a new app build.

- **Camera**: the page's `getUserMedia` works in the app; iOS asks once.
- **Listening**: WebKit inside an app has no Web Speech recognition, so
  `SpeechBridge.swift` supplies `webkitSpeechRecognition` to the page from iOS
  speech recognition (on the phone when it supports it). A sentence ends after
  about 1.1 s of silence. Every voice command of the website works unchanged.
- **Coach's voice**: the page's `speechSynthesis`, through the speaker while
  listening (`playAndRecord` + `defaultToSpeaker`).
- Links to other sites open in Safari.
- iOS 16 or later, iPhone only.

## Build and run

One-time setup on this Mac (needs the Mac password):

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
```

Simulator:

```bash
xcodebuild -project ios/Yoga2.xcodeproj -scheme Yoga2 -destination 'generic/platform=iOS Simulator' -derivedDataPath ios/build build
```

On an iPhone: open `ios/Yoga2.xcodeproj` in Xcode, choose your Apple ID team
under Signing & Capabilities, plug in the phone and press Run. A free Apple ID
installs for 7 days; the App Store needs the Apple Developer Program.

The simulator has no camera, so camera checks need a real iPhone.
