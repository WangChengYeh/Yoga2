# 測試與驗收

v0.13.1。以前的測試表與各版數量在 [archive/TESTING-history.md](archive/TESTING-history.md)；執行紀錄見 [VALIDATION](logs/VALIDATION.md)。

## 每次推送（GitHub 自動跑，`.github/workflows/pages.yml`）

```sh
npm ci
npm run check                 # 語法檢查 + Node 單元測試（464 項，約 2 秒）
npm run build                 # 靜態網站 dist/；index.html 必須和 src 同步
npm run test:settings-layout  # Chromium：全螢幕設定選單 6 種版面
npm run test:coach-render     # Chrome：第一次開網站，教練有畫出來（截圖留在 CI）
npm run test:pose-photo       # 真的照片跑 MediaPipe 骨架（需要 Python 3.12）
```

`test:coach-render` 用全新的瀏覽器設定檔（上次存的教練 GLB 不會換掉 Luna），等 3D 準備好，再數畫面上半中間「不是背景」的像素。教練藏起來時是 0，會失敗。也檢查沒有要求已移除的學員模型。

Windows 版可以在 Mac 上用 `windows/package.sh` 建置；在真的 Windows 上自我測試要手動執行 GitHub Actions `windows.yml`（那台電腦沒有能用的 GPU，AI 用 CPU 跑一句）。

## 只能在本機跑（要真的裝置或模型檔）

| 指令 | 驗什麼 |
|---|---|
| `mac/test.sh [--packed] [--ai system\|gemma]` | Mac App 在自己的 WebKit 裡：頁面、macOS 語音辨識、3D、中文語音、本機 AI 跑兩句；有 Apple Intelligence 時跑兩次（Apple 內建 AI 一次、Gemma 4 一次）；WebGPU 只回報 |
| `node scripts/android-self-test.mjs` | 接上的 Android 手機：語音輸出（TextToSpeech）、麥克風聽到手機自己說的「慢一點」、原生 AI |
| `npm run qa:voice-ai` | 34 句語音指令經過真的 Gemma 4（`.cache/models/` 的模型檔），結果寫到 [voice-ai-results.md](voice-ai-results.md)；加 `-- --models web,system` 也跑這台 Mac 的 Apple Intelligence（用 App 自己的 `SystemLLM.swift`，經 `scripts/system-llm-tool.swift`） |
| `node scripts/run-loop-qa.mjs` | 教練跑完課程，畫面交給真的 MediaPipe，正式的姿勢判斷讀結果（[LOOP_QA.md](LOOP_QA.md)） |

iPhone：`ios/test.sh` 在模擬器跑自我測試；`.ipa` 只能裝在登記過的手機上。各 App 的建置和測試指令見 [BUILD-TEST.md](BUILD-TEST.md)。

## 單元測試對照（`tests/`）

| 範圍 | 測試檔 |
|---|---|
| 教練、動作、場景 | `character-asset`、`rig`、`motion`、`mouth`、`practice-scene`、`practice-stage`、`practice-layout`、`stage-lighting`、`auto-framing`、`coach-glb`、`glb-upload` |
| 課程 | `course`、`course2`、`courses` |
| 相機與姿勢 | `camera-session`、`camera-settings`、`camera-preview-layout`、`pose-core`、`pose-rules`、`pose-evaluation`、`pose-score`、`pose-panel-evaluation`、`pose-debug`、`pose-worker`、`skeleton`、`coach-context` |
| 語音 | `voice-controls`、`voice-intents`、`voice-session`、`voice-guidance-panel`、`hint-speech`、`hint-display`、`hint-manager`、`guidance`、`default-media` |
| 本機 AI | `local-ai`、`native-llm`、`litert-web`、`llm-choice`、`ai-context-settings` |
| 效能與診斷 | `workload-scheduler`、`workload-budget`、`performance-policy`、`task-performance`、`task-performance-panel`、`gpu-completion`、`gpu-memory-tracker`、`webgl-memory`、`memory-diagnostics`、`runtime-log`、`activity-log` |
| 回報與更新 | `report`、`report-panel`、`github-app-report`、`update`、`update-entry`、`fullscreen`、`fullscreen-tools` |

還沒有直接測試：`pose-worker.js`（背景執行緒的接線）。
