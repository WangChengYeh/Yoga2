# Third-party assets

The project's own code is under the MIT license ([LICENSE](LICENSE)). Luna, the app's name and its pictures are the author's and all rights are reserved ([LICENSE-LUNA.md](LICENSE-LUNA.md)). Below: what comes from others. The whole license texts are inside every app and on the site: [public/licenses/OTHERS.txt](public/licenses/OTHERS.txt), [public/licenses/APACHE-2.0.txt](public/licenses/APACHE-2.0.txt) and the `vendor/` folder.

## What Luna is built on

Luna (`public/models/luna-v2.glb`, since 2026-12-13) was made by the author in the [Avatar project](https://github.com/WangChengYeh/Avatar) (avatar_001, Release 1.7): a MakeHuman body shaped with its sliders, fitted to the author's pictures of her, textured from them, and rigged. What was changed here since is in `public/models/luna-source.json`. The author's own part is kept ([LICENSE-LUNA.md](LICENSE-LUNA.md)). These parts come from others, were changed in shape and colour, and keep their own terms:

| Part | From | By | License |
|---|---|---|---|
| Body, teeth, eyes, eyelashes, eyebrows | [MakeHuman](https://static.makehumancommunity.org/about/license.html) core assets | Data Collection AB, Joel Palmius, Jonas Hauquier | CC0 |
| Top | `punkduck_sport_bra`, [Underwear 02](https://static.makehumancommunity.org/assets/assetpacks/underwear02.html) — changed: recoloured (lavender, 2026-12-22) | punkduck | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Hair (bun) | `rehmanpolanski_hair_bun_brown`, [Hair 01](https://static.makehumancommunity.org/assets/assetpacks/hair01.html) | Rehman Polanski | CC0 |
| Shorts | made in the Avatar project from the MakeHuman body | the author | |

The hair is used under CC0, as MakeHuman Community publishes it: on the pack's page (read 2026-12-16) and in the pack's own record, `packs/hair01.json` (`"license": "CC0"`; pack downloaded 2026-12-03, SHA-256 `49445d69848a313ec41a9970f6a0fe4bcf925c9f1c6ef40a76f119c2e07940c9`). It was adapted from MakeHuman's own Ponytail01. A comment at the top of its `.mhclo` file still names AGPL3.

Before 2026-12-13 the coach was made from Grab3D's [Woman Base Mesh](https://grab3d.com/models/characters/woman-base-character/) (CC0-1.0, AI-assisted). Those files are in the history of this repository and remain CC0.

## The coaches in the Cosplay 館

- 阿橘 (`public/coaches/orange.glb`): a MakeHuman body (core assets, CC0) reshaped by the author's program (`scripts/coach/`); the fur is drawn by the program.
- 阿中 (`public/coaches/man.glb`): nobody real. A MakeHuman body, skin and hair (`young_asian_male`, `short02`: core and system assets, CC0); the face and the strands of the hair come from pictures of an invented man made with ChatGPT for this project (issue 805); the tank top and shorts are cut from the body by the author's program.
- 大肥魚 (`public/coaches/da-fei-yu.glb`, `da-fei-yu.webp`, `da-fei-yu-ref.jpg`): a fan character, not an official DeepSeek one. License of these three files: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — not the project's MIT license; no commercial use. Changed: made into a 3D coach model for this project.
  - The original character 溟月: by 上善无形, who wrote that it is under CC BY-NC-SA 4.0 ([post of 2026-08-02](https://www.bilibili.com/opus/1231977657712771073), read 2026-12-31; license: https://creativecommons.org/licenses/by-nc-sa/4.0/).
  - The maid outfit and the whale parts: by ZipZipPipe, who wrote that 大肥鱼 is under CC BY-NC-SA 4.0 and may not be made commercial in any form ([post edited 2026-09-20](https://www.bilibili.com/opus/1247156596114456581), read 2026-12-31; license: https://creativecommons.org/licenses/by-nc-sa/4.0/).
  - The chibi look: by 这个刀子真甜, as a [fan site](https://aigengtu.com/whale-chan) says (read 2026-12-31). No post by the artist and no license of its own for this look was found. It is adapted from the two works above, so we treat it as under the same license, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). That is our reading, not the artist's word (ChengYeh, 2027-01-01: 「把它想成是继承原来的要求」).
  - The three terms and how we follow them (ChengYeh, 2027-01-01: 「完全遵守这几个要求」): **credit** — the authors are named here and in the app (⋯ menu, 關於與授權); **non-commercial** — the app is free, with no ads and no purchases; **share alike** — the three files above have the same license.
  - **Take her out first** before the app costs money, sells anything or shows ads, and before a video with her in it is monetized: the license does not allow it.

## Scans in the venues

- Poly Haven, CC0: every one is listed in [public/shows/CREDITS.md](public/shows/CREDITS.md).

## The taxi

- Car Kit by Kenney, CC0: `public/models/taxi/KENNEY-LICENSE.txt`.

## Three.js

- Version: 0.180.0, MIT license, copyright Three.js authors.
- The build includes the upstream license at `dist/vendor/THREE-LICENSE.txt`.
- The `dist/` build serves browser modules from the same origin. The root GitHub Pages entry uses the same version pinned on jsDelivr, and loads Luna from this site.

## MediaPipe Tasks Vision, Pose Landmarker Lite and Face Landmarker

- SDK: `@mediapipe/tasks-vision` 1.3.0, Apache-2.0; [upstream](https://github.com/google-ai-edge/mediapipe).
- [Official Pose Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js).
- Model: Google Pose Landmarker Lite, float16, version 1, downloaded from `storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`.
- SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`.
- Model: Google Face Landmarker, float16, version 1 (for whether the mouth moves), from `storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`; [documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js).
- SHA-256: `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.
- The library's LICENSE and NOTICE go along in `vendor/mediapipe/`.
- Both models are excluded from Git and verified when building. GitHub Pages downloads fixed-version SDK/WASM and model resources only when the user enables observation; the self-contained build includes them locally. Camera images are not uploaded to these providers.

## MediaPipe canonical face model

- `tools/coach-glb/canonical_face_model.obj`, unchanged, Apache-2.0, copyright The MediaPipe Authors; [source](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj), [license](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE).
- SHA-256: `8bac80443397e113f41a8b565ea72c59390bc031d9defab289dba7bc0c54e618`.
- Only a tool measures Luna's face against it (`tools/coach-glb/face_depth.py`); it is in no app and not on the site.

## html2canvas (M8)

- html2canvas 1.4.1, MIT license, pinned npm dependency. [Source](https://github.com/niklasvh/html2canvas).
- Used locally in the browser to rasterize the practice stage and controls; no images are sent to this library's provider. GitHub Pages serves the pinned JavaScript from the site's own `vendor/` folder (#1597); the build bundles it. Only an explicit diagnostic report uploads captured images to GitHub.

## Local AI (v0.12)

- Gemma 4 E2B (instruction-tuned), the `.litertlm` builds from https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm (exact files, sizes and SHA-256 in `src/devices/ai/llm-models.json`). Downloaded on the device after the person agrees; never in this repository or in an app package. Model license and use terms: as stated on that model card.
- Qwen3.5 0.8B (Apache-2.0, Alibaba's Qwen team; base model https://huggingface.co/Qwen/Qwen3.5-0.8B), the web page's model: the `.litertlm` build from https://huggingface.co/litert-community/Qwen3.5-0.8B (exact file, size and SHA-256 in `src/devices/ai/llm-models.json`). Downloaded on the person's device only after they allow it; not in Git.
- LiteRT-LM (Apache-2.0, https://github.com/google-ai-edge/LiteRT-LM): `@litert-lm/core` 0.20.1 in the browser (bundled in the build) `com.google.ai.edge.litertlm:litertlm-android` 0.20.1 in the Android app, and the prebuilt `CLiteRTLM` library with its Swift API (v0.20.1) in the Mac and iPhone apps (downloaded by `scripts/litertlm-apple.sh`, not in git), and `litert-lm.dll` from `litert_lm_c_api` 1.1.0 (v0.20.1) in the Windows app (downloaded by `windows/package.ps1`).

## Pictures of MakeHuman's assets

`docs/coaches/catalog.jpg` and `docs/coaches/examples.jpg` show hair, clothes and skins of MakeHuman's system assets pack (CC0). The pack itself is not in this repository: `npm run coach-assets` downloads it for someone making a coach ([coaches/README.md](coaches/README.md)).

## Speech recognition in the Android app

- sherpa-onnx 2.0.4 (Apache-2.0, https://github.com/k2-fsa/sherpa-onnx), the static-link Android library, for phones with no speech service (Chinese ROMs without Google).
- Its Chinese model `sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01` (from sherpa-onnx's own releases, Apache-2.0), `model.int8.onnx` and `tokens.txt` only, inside the Android app. Both are fetched and checked by SHA-256 in `android/fetch-speech.sh`; neither is in Git.
- Inside the library: ONNX Runtime (MIT), KISS FFT (BSD-3-Clause), utf8proc (MIT), JSON for Modern C++ (MIT), hclust-cpp (BSD-2-Clause), Eigen (MPL-2.0), and kaldi-native-fbank, kaldi-native-io, kaldifst, kaldi-decoder, kaldi-hmm-gmm, simple-sentencepiece and OpenFst (Apache-2.0). espeak-ng (GPL) has not been in it since 2.0.0 (read in 2.0.4's build files and library, 2026-12-26). Before a new version is taken, look again.

## Other libraries in the Android app

- ML Kit GenAI Prompt (`com.google.mlkit:genai-prompt` 1.0.0): asks whether the phone has Gemini Nano. Under [Google's ML Kit terms](https://developers.google.com/ml-kit/terms), not an open license.
- ZXing core 3.5.3 (Apache-2.0, https://github.com/zxing/zxing), reads the QR code on the computer's page (`QrText.java`). From Maven Central, checked by SHA-256 at each build (`android/app/build.gradle`); not in Git.
- AndroidX (`androidx.webkit` 1.18.0 and what it brings) and the Kotlin libraries: Apache-2.0.

## In the Windows app

- Microsoft Edge WebView2 SDK (`Microsoft.Web.WebView2` 1.0.3485.44): BSD-3-Clause, copyright Microsoft Corporation. The WebView2 Runtime itself is part of Windows, not in the app.
- .NET 8 runtime and Windows Forms: MIT, copyright .NET Foundation and Contributors. Their notices: `windows/licenses/`, put in the app as `licenses/`.
