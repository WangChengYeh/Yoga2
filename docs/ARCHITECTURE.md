# 多平台架構：網頁與四個 App 的語音、AI、3D

更新日期：2026-12-22。這份文件說明現在怎麼做、哪裡不一致、建議怎麼收斂。細節在 [APPS.md](APPS.md)、[VOICE.md](VOICE.md)。

## 一句話

**一份網頁做所有畫面和邏輯，每個平台只補「網頁做不到或做不好」的四樣東西：聽、說、想、存檔。** 3D、相機姿勢、小鎮和關卡全部留在網頁裡。

```
┌──────────────────────── 網頁（src/，一份程式）────────────────────────┐
│ 課程（課程包，文字檔）、教練 3D（three.js + luna-v2.glb）、           │
│ 相機姿勢（MediaPipe，2D 點 + 3D 關節）、小鎮與關卡（表演、場地）、    │
│ 語音流程（voice-session.js）、指令（voice-intents / voice-controls / │
│ AI_COMMANDS）、AI 的選擇順序（choice.js）、提示、評分、回報、截圖 │
└──────┬──────────────┬──────────────┬──────────────────┬──────────────┘
       │ 聽            │ 說            │ 想                │ 存檔
       │ webkitSpeech- │ speech-       │ window.           │ save-file.js →
       │ Recognition   │ Synthesis     │ __yoga2NativeLLM  │ App 的存檔橋
┌──────┴──────────────┴──────────────┴──────────────────┴──────────────┐
│ 殼：Mac（WKWebView）、iPhone（WKWebView）、Android（WebView）、        │
│ Windows（WebView2）、或瀏覽器本身                                      │
└───────────────────────────────────────────────────────────────────────┘
```

殼把原生功能做成**跟瀏覽器一樣的介面**塞進網頁（shim）。網頁平常只看介面在不在；要知道在哪個 App 時，只問 `src/devices/platform/index.js` 的 `appOf()`（殼設 `window.__yoga2App`，Android、Windows 的頁面另外由固定網址認出來，#1657）。

## App 和網頁不一樣的地方（2026-12-21 起，為了上架）

同一份網頁，在四個商店 App 裡有幾件事不同。每一件都只有一條規則，寫在 [RULES.md](RULES.md)：

| 事情 | 網頁版 | 四個商店 App | 規則在哪 |
|---|---|---|---|
| 玩家自己的造型、寵物照片、建築（連主機） | 有 | 沒有，只有 App 帶的；不連主機的 `/api/outfit`、`/api/pet`、`/api/building`、`/api/player` | `src/flow/custom.js` |
| 本機匯入（課程包、教練 GLB） | 存在這個瀏覽器 | 只存在手機或電腦上，不送主機；課程包只能是資料 | `src/flow/pack-panel.js`、`src/coach/model/coach-glb.js` |
| AI 模型 | Qwen3.5 0.8B（WebGPU） | Gemma 4 E2B（原生 LiteRT-LM）；有內建 AI 的直接用 | `src/devices/ai/choice.js` |
| AI 下載前怎麼問 | 網頁的「允許下載 AI 模型」按一次，記住 | 一樣由網頁的按鈕問，App 不跳自己的對話框（#1661） | `src/devices/ai/native.js`、`runner.js` |
| 開發者選項 | 預設開 | 預設關（效能、強制開骨架、AI 原始診斷都藏起來，#1577） | `src/devices/platform/developer.js` |
| 文字和提示 | 「重新整理頁面」 | 「關掉 App 再重新打開」 | `inApp()`，`src/devices/platform/index.js` |
| 權限被拒之後 | 告訴人去瀏覽器設定 | iPhone、Android 直接打開 App 在系統設定的頁面；Windows 由 App 再問一次；Mac 說到哪裡打開（#1588） | `src/devices/platform/permission-help.js` |
| 測試參數（--self-test、--report-to） | 無 | 開發版和 TestFlight 收，App Store 版不收 | `ios/Yoga2/PracticeView.swift`（`takesTestArguments`） |

## 現況：每個平台的每一樣是誰做的

| | 聽（語音轉文字） | 說（教練的聲音） | 想（AI） | 存檔（除錯包、螢幕照、課程包） | 3D、相機姿勢 |
|---|---|---|---|---|---|
| 瀏覽器 | 瀏覽器的 `webkitSpeechRecognition` | 瀏覽器的 `speechSynthesis` | Qwen3.5 0.8B，LiteRT-LM.js，WebGPU（要 `shader-f16`） | 連結下載 | 網頁 |
| Mac | `SFSpeechRecognizer`（`mac/Yoga2/SpeechBridge.swift`） | WebKit 的 `speechSynthesis` | Apple 內建 AI → Gemma 4（GPU → CPU），`NativeLLM.swift` | `WKDownload` → 「下載」資料夾（`main.swift`） | 網頁 |
| iPhone | `SFSpeechRecognizer`（`ios/Yoga2/SpeechBridge.swift`） | App 播放：`tts-shim.js` → `AVSpeechSynthesizer` → 和麥克風同一個 `AVAudioEngine`（回音消除） | 同 Mac（共用 `NativeLLM.swift`、`SystemLLM.swift`） | 分享選單（`SaveFileBridge`，`PracticeView.swift`） | 網頁 |
| Android | 有 Google 辨識：`SpeechRecognizer`；沒有（中國版）：App 內建 sherpa-onnx（`LocalSpeech.java`） | `tts-shim.js` → Android `TextToSpeech`（WebView 沒有 `speechSynthesis`） | Gemini Nano → Gemma 4（NPU → GPU → CPU），`NativeLLM.kt` | 手機的「下載」（`FileBridge.java`，MediaStore） | 網頁 |
| Windows | `Windows.Media.SpeechRecognition`（`SpeechBridge.cs`） | WebView2 的 `speechSynthesis` | Gemma 4（GPU → CPU），`NativeLLM.cs`（LiteRT-LM C 函式庫） | WebView2 自己的下載 | 網頁 |

網頁從哪裡來：瀏覽器用 GitHub Pages；App 裡的網頁跟著 App 一起裝，離線也能開，由 App 自己供應：iPhone、Mac 是 App 內的小伺服器（`LocalServer`，`http://127.0.0.1:<port>/`，只回答寫給它的請求；能載入哪些頁面、下載哪些 AI 模型，都在 `AppGuard.swift`），Android 是 `WebViewAssetLoader`（`https://appassets.androidplatform.net`），Windows 是 WebView2 的虛擬主機（`https://app.yoga2.local`）。小鎮和關卡的場地、表演檔案很大，網頁在進關卡前才下載，App 裡都已經裝好（[PLAY_LEVELS.md](PLAY_LEVELS.md)）。

共用的部分：

- **3D**：three.js 0.180、`WebGLRenderer`、一個 `luna-v2.glb`（12.3 MB；換成阿橘、阿中或自己的 GLB 時是那一個檔）。五個平台完全一樣，沒有原生 3D。
- **相機姿勢**：MediaPipe `pose_landmarker_lite`（6 MB），在網頁裡跑。前彎、深蹲、轉身、弓步用它的 3D 關節（`worldLandmarks`）量角度（[POSE_EVALUATION.md](POSE_EVALUATION.md)）。
- **課程**：瑜伽館的課程是課程包（`yoga2-course-pack/1`，JSON 文字檔），內建的在 `src/courses/packs/`，上傳的存在本機，五個平台一樣（[src/courses/README.md](../src/courses/README.md)）。
- **小鎮與關卡**：地圖、場地、表演都是 three.js，在網頁裡（[PLAY_LEVELS.md](PLAY_LEVELS.md)）。手機用小一號的圖。
- **AI 的選擇順序**：只寫在 `src/devices/ai/choice.js`（手放進 App `models` 資料夾的模型檔 → 內建 AI → NPU → GPU → CPU，已下載的先於要下載的），模型清單在 `src/devices/ai/llm-models.json`。殼只回答「我有什麼」（probe）和照清單試。
- **內建的直接用，要下載才問**（人，2026-12-10：「如果内建的就直接使用，如果要额外下载才要问」）：系統自己的 AI（Apple Intelligence、Gemini Nano 已就緒）直接用，不跳問題；只有要另外下載的（Gemma 4 約 2.6 GB、Gemini Nano 還要下載）才問人。Apple 的模型還在準備時等它，不改問 Gemma。新加的 AI 來源也照這條。
- **AI 引擎**：四個 App 都是 Google 的 LiteRT-LM（Kotlin、Swift、C），同一個 Gemma 4 的 `.litertlm` 檔；網頁用 LiteRT-LM.js 跑 Qwen3.5 0.8B（2 GB 的 Gemma 4 會讓 iPhone 的網頁被關掉，issue 328）。

## 為什麼這樣分

| 東西 | 放哪裡 | 理由（量過的） |
|---|---|---|
| 畫面、課程、3D、姿勢 | 網頁 | 一份程式五個平台；three.js 和 MediaPipe 在 WebView 裡夠快，改一次全部生效 |
| AI | 原生 | WebView 的 WebGPU 不可靠：Pixel 4 沒有 `shader-f16`，一句指令要 25–38 秒；原生可以用 NPU／GPU（OnePlus：CPU 11.3 秒 → GPU 1.8 秒），也才用得到系統內建 AI |
| 聽 | 原生 | WKWebView、Android WebView、WebView2 都沒有可用的 `webkitSpeechRecognition` |
| 說 | 看平台 | Android WebView 沒有 `speechSynthesis`，一定要原生；iPhone 為了回音消除用原生；Mac、Windows 用 WebView 的 |
| 存檔 | 原生 | iPhone、Android 的 WebView 不能下載檔案（人，2026-12-12：「ZIP 無法下載」）；網頁一律呼叫 `src/devices/platform/save-file.js`，有 App 的存檔橋就交給 App |

## 不一致的地方（現在的問題）

1. **「說」有三種做法**：WebView 自己說（Mac、Windows、瀏覽器）、Android `TextToSpeech`、iPhone `AVAudioEngine`。同一句話在各平台的開始／結束事件時間不同，回音行為也不同。
2. **回音消除各做各的**：iPhone 靠同一個音訊引擎；Android 聆聽時進「通話狀態」（`CallAudio.java`，[VOICE.md](VOICE.md)）；Mac、Windows、瀏覽器只有文字過濾。
3. **「聽」的原生程式有四份**（Swift ×2、Java、C#）；給網頁的那一面已經是同一份 `speech-shim.js`（issue 658）；Mac 和 iPhone 的 `SpeechBridge.swift` 是兩個檔，不像 `NativeLLM.swift` 共用。
4. **存檔橋沒有 shim**（聽、說、AI 的 shim 都在 `android/app/src/main/assets/`，各 App 共用）：網頁直接看 `webkit.messageHandlers.yoga2SaveFile`（iPhone）或 `Yoga2FileNative`（Android）在不在。
5. **辨識品質差很多**：系統辨識（Apple、Google、Windows）準；App 內建的 sherpa-onnx 小模型常把短口令聽錯，加了口令表後好很多（#2110，[VOICE.md](VOICE.md)），其他的靠 AI 補回來。
6. **自測四份**（`SelfTest.swift` ×2、`android-self-test.mjs`、`SelfTest.cs`），檢查項目不完全一樣。發布測試（`scripts/release-test.mjs`）已經可以在 Android App 裡跑（`scripts/android-release-test.sh`，USB 或 Wi-Fi），iPhone、Mac、Windows 還不行。

## 建議

依「效果大、風險小」排：

### 1. 三條橋是明確的合約，shim 只有一份

- 三個共用 shim（`android/app/src/main/assets/` 的 `speech-shim.js`、`tts-shim.js`、`llm-shim.js`）：聽和 AI 四個 App 同一份（issue 658）；說的 shim Android 和 iPhone 用，Mac 和 Windows 還用 WebView 自己的 `speechSynthesis`（見 2.）。
- 合約測試：`tests/app-shims.test.js`（聽、說）、`tests/native-llm.test.js`（AI）。
- 每條橋都有 `probe()`：回答能力（例如聽：`{engine, onDevice, echoCancel}`；說：`{voices, throughApp}`），自測和除錯資料直接讀它。Android 的 `microphone()` 就是這個的雛形。

### 2. 「說」全部改成 App 播放

- Mac 和 iPhone 共用一個 `SpeechBridge.swift`（iPhone 的做法搬到 Mac：`AVSpeechSynthesizer.write` → `AVAudioEngine`，macOS 也有 voice processing）。
- Windows：`Windows.Media.SpeechSynthesis` + 和辨識同一個音訊圖（`AudioGraph`），或先維持現狀。
- 好處：回音消除才有參考訊號；「教練正在說」的時間點各平台一致；之後要換更好的聲音（本機 TTS 模型）只改一處。

### 3. 回音：每個平台一個確定的做法，加一個共用的保險

| 平台 | 做法 |
|---|---|
| iPhone、Mac | 同一個 `AVAudioEngine` + voice processing |
| Android | 通話麥克風 + `AcousticEchoCanceler` + 聆聽時 `MODE_IN_COMMUNICATION`（OnePlus 實測教練 0 句漏進來） |
| Windows、瀏覽器 | 做不到硬體回音消除 |
| 全部（保險） | 網頁端：教練說話時只接「暫停／停」這類短指令，其他不交給 AI（`coach/talk/voice-session.js`，一處改全部生效） |

### 4. 「聽」：系統辨識優先，內建模型當後備並升級

- 順序和 AI 一樣寫在一處：系統辨識（裝置上）→ 系統辨識（連線）→ App 內建模型。
- 內建模型（sherpa-onnx）只有 Android 有。中國版手機只能靠它，已加上口令表（#2110）；還不夠好再換大一點的串流模型；同一套也可以給沒有語音辨識的 Windows／Linux 用。
- Mac 和 iPhone 的 `SpeechBridge.swift` 合成一個檔（和第 2 點一起做）。

### 5. AI：維持現在的架構

現在的做法已經是對的：順序在網頁、引擎在原生、同一個模型檔、系統內建 AI 優先。只補：

- Windows 加系統內建 AI（Copilot+ PC 的 Phi Silica，Windows App SDK），和 Apple／Gemini Nano 同一個位置。
- 瀏覽器加 Chrome 內建 AI（Prompt API，Gemini Nano）當第一順位，不用下載 2 GB。
- 兩個都是「內建就直接用」，符合現有規則。

### 6. 3D：留在網頁，不做原生

- 五個平台同一份 three.js，沒有平台差異的問題回報，沒有理由搬。
- 值得做的只有：`WebGPURenderer` 等 three.js 穩定後當選項（WebGL 留作後備）；教練的 GLB 用 meshopt／KTX2 壓縮（Luna 現在 12.3 MB）。
- AI 用原生 GPU、3D 用 WebView 的 GPU，兩邊會搶：AI 載入時 3D 降幀已經有（[PERFORMANCE.md](PERFORMANCE.md)），維持。

### 7. 自測收成一份腳本

- 檢查邏輯搬到網頁裡的一個模組（還沒做，例如 `self-test`），殼只負責啟動它、把結果寫成檔案。四份自測變成一份加四個很薄的啟動器，檢查項目自然一致。

## 建議的順序

1. 網頁端的回音保險（第 3 點最後一列）：一處改、五個平台生效，最快解決誤觸。
2. 合併 Apple 的 `SpeechBridge.swift`、Mac 的說話改走 App（第 2 點）：等 Mac 真的出現聲音問題再做（人，2026-12-17）。
3. 自測收成一份（第 7 點）：發布測試已經能在 Android App 裡跑，下一步讓 iPhone、Mac、Windows 也用同一份。
4. 內建模型升級、Windows／Chrome 內建 AI（第 4、5 點）。

## 不建議的

- **整個改成原生 App 或 Flutter／React Native**：畫面、3D、姿勢要重寫五次或換一套引擎，現在的問題都在三條橋上，不在畫面。
- **AI 搬回網頁**：WebView 的 WebGPU 在手機上不可靠，量過了。
- **每個平台各自決定 AI 或辨識的順序**：順序留在網頁的一個檔，殼只回答能力。
