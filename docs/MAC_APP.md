# Yoga2 for Mac

A Mac app that carries everything: the Yoga2 page, the 3D coach, the pose
model, the WebLLM library and the AI model. It needs no download and works
offline. The web version downloads the AI model the first time.

## What it does

- Opens in full screen; the page opens in its fullscreen view.
- Camera and voice are on from the start (macOS asks once for camera,
  microphone and speech recognition).
- Speech recognition comes from macOS (`SpeechBridge.swift`), on the Mac when
  the language allows.
- **Every sentence goes to the AI** (`window.__yoga2AIControl`): the AI picks one
  app command and the app runs it at once, or it answers. No fixed phrase rules.
  The commands the AI can use are listed in `AI_COMMANDS` (`src/voice-controls.js`);
  it can do nothing else.
- The files are served from inside the app on `http://127.0.0.1:47123`
  (`LocalServer.swift`). The port stays the same, so the AI copies its model into
  its own cache only on the first launch.

## Build

```sh
mac/build.sh                    # app shell only (~200 KB), opens the public site
mac/package.sh --model 3B       # offline app with the 3B model + zip for a release
```

`mac/package.sh` runs `scripts/prepare-app-ai.mjs` (WebLLM library from npm, model
weights from Hugging Face, WebGPU program from mlc-ai; sizes checked against the
model's file list; kept in `.cache/app-ai`), `npm run build`, packs `dist/` and the
AI into `Yoga2.app/Contents/Resources/web`, signs it ad hoc and zips it.

Settings for a shell-only build (Terminal):

```sh
defaults write io.github.wangchengyeh.yoga2.mac aiModel 3B          # 0.5B, 1.5B or 3B
defaults write io.github.wangchengyeh.yoga2.mac url http://127.0.0.1:8094/
```

## Test

```sh
mac/package.sh --model 3B && mac/test.sh --packed     # the app as released, offline
npm run build && mac/test.sh                          # shell build on the local build
mac/test.sh --live                                    # shell build on the public site
```

The self-test (`SelfTest.swift`) runs inside the app's own WebKit view and writes
`test-results/mac/self-test.json`:

| Check | What passes |
|---|---|
| page loads | the page from inside the app (`127.0.0.1`) |
| AI control flags | AI control on, the packed model size |
| speech recognition comes from macOS | the page's `webkitSpeechRecognition` is the app's bridge |
| 3D scene ready | the coach is loaded |
| WebGPU | an adapter (the AI needs it) |
| speech output | a Chinese voice |
| local AI loads | the AI is ready |
| AI runs a sentence | 「太快了我跟不上」 → slower, 「速度恢復正常」 → 1× |
| camera in the page | only when macOS already allows the camera |
| zh-TW speech recognizer | available, on-device |

`--packed` blocks every load that is not from `127.0.0.1` (a WebKit content rule),
so a pass shows the app works offline. A self-test never makes macOS ask for
permissions; it reports what is allowed. It is opened through LaunchServices
(`open -W`) so macOS applies privacy checks to Yoga2 itself.

## Results

See [VOICE.md](VOICE.md) for how well each model picks commands.
