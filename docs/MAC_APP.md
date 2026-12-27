# Yoga2 for Mac

A Mac app that carries the Yoga2 page, the 3D coach and the pose model. The AI is
macOS's own Apple Intelligence when it is turned on (macOS 26+, nothing to download,
`SystemLLM.swift`); otherwise Gemma 4 E2B (2.6 GB), which is not inside: the app downloads
it on first use, or uses a `.litertlm` file put in its models folder (see `main.swift`).
It then runs offline.

## What it does

- Opens in full screen; the page opens in its fullscreen view.
- Camera and voice are asked for when the app is first opened, each on its own; one that is refused stays off and is
  asked for again only by its button (macOS asks for camera, microphone and speech recognition).
- Speech recognition comes from macOS (`SpeechBridge.swift`), on the Mac when
  the language allows.
- What is said goes the same way as in the other apps: fixed phrases first, the rest to the AI
  (`window.__yoga2AIControl`; [VOICE.md](VOICE.md)).
- The files are served from inside the app on `http://127.0.0.1:47123`
  (`LocalServer.swift`). The AI runs natively (`NativeLLM.swift`, LiteRT-LM); the model it
  downloads stays in the `models` folder of the app's Application Support (`main.swift`) across launches.
- A course pack or a coach's GLB is picked in macOS's own file panel (`main.swift`, `runOpenPanelWith`).
- The menu bar has About, Quit, Reload (Command-R), Full Screen (Control-Command-F) and the editing commands.
  A link to another site opens in the person's browser.
- What comes in goes by one set of rules, the same file in the iPhone app (`AppGuard.swift`): only the app's own pages load (in a frame too),
  the server inside answers only requests addressed to it, and an AI model is downloaded only from the list packed in the app.

## Build

```sh
mac/build.sh                    # app shell only (~200 KB), opens the public site
mac/package.sh                  # the app with the web files + zip for a release
```

`mac/package.sh` runs `npm run build`, packs `dist/` into
`Yoga2.app/Contents/Resources/web`, signs it ad hoc and zips it.

Settings for a shell-only build (Terminal):

```sh
defaults write io.github.wangchengyeh.yoga2.mac url http://127.0.0.1:8094/
```

## Test

```sh
mac/package.sh && mac/test.sh --packed                 # the app as released, offline
npm run build && mac/test.sh                          # shell build on the local build
mac/test.sh --live                                    # shell build on the public site
```

The self-test (`SelfTest.swift`) runs inside the app's own WebKit view and writes
`test-results/mac/self-test.json`:

| Check | What passes |
|---|---|
| page loads | the page from inside the app (`127.0.0.1`) |
| AI control flags | AI control on, the page knows it runs in the Mac app |
| speech recognition comes from macOS | the page's `webkitSpeechRecognition` is the app's bridge |
| 3D scene ready | the coach is loaded |
| WebGPU (not needed by the AI) | only reported: the AI runs natively (LiteRT-LM, Metal) |
| speech output | a Chinese voice (waits up to 15 s for the voice list) |
| Apple Intelligence (system AI) | only reported: whether macOS's own AI is there (macOS 26+, turned on) |
| local AI loads | the AI is ready: Apple Intelligence when it is on, else Gemma 4 (the second pass, `--no-system-ai`, always Gemma 4) |
| AI runs a sentence | 「太快了我跟不上」 → slower, 「速度恢復正常」 → 1× |
| camera in the page | only when macOS already allows the camera |
| zh-TW speech recognizer | available, on-device |
| level 1: show, lesson, back to the map | the first level with a show (第 2 關): in, its show, its lesson, out again |
| no player-made outfits, pets or buildings in the app | the app asks for none and has none (#1650) |

`--packed` blocks every load that is not from `127.0.0.1` (a WebKit content rule),
so a pass shows the app works offline. A self-test never makes macOS ask for
permissions; it reports what is allowed. It is opened through LaunchServices
(`open -W`) so macOS applies privacy checks to Yoga2 itself.

## Results

See [VOICE.md](VOICE.md) for how well each model picks commands.
