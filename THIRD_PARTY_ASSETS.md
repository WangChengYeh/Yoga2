# Third-party assets

## Luna character (derived from Grab3D)

- Source: [Woman Base Mesh](https://grab3d.com/models/characters/woman-base-character/), Grab3D, CC0-1.0.
- [Rigged original GLB](https://grab3d.com/dl/woman-base-character-rigged/woman-base-character-rigged.glb); source license and AI-assisted creation disclosure preserved in `public/models/LUNA-LICENSE.txt`.
- Origin: AI-assisted base and textures, cleaned and rigged by Grab3D; adapted for Yoga2.
- Bundled derivative: `public/models/luna-v2.glb`, about 2.2 MB, 38,000 triangles, base color texture 2048px, normal texture 1024px, roughness texture 512px (exact bytes and SHA-256 in `public/models/luna-source.json`).
- Modifications: mesh simplification on a welded surface, a new texture layout with colour, normal and roughness baked from the full source, canonical joint names, consolidated head weights, bone-heat weights around the hips, smoothed shoulder weights, jawOpen morph, reduced metallic glare, removed unused animation.
- Source/output SHA-256 and reproducible Blender command: `public/models/luna-source.json`; build recipe: `scripts/build-coach.py`.
- Both GitHub Pages and self-contained builds serve the derivative from this site. The former temporary Michelle asset is no longer loaded or distributed by this version.
- Yoga2 procedural movements have not been reviewed as professional yoga instruction.

## Three.js

- Version: 0.180.0, MIT license, copyright Three.js authors.
- The build includes the upstream license at `dist/vendor/THREE-LICENSE.txt`.
- The `dist/` build serves browser modules from the same origin. The root GitHub Pages entry uses the same version pinned on jsDelivr, and loads the bundled Luna character from this site.

## MediaPipe Tasks Vision and Pose Landmarker Lite

- SDK: `@mediapipe/tasks-vision` 1.3.0, Apache-2.0; [upstream](https://github.com/google-ai-edge/mediapipe).
- [Official Pose Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js).
- Model: Google Pose Landmarker Lite, float16, version 1, downloaded from `storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`.
- SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`.
- The model is excluded from Git and verified when building. GitHub Pages downloads fixed-version SDK/WASM and model resources only when the user enables observation; the self-contained build includes them locally. Camera images are not uploaded to these providers.

## html2canvas (M8)

- html2canvas 1.4.1, MIT license, pinned npm dependency. [Source](https://github.com/niklasvh/html2canvas).
- Used locally in the browser to rasterize the practice stage and controls; no images are sent to this library's provider. Pages loads the pinned JavaScript from jsDelivr; the build bundles it. Only an explicit diagnostic report uploads captured images to GitHub.

## Local AI (v0.12)

- Gemma 4 E2B (instruction-tuned), the `.litertlm` builds from https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm (exact files, sizes and SHA-256 in `src/devices/ai/llm-models.json`). Downloaded on the device after the person agrees; never in this repository or in an app package. Model license and use terms: as stated on that model card.
- LiteRT-LM (Apache-2.0, https://github.com/google-ai-edge/LiteRT-LM): `@litert-lm/core` 0.20.1 in the browser (jsDelivr on Pages, bundled in the build) `com.google.ai.edge.litertlm:litertlm-android` 0.20.1 in the Android app, and the prebuilt `CLiteRTLM` library with its Swift API (v0.20.1) in the Mac and iPhone apps (downloaded by `scripts/litertlm-apple.sh`, not in git), and `litert-lm.dll` from `litert_lm_c_api` 1.1.0 (v0.20.1) in the Windows app (downloaded by `windows/package.ps1`).

