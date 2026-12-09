# Yoga2 apps: Mac, Android, Windows

Each app carries everything: the Yoga2 page, the 3D coach, the pose model, the
WebLLM library and the AI model. It needs no download and works offline. Only
the web version downloads the AI model (the first time).

All three apps behave the same:

- Open in full screen. Camera and voice are on from the start.
- Speech recognition comes from the system (macOS, Android, Windows). A small
  page script (`android/app/src/main/assets/speech-shim.js`, also used by
  Windows; `mac/Yoga2/SpeechBridge.swift` on Mac) gives the page a
  `webkitSpeechRecognition` backed by the system.
- **Every sentence goes to the AI** (`window.__yoga2AIControl`). The AI picks one
  app command from `AI_COMMANDS` (`src/voice-controls.js`) and the app runs it
  at once, or the AI answers.
- **Native AI (in progress):** an app that runs the AI in native code (LiteRT-LM)
  gives the page `window.__yoga2NativeLLM`; the page then skips WebGPU and WebLLM.
  The contract (load, generate, cancel) is at the top of `src/native-llm.js`.
  No app provides it yet.
- If the AI cannot run on the device (no WebGPU, or a GPU without 16-bit math:
  `GPU_NO_F16`), the app says so and the fixed voice phrases keep working.

| | Mac | Android | Windows |
|---|---|---|---|
| Code | `mac/` (Swift, WKWebView) | `android/` (Java, WebView) | `windows/` (C#, WebView2) |
| AI model inside | 3B | 1.5B | 1.5B |
| Page served from | `http://127.0.0.1:47123` (in-app server) | `https://appassets.androidplatform.net` | `https://app.yoga2.local` |
| Build | `mac/package.sh --model 3B` | `android/package.sh --model 1.5B` | GitHub Actions `windows.yml` (`windows/package.ps1`) |
| Output | `.zip` 1.4 GB (app 1.7 GB) | `.aab` 759 MB (Play), `.apk` 908 MB | `.zip` 1.0 GB, `.msix` 0.88 GB (Store) |
| Self-test | `mac/test.sh --packed` | `android/test.sh` (phone or emulator) | in the GitHub build (`--self-test`) |
| Minimum system | macOS 14 | Android 12 | Windows 10 2004 (x64) |

Why these model sizes: Google Play lets install-time asset packs total 1 GB, so
Android carries 1.5B (0.88 GB) in the `aipack` install-time pack. Windows uses
the same size. Mac carries 3B, the most accurate (30 of 34 test sentences right,
see [VOICE.md](VOICE.md)).

## Self-tests

Each self-test runs inside the app's own web view and writes a JSON report.

| Check | Mac | Android | Windows |
|---|---|---|---|
| page loads from the app (offline) | ✓ | ✓ | ✓ |
| AI control flags | ✓ | ✓ | ✓ |
| speech recognition from the system | ✓ | ✓ | ✓ |
| 3D scene ready | ✓ | ✓ | ✓ |
| full screen | | ✓ | |
| camera on | if allowed | ✓ | |
| AI model inside the app | | ✓ | |
| WebGPU | ✓ | ✓ | ✓ |
| AI loads and runs a sentence | ✓ | f16 GPU | f16 GPU |
| no AI: says so, fixed phrase works | | ✓ | ✓ |

The Android emulator and GitHub's Windows machines have no GPU that can run the
AI, so there the test checks the "AI cannot run here" path. The AI itself on
Android and Windows needs a real phone or PC.

## Release

`scripts/release.sh X.Y.Z` runs the unit tests, builds the web version, runs
the voice-AI model test, packs and tests the Mac app and the Android app
(tested if a phone or emulator is connected). It is a dry run unless
`--publish` is given; then it tags, pushes and creates the GitHub Release with
the files. The tag starts the Windows build on GitHub, which adds the Windows
zip and MSIX to the same release.

## Store submission: what each store needs

The repository holds no keys or passwords; each signing step reads them from
the person's own machine.

**Mac App Store / notarized download** (Apple Developer Program, USD 99 a year)

1. Certificates in Keychain: "Apple Distribution" + "Mac Installer
   Distribution" (App Store), or "Developer ID Application" (download).
2. App Store: an App ID `io.github.wangchengyeh.yoga2.mac` and a Mac App Store
   provisioning profile.
3. `mac/sign.sh app-store` → `.pkg` → upload with Transporter; or
   `mac/sign.sh developer-id` (signs, notarizes, staples).
4. The app runs in the App Sandbox (`mac/Yoga2.entitlements`: camera,
   microphone, local server, Downloads).

**Google Play** (Play Console, USD 25 once)

1. An upload key: `keytool -genkeypair -v -keystore yoga2-upload.jks -alias
   upload -keyalg RSA -keysize 2048 -validity 10000`. Keep it outside the repo.
2. `YOGA2_KEYSTORE=… YOGA2_KEYSTORE_PASSWORD=… YOGA2_KEY_ALIAS=upload
   YOGA2_KEY_PASSWORD=… android/package.sh` → upload the `.aab`.
3. Play App Signing on; the data safety form says camera and microphone stay on
   the device and nothing is collected.

**Microsoft Store** (Partner Center, free for individuals)

1. Reserve the name; copy the Identity Name and Publisher into
   `windows/msix/AppxManifest.xml`.
2. Upload the `.msix` from the GitHub build; the Store signs it.

**All stores**: a privacy policy page (camera, microphone and AI stay on the
device), screenshots, a short and a long description, an age rating.

## Name

The App Store already has 「YOGA2.0」 and 「Yoga 2.0 New」; Google Play had no
"Yoga2". The store name may need a longer form such as 「Yoga2 個人練習室」.
