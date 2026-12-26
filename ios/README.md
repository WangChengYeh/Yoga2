# Yoga2 iPhone app

A small iOS app that shows the practice room full screen in WebKit (`WKWebView`).
The whole page is inside the app: a small server in the app (`LocalServer`) gives it to
WebKit from `127.0.0.1`, so the app works offline and downloads no code. A new version of
the page reaches the app only with a new app build. (A build without the packed page
opens https://wangchengyeh.github.io/Yoga2/ instead; the store app is always packed.)

- **Camera**: the page's `getUserMedia` works in the app; iOS asks once.
- **Listening**: WebKit inside an app has no Web Speech recognition, so
  `SpeechBridge.swift` supplies `webkitSpeechRecognition` to the page from iOS
  speech recognition (on the phone when it supports it). A sentence ends after
  about 1.1 s of silence. Every voice command of the website works unchanged.
- **Coach's voice**: spoken by the app (`SpeechBridge.swift`), not by the page; the page's
  `speechSynthesis` is a shim over it (`tts-shim.js`). Through the speaker while listening.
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
