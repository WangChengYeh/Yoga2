# Yoga 3D City (Yoga2) apps: Mac, iPhone, Android, Windows

## The local AI: the system's own AI, then Gemma 4 E2B (2026-12-10)

- **The system's own AI first**, where the device has one: nothing to download.
  - Mac and iPhone: **Apple Intelligence** (Foundation Models, macOS / iOS 26 and later, Apple
    Intelligence turned on, Traditional Chinese supported), `mac/Yoga2/SystemLLM.swift`, shared
    by both apps. The framework is weak-linked, so the apps still start on older systems
    (checked on the iOS 17.5 simulator: it falls back to Gemma 4).
  - Android: **Gemini Nano** through ML Kit GenAI (`com.google.mlkit:genai-prompt` 1.0.0, AICore),
    on the phones that have it (Pixel 9 and later, Galaxy S25 and later, …), in `NativeLLM.kt`. When
    the system still has to fetch the model, the app asks first, then the system downloads it.
  - The probe reports it (`system: {available, name, status, reason}`); `nativeCandidates()` puts
    the candidate `{file: 'system', backend: 'system'}` after a file put in by hand and before Gemma 4.
    When it is off or missing, the next candidate (Gemma 4) is tried; it is not remembered as failed,
    so turning Apple Intelligence on later is enough.
  - Rule (the person, 2026-12-10): **built in → used at once; only an extra download is asked.**
    Apple's model still getting ready (`notReady`): the app waits up to 2 minutes for it before Gemma 4
    (which would ask for 2.6 GB). Gemini Nano the system has to fetch (`DOWNLOADABLE`): asked first.
    Asked in the page, not by the app (issue 1661): until the person presses 「允許下載 AI 模型」 the Android
    app downloads nothing and ends the load as `MODEL_NEEDS_OK` with the size; once pressed it downloads
    with no question of its own. A model file on the phone: `__yoga2NativeLLM.pickFile` (the app's file picker).
  - Context window: Apple Intelligence 4,096 tokens (measured, `contextSize`; 600 Chinese characters
    are about 500 tokens); Gemini Nano about 4,000 (`getTokenLimit()`, per Google's page). The page in an app
    asks for 4,096 (`src/devices/ai/context-settings.js`; the web page 2,048, an iPhone's web page 1,024),
    the most these two hold.
  - Measured 2026-12-10, the 34 voice sentences there were then, on this Mac ([voice-ai-results.md](voice-ai-results.md)):
    Apple Intelligence right 30, no wrong action, 1.5 s a reply; Gemma 4 (web) right 29, one wrong action.
    Gemini Nano is not measured: neither the Pixel 4 nor the emulator has it.
- **Then Gemma 4 E2B** (Google, Apache 2.0) in the apps. Where neither can run there is
  **no AI**; the fixed voice phrases keep working.
- The order of what to try is in one place: `src/devices/ai/choice.js`, with the model
  files (address, size, checksum, chat format) in `src/devices/ai/llm-models.json`.
- **Web** (browser, `github.io`): **Qwen3.5 0.8B** (487 MB, thinking off) through LiteRT-LM.js
  (`@litert-lm/core` 0.20.1) on WebGPU, `src/devices/ai/litert-web.js` (issue 328, the person 2026-12-13:
  「直接用 Qwen3.5 0.8B 發網頁版」: the 2 GB Gemma 4 got the iPhone page killed). It needs WebGPU with
  16-bit math (`shader-f16`); without it the page says so (`GEMMA_NO_F16`). The model downloads once
  into the browser's Cache API. Tests read it from `.cache/models/` (`run-voice-ai-qa.mjs`). A load failure is remembered
  (`localStorage yoga2.llm.webFailed`) so it is not downloaded again
  (`GEMMA_FAILED_BEFORE`).
- **Apps**: the AI runs in native code (LiteRT-LM) and gives the page
  `window.__yoga2NativeLLM` (contract at the top of `src/devices/ai/native.js`). The app's probe
  says which backends it runs (`backends`); the order is the file's in `llm-models.json`:
  - Android (`backends: npu, gpu, cpu`): **Gemma 4 on the NPU** (only with the
    NPU file made for this chip, e.g. Tensor G5/G6), **then on the GPU, then on the CPU**
    (OnePlus, Snapdragon 8 Elite: a reply 11.3 s on the CPU, 1.8 s on the GPU). On the CPU the
    fixed part of the command prompt is read once and kept.
  - Mac and iPhone (`backends: gpu, cpu`): **Gemma 4 on the GPU (Metal), then the CPU**,
    one shared file `mac/Yoga2/NativeLLM.swift` with LiteRT-LM's Swift API.
    `scripts/litertlm-apple.sh` downloads Google's prebuilt library (v0.20.1, checksum
    checked) into `.cache/litertlm/`; `mac/build.sh` puts the Mac library in
    `Contents/Frameworks`, the iPhone app links it from the local package `ios/LiteRTLM`.
    The Swift API has no raw-text session: the page's messages go in as a conversation
    with the model file's own chat template. The model is kept out of iCloud backup.
  - The app installs without the model, then downloads it on first use, after
    asking (2.6 GB, Wi-Fi advised). A `.litertlm` put by hand in
    `Android/data/<package>/files/models/` (adb push) is used first.
    On Android the page cannot choose what is downloaded (issue 2083): a model's name must be a plain
    file name, and only the files of the app's own copy of `llm-models.json` are fetched, by the address,
    size and checksum written there.
  - Android is done (`NativeLLM.kt`, `llm-shim.js`; verified on a Pixel 4). Mac is done
    (Apple M-series: load about 3 s, a sentence 1–2 s, a command 0.2–0.3 s). iPhone runs
    the same code (built and checked in the simulator; on a real iPhone not yet).
    Windows (`windows/Yoga2/NativeLLM.cs`) calls Google's LiteRT-LM C library
    (`litert-lm.dll` from `litert_lm_c_api` 1.1.0, v0.20.1; `windows/package.sh` and `windows/package.ps1` download it,
    checksum checked) through P/Invoke, GPU then CPU; GitHub Actions runs it on the CPU with
    the model put in the models folder (no GPU there).
  - A load that kills the app is remembered (a marker written before loading) and that
    file and backend are not tried again until the app is updated, or the person presses
    「重試 AI 教練」 or 「重新下載模型」, or chooses a model file (`forget`; the web page the same). An app the person closes or leaves while a model loads did not
    crash: the marker is taken away as it goes (`leaving` in each `NativeLLM`), and on the iPhone a
    try that failed while the app was in the background is not held against the model.
  - The page can let go of the AI at any time (`unload`: the town, a show). A load under way then ends
    at its next step and loads no model; the download itself goes on, and the next load finds it.
    While it comes down the app tells the page about once a second (the page gives up after three
    minutes without a word).
  - 「從本機檔案載入模型」 is offered only where the app has a picker for it (`window.__yoga2LLMPicks`:
    Android). On the others the file goes into the folder below by hand.
    `tests/app-bridges.test.js` checks that each app takes every command the page can send.
- **Only the model is downloaded after install.** Everything else (page, 3D, pose model,
  LiteRT-LM library and its WebAssembly, `dist/vendor/litert-lm`) is inside the app.
- **A model file put in by hand is used first**, read in place, never downloaded:

  | App | Folder | File |
  |---|---|---|
  | Android | `Android/data/io.github.wangchengyeh.yoga2/files/models/` (adb push) | `gemma-4-E2B-it.litertlm` (or a chip's NPU file) |
  | Mac | `~/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support/models/` | `gemma-4-E2B-it.litertlm` |
  | Windows | `%LOCALAPPDATA%\Yoga2\models\` | `gemma-4-E2B-it.litertlm` |
  | iPhone | Files app → Yoga 3D City → `models` | `gemma-4-E2B-it.litertlm` |

  The app lists the folder for the page (`window.__yoga2LocalModels`) and serves the file at
  `./local-models/<name>`; `webCandidates()` in `src/devices/ai/choice.js` puts it before the download.
- **Self-tests run both AIs** where the system has one: first the app's own choice (Apple
  Intelligence / Gemini Nano), then Gemma 4 with the system AI turned off (`--no-system-ai` on the
  Mac and iPhone, intent extra `noSystemAI` on Android). `run-voice-ai-qa.mjs --models system` runs
  the voice sentences through this Mac's Apple Intelligence with the apps' own code
  (`scripts/system-llm-tool.swift` + `SystemLLM.swift`).
- **Tests use a local model file, not the network.** Keep the files in `.cache/models/`
  (gitignored): `node scripts/run-voice-ai-qa.mjs` (the web page) uses
  `.cache/models/<the web file of src/devices/ai/llm-models.json>` (Qwen3.5 0.8B); `mac/test.sh --packed` links the native
  `.cache/models/gemma-4-E2B-it.litertlm` into the app's models folder (`--model-file <path>`
  for another). The Mac self-test then runs fully offline. `run-voice-ai-qa.mjs --download` tests the real download.
- Measured 2026-12-10 ([LiteRT-Mac-Test.md](archive/LiteRT-Mac-Test.md)), 34 sentences:
  Gemma 4 E2B right 31; Pixel 4 CPU 0.9 s a command, M1 CPU 0.4 s.

All four apps behave the same:

- Open in full screen. Camera and voice are asked for when the app is first opened, each on its own, then remembered; refused, one is asked for again only by its button. Windows asks nobody for a desktop program, so there the app asks (`windows/Yoga2/MediaConsent.cs`).
  On Android the questions come one at a time, each answered by its own request (`PermissionQueue.java`,
  issue 1658); listening waits for the microphone's answer, and one refused is not asked again in that run
  but by the person's own press (issue 2797); refused twice, Android asks no more and the page leads to the settings. On the iPhone and the Mac the page is told the round has started while the
  system asks, so its 12 s check does not end it; a round the page ended meanwhile stays ended.
- The page's process ended (no memory, a crash): the page is shown again (iPhone, Windows: loaded again; Android: the
  screen is made again, but not twice within 10 s; the Mac's WebKit does it by itself).
- Minimised on Windows is the background: the page is told, so the lesson waits and the camera closes (`MainForm.cs`).
- 「讓 AI 操作」 is in all four apps ([REMOTE.md](REMOTE.md)): an outside AI works the app over HTTPS, off until the person agrees. On the iPhone and Android an AI in the cloud (Claude, ChatGPT) can come in too, through 雲端中轉站 or 個人中轉站; the Mac and Windows apps have no such way. On the Mac and on Windows an AI on the
  same computer comes in at 127.0.0.1, and is answered while another window is in front. The system's firewall may ask once whether the app may take connections;
  that matters only for an AI on another computer.
- Speech recognition comes from the system (macOS, Android, Windows). A small
  page script (`android/app/src/main/assets/speech-shim.js`, the one copy all
  four apps use; Mac and iPhone load it behind their WebKit message handler)
  gives the page a `webkitSpeechRecognition` backed by the system. Its contract
  (and the voice shim's) is tested in `tests/app-shims.test.js`. Android serves
  the shims and `window.__yoga2App` as the first script of each page it serves
  (`AppHead.java`, issue 1657), so they are there before any page code on every
  WebView, old ones included. On Windows
  `stop()` ends with what was heard so far and `abort()` with `aborted`.
  - Android phones with **no recognition service at all** (Chinese ROMs without Google, e.g. OnePlus
    ColorOS) use the app's own recognizer instead (`LocalSpeech.java`): sherpa-onnx 2.0.4
    (Apache-2.0) with the streaming Chinese model `zipformer-small-ctc-zh-int8-2025-04-01`
    (26 MB, in `assets/asr/`). Its text is Simplified Chinese and is turned into Traditional
    (ICU `Hans-Hant`). `android/package.sh` fetches the library and model into `.cache` (checked
    by sha256); they are not in git. The APK grows about 52 MB. On the Mac, Meijia's voice read
    the 49 test sentences: 41 came out right; it missed words such as 鏡頭 (「盡頭」), 仙人掌,
    繞一圈 and 舞蹈, and heard 墊子 as 電子 (the mishearing list already fixes that one).
- **Fixed phrases first, the rest to the AI** (`window.__yoga2AIControl`). The AI picks one
  app command from `AI_COMMANDS` (`src/coach/talk/voice-controls.js`) and the app runs it
  at once (the web page asks first), or the AI answers. Which phrases: [VOICE.md](VOICE.md).
- A link to another site opens in the person's browser, not in the app. A course pack or a coach's GLB is
  picked in the system's own file screen (Android: `FileChoice.java`; Mac: `runOpenPanelWith`).
  Full screen: F11 on Windows, Control-Command-F on the Mac.

| | Mac | Android | Windows |
|---|---|---|---|
| Code | `mac/` (Swift, WKWebView) | `android/` (Java + Kotlin, WebView) | `windows/` (C#, WebView2) |
| AI | Apple Intelligence when on (macOS 26+), else Gemma 4 E2B, native (Metal GPU), downloaded on first use | Gemini Nano on phones that have it, else Gemma 4 E2B, native, downloaded on first use | Gemma 4 E2B, native (LiteRT-LM C library), downloaded on first use |
| Page served from | `http://127.0.0.1:47123` (in-app server) | `https://appassets.androidplatform.net` | `https://app.yoga2.local` |
| Build | `mac/package.sh` | `android/package.sh` | `windows/package.sh` on the Mac (.NET 8 SDK; MSIX by `windows/msix_pack.py`) |
| Output | `.zip` 81 MB (app 177 MB, 123 MB of it LiteRT-LM) | `.aab` 55 MB (Play), `.apk` 109 MB | `.zip` and `.msix`, no model inside |
| Self-test | `mac/test.sh --packed` | `android/test.sh` (phone or emulator) | in the GitHub build (`--self-test`) |
| Minimum system | macOS 14 | Android 12 | Windows 10 2004 (x64) |

## Self-tests

Each self-test runs inside the app's own web view and writes a JSON report.

| Check | Mac | iPhone | Android | Windows |
|---|---|---|---|---|
| page loads from the app (offline) | ✓ | ✓ | ✓ | ✓ |
| AI control flags, native AI bridge | ✓ | ✓ | ✓ | ✓ |
| speech recognition from the system | ✓ | ✓ | ✓ | ✓ |
| 3D scene ready | ✓ | ✓ | ✓ | ✓ |
| Chinese voice for speech output | ✓ | ✓ | ✓ | |
| full screen, camera on | if allowed | if allowed | ✓ | |
| WebGPU (only reported: the AI is native) | ✓ | ✓ | | ✓ |
| native AI loads and runs sentences | GPU (Metal) | GPU, then CPU | CPU (NPU on its chips) | GPU, then CPU |
| no AI: says so, fixed phrase works | | | ✓ | ✓ |
| level 1 (the first with a show: 第 2 關): show, lesson, back to the map | ✓ | ✓ | ✓ | ✓ |
| no player-made outfits, pets or buildings (#1650) | ✓ | ✓ | ✓ | ✓ |

The model is put in each app's models folder for the test, so nothing is downloaded. The
Android emulator needs 8 GB of memory for the AI (`hw.ramSize`); with less it checks the
"no model fits this device" path. GitHub's Windows machines have no usable GPU, so there the
AI runs on the CPU. The AI on a GPU on Windows needs a real PC.

### Windows on a Mac

`windows/package.sh` builds the same zip and MSIX on a Mac: .NET 8 builds the Windows app
(`EnableWindowsTargeting`), and since makeappx only runs on Windows, `windows/msix_pack.py`
packs the MSIX the way makeappx does and checks every block against AppxBlockMap.xml
(`--verify`). Releases use only this Mac build. The GitHub workflow `windows.yml` is started by hand
to run the self-test on a real Windows machine (it also has makeappx unpack an
`msix_pack.py` package, so the two stay the same); it uploads nothing to a release. Install the SDK once:
`curl -sSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 8.0` (goes to `~/.dotnet`).

The self-test needs Windows. Under Wine (Gcenx `wine-devel` 11.23 on macOS 27; the stable
11.0 hangs at start) with Microsoft's WebView2 runtime, the app opens its page and passes
the page, AI-flags and speech checks, then stops at the 3D scene (WebGL), so the AI is not
reached there.

### The phone's heat (#2262)

The app tells the page how hot the phone is: `window.__yoga2Heat` and an `app-heat` event, `normal`, `fair`, `serious` or `critical`, when a page has loaded and at each change. Android: `HeatBridge.java` from the system's thermal status (none; light and moderate; severe; critical and above). To try it, `adb shell cmd thermalservice override-status 0`…`6`; always end with `adb shell cmd thermalservice reset`. The web version cannot know.

### Measuring a phone (Android)

`scripts/android-perf.mjs` measures what a real phone can do: 3D frames per second at
each 「3D FPS 上限」 and how long the AI takes to answer a voice command. The web view
inspector is only on when the dev version starts in self-test mode, so start it the way
`android/test.sh` does, then:

```sh
PID=$(adb shell pidof io.github.wangchengyeh.yoga2.dev | tr -d '\r')
adb forward tcp:9333 localabstract:webview_devtools_remote_$PID
node scripts/android-perf.mjs 9333 test-results/android/perf.json
```

## Release

How and when to release is written once, in [RULES.md](RULES.md) 「工作方式」 4 (all queued PRs merged, then one release by Agent 1; usually `scripts/merge-release.sh` puts the version on the last PR). Without a change to carry it, `scripts/release.sh X.Y.Z --bump` puts the new version (package.json, the `?v=`
stamps, version.json) on branch `release/vX.Y.Z` and opens a pull request; the script
never pushes main. After that PR is merged (CI passed; Agent 1 merges, [RULES.md](RULES.md) 「工作方式」),
`scripts/release.sh X.Y.Z --publish --android-files android/build/out --team 9TB3JTL899` on
main releases at once: after the unit tests and the web build it tags and creates the GitHub Release,
then builds each app and uploads its files to that release as soon as they are ready.
The Mac self-test, the Android phone test (if a phone is connected) and the voice-AI test
run after the upload; their results are added to the release notes. Usually only the web is released (`--web`: the site and the Release, no app);
the apps catch up (when: [RULES.md](RULES.md) 「工作方式」 5) by running `--publish` again on the newest web release,
which finds the Release already there and only adds the app files, built from that release's own commit
(when `main` has moved on it stops and says what to do: [BUILD-TEST.md](BUILD-TEST.md) 「發布」). Every app is built on
the Mac, Windows too (`windows/package.sh`); GitHub builds nothing for a release. Android files are uploaded
only when signed with the Google Play upload key (`--android-files` with files the person
built, or `--keystore`, which asks the password). `--team` adds the iPhone test build (`.ipa`, signed with the person's Personal Team: it
installs only on their registered iPhones). Without `--publish` it is a dry run.

## Store submission: what each store needs

Which version goes, what is still missing, the age rating and the Microsoft Store texts: [STORE.md](STORE.md).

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
   microphone, local server, Downloads, reading a file the person picks).

**Google Play** (Play Console, USD 25 once)

1. An upload key: `keytool -genkeypair -v -keystore yoga2-upload.jks -alias
   upload -keyalg RSA -keysize 2048 -validity 10000`. Keep it outside the repo.
2. `android/package.sh --keystore ~/Documents/Claude/keys/yoga2-upload.jks`: it asks the
   password without showing it and prints which key signed the `.aab` → upload the `.aab`.
   keytool need not be on PATH (`android/find-keytool.sh` looks in JAVA_HOME and beside
   `java`; without it openssl reads the certificate).
3. Play App Signing on; the data safety form: exactly as `docs/STORE_ANDROID.md` section 4 says.
   It is written there only.

**Microsoft Store** (Partner Center, free for individuals)

1. Reserve the name; copy the Identity Name and Publisher into
   `windows/msix/AppxManifest.xml`.
2. Upload the `.msix` that `windows/package.sh` built on the Mac (it is also on the GitHub Release); the Store signs it.

**All stores**: the privacy policy page (`privacy.html`: camera and AI on the device, speech on the
device where supported, only 「回報問題」 and a second tap on 「回報這句」, which sends one AI answer, send anything; and, only once the person turns on 「讓 AI 操作」 and agrees, what the outside AI they connected takes), screenshots, a short and a long description, an age rating.
Every app takes nothing made for one player (`src/flow/custom.js`): no outfit, building or pet upload, no
building downloaded.

## Name

The name everywhere a person reads it (web title and header, README, privacy policy, stores, app windows, and under the icon on a phone's home screen):
**Yoga 3D City** (the person, 2026-12-24: 「Yoga 3D city」), with 「一個身心靈放鬆的地方」 under it.
"Yoga2" stays only as the code's name: the repository, the app ids, file names and the web address.

發版時 App 的自我測試預設不跑，要用 `YOGA2_APPLE_TESTS=1`、`YOGA2_ANDROID_PHONE_TEST=1` 打開：[BUILD-TEST.md](BUILD-TEST.md)。
