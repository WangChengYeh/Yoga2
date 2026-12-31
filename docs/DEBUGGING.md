# 除錯與日誌指南

先記錄網站版號、裝置與瀏覽器、橫直向／全螢幕、權限、操作順序，再保存畫面上的完整錯誤。不要只記「AI 不能用」或把所有載入失敗歸為記憶體不足。

## 失敗紀錄：一個除錯包就要能修

除錯包 `diagnostics.json` 最上面的 `failures` 是每一次失敗的完整紀錄，重新開頁面也留著（`localStorage` 的 `yoga2.failures.v1`，最新 12 筆）。每筆有：時間、版號、模組（ai／camera／voice／speech／scene／webgl／js）、代碼、階段、原始錯誤（名稱、訊息、stack、位置），以及當時的狀況（`context`）。AI 的 `context` 包含模型 id、下載到幾 bytes（`modelStore.received`／`wanted`）、最後一次進度、失敗資源、GPU 能力、最近的階段。

- 正在載入時頁面被關掉或殺掉（iOS 不給錯誤）：下次開啟時記一筆 `INTERRUPTED`，附上當時的階段和下載到幾 bytes。
- `MODEL_LIST_UNREAD`：網頁讀不到模型清單（`llm-models.json`），是網路，不是模型或選的檔案；不記成這個瀏覽器載入失敗，下次再試。
- `WEB_PHONE_UNFIT`：Pixel 7、7 Pro、7a 的瀏覽器不自動試 AI（每次試，顯示卡程序都會結束，有一次連手機的畫面系統也重開，#2254、#2288）。使用者按「重試 AI 教練」才試。App 不受影響。
- `GEMMA_FAILED_BEFORE`：`firstFailure` 是第一次失敗的完整原因（`yoga2.llm.webFailedDetail`，「重試 AI 教練」也不刪）。
- 斷線、重新整理或關頁面造成的下載中斷（Safari「Load failed」、AbortError、HTTP 5xx）不算 Gemma 在這個瀏覽器失敗，下次會再試。
- 錯誤文字經 `cleanAIText` 處理：網址去掉 query、去掉 token。語音辨識到的話、問題與回答不記。
- `logs/runtime-log.js` 仍然只記短代碼；完整錯誤只在 `failures`。

看包：`node scripts/read-report.mjs <除錯包.zip 或資料夾>` 先印出所有失敗，再印 AI／相機／場景狀態。修 issue 時先看 `failures`，不夠修就是紀錄缺了，先補紀錄。

「回報問題」和「下載除錯包」是同一份包（issue 297）：診斷資料加上按下那一刻的螢幕照 `scene.png`，螢幕照畫的時候藏掉相機畫面與相機骨架，包裡沒有 `camera.png`。回報問題把它送到回報伺服器（[report-server/](../report-server/README.md)，issue 251），伺服器拒收 `camera.png`，開 issue 並在內文顯示螢幕照。「展示用螢幕照」是另一個按鈕，只存本機，跟回報分開。

## 本機 AI

在 AI 選項展開／複製診斷。內容包含版本、瀏覽器能力、GPU 限制、失敗階段、錯誤碼、原始名稱／訊息、資源路徑及最近階段事件（上限 16 筆）；實際欄位依失敗時已取得資訊而異。

| 現象或代碼 | 能判定的範圍 | 處理 |
| --- | --- | --- |
| WebGPU 不支援／adapter 為 null | 瀏覽器未提供可用 GPU；null 沒有底層原因 | 保留能力資訊，使用基本指令；不宣稱 RAM 不足 |
| `GPU_CHECK_TIMEOUT` | GPU 檢查超過 10 秒，尚未開始模型下載 | 保存主頁／Worker 階段，再手動重試 |
| `MODEL_LOAD_ERROR` | 模型下載、編譯或配置失敗 | 依原始錯誤及資源請求判讀，不只看總括訊息 |
| `Tensor-cache ... exceeds shard size 0` | 讀到空分片 | 只清掉這個損壞的模型，重試一次 |
| `MODEL_SHARD_INVALID` | 分片驗證／單次復原後仍失敗 | 保存驗證大小、資源與復原紀錄，再決定是否手動重新下載 |
| 載入／回答逾時 | 載入連續 180 秒沒有任何進度／回答超過 45 秒，保護已觸發 | 保存當時階段；不能據此確定手機效能或網路根因 |

「重新下載模型」清除本模型 IndexedDB 快取；會重新耗用下載流量。一般 GPU、記憶體或網路錯誤不會自動盲目重下載。

## AI 啟動後招呼

流程為：模型下載／啟動 → ready → AI 生成招呼 → 嘗試語音播放 → 等使用者回應。不在下載前播固定開場；招呼本身不會啟動課程。生成使用模型 request，但不把合成的招呼指令寫入使用者短暫問答記憶。

瀏覽器阻擋時，場景保留「和 Luna 打招呼」，點擊直接播放準備好的有聲招呼。捕捉階段略過同一按鈕，避免點擊處理兩次；重開聆聽後才發聲，避免 enable() 先取消招呼。播放開始與完成分開記錄；僅 onend 完成才收起入口，先被使用者插話則轉交對話，不重複招呼。

診斷布林值：`welcomeDelivered` 為已收到播放開始，`welcomeCompleted` 為收到結束，`welcomePreparing` 為生成中，`welcomeEngaged` 為使用者已介入。這些事件不證明手機喇叭實際有聲；仍需現場確認音量、裝置輸出及瀏覽器狀態。

AI 對話無開關，進入即準備；失敗按「重試 AI 教練」。切背景釋放，返回前景或 bfcache 還原時重新準備模型；不因此重開相機／聆聽。上一輪問答各最多 96 字，只在記憶體接續對話，不進診斷／回報，停用或背景時清除。

## 語音播放

語音輸入與輸出分開判讀。播放狀態自己保留代碼，回報診斷包含 `lastAudioError`、`audioBlocked`；錯誤紀錄可能保留上次失敗，應搭配當下狀態與重現步驟判讀。

| 代碼 | 含義 |
| --- | --- |
| `not-allowed` | 合成器回報不允許播放；可能需要點擊啟用 |
| `start-timeout` | 10 秒內沒有收到語音開始事件 |
| `end-lost` | 已開始，但過了這一句該有的時間（照字數，最多 60 秒）沒有收到結束；當作說完，不重說 |
| `language-unavailable` | 這支手機的語音引擎沒有中文，重試沒有用 |
| 其他名稱 | 保留合成器事件或例外代碼，尚未分類的原因需依裝置重現 |

一句播放失敗會自己再試一次；還是不行，說「重試聲音」就重播保留的那一句（畫面上沒有這顆按鈕，issue 219）。只有真正收到 utterance.onstart 才算開始播放。`start-timeout` 之後的重試用系統預設語音（lang=zh-TW），不指定 voice。頁面還沒有人點過時，先保留句子、等人點一下，不當成逾時。原生引擎裡有不是這個程式的佇列時先清掉。播放失敗不關麥克風，文字保留，那次課程不自動恢復；語音辨識自己拒絕或失敗時，只停止聆聽，不停播放。

### start-timeout 的診斷與證據

10 秒內未收到開始事件只代表事件未到，無法單憑此判定是手勢、聲音包、佇列、音訊路由或同時收播。錯誤下方「複製聲音診斷」包含版號、瀏覽器、失敗時的 paused／pending／speaking、voiceCount、要求的語系、userActivation（不支援時 null）、收音實例及最近 12 筆事件時間；不含句子、影像、錄音或模型問答。Clipboard 失敗可長按文字。回報問題也會帶相同引擎摘要。

新問題與手動跳轉會清除過期重試；音訊仍被阻擋時，新文字回答替換重試目標。一般頁面點擊只預載聲音清單，不會偷偷重播；明確按重試才發聲。失敗後重播不恢復原先已取消的自動接續意圖。

參考：[WebKit Bug 321436](https://bugs.webkit.org/show_bug.cgi?id=321436) 的開發者回報提及 iOS 收播互相影響與 TTS pending 卡住；[Web Speech API issue 96](https://github.com/WebAudio/web-speech-api/issues/96) 將此歸為瀏覽器實作問題。這些是相似案例，不能直接當成此手機的根因。保留 mic 是產品要求；不強制改成半雙工，也未宣稱原生 iOS API 保證可同時收播。

## 播放時插話

教練說話、模型思考時辨識照常開著（continuous 模式）；瀏覽器結束一輪時重新連接，手動關閉／背景／權限或服務錯誤才停止。診斷的 `listening` 是開啟意圖，`recognitionAttached` 是當下辨識實例是否存在，不能只看前者認定硬體正收音。

播放期間 speechstart 無法區分人聲與喇叭，故等待第一個非回音的 interim／final 文字才取消 TTS、嘴型與舊 AI 問答。未播放且無回音尾段時仍可由 speechstart 暫停。文字比對忽略標點，濾掉目前口令片段及結束後 3 秒的尾音（辨識器的字比聲音晚 1～2 秒，`devices/mic/echo.js`）；獨立暫停等短控制可通過（與整句口令完全相同時仍視為回音）。這不是聲學消回音，辨識錯字、混音或使用者重複原句仍可能誤判，需手機實測。

目前沒有另開 WebAudio 麥克風或完整 AEC 管線，也不宣稱瀏覽器保證全雙工。若手機播音時本身中止辨識，請保存服務錯誤、狀態、喇叭／耳機模式與 OS／瀏覽器資訊。

## 看相機和頁面狀態

- 相機 active、video `readyState=4` 不代表畫面有在更新。看 `pipeline` 的 attempts／accepted／slow／inFlightAgeMs、lastAcceptedAgeMs、lastVideoTime／videoCurrentTime、tracks（狀態／muted／enabled）；engine stage 分 capture-frame、portrait-loading、pose-inference、portrait-inference、mask-compose。
- 沒有記到 JS／WebGL／GPU OOM 錯誤，只代表這個包沒抓到，不能排除其他時間曾 crash；GPU 的 maxBufferSize 不是可用 RAM。
- 語音辨識的錯誤看 `lastRecognitionError` 和恢復時間，跟播放的錯誤分開。
- 原始 ZIP 與照片不放公開 repo，只把去識別化的 flags／相對時序存成測試 fixture。

## 麥克風狀態

listening／recognitionAttached 只表示程式意圖與實例存在。camera.pipeline.tracks 來自 video-only stream，不能拿來當麥克風 tracks。ZIP 的 voice.microphone（聲音複製診斷也包含）分開記：

| 欄位 | 代表範圍 |
| --- | --- |
| wanted／recognitionAttached | 程式要求與實例，不能證明收到音訊 |
| observed.audioActive／soundActive／speechActive | 目前實例內最近原生回報；尚未收到相應事件、程式已移除實例或出錯而無法判定時為 null |
| counts.audioStarts／soundStarts／speechStarts／resultEvents | 收音、聲音、說話及結果回呼次數 |
| counts.acceptedFinals／echoResults／manualInputs／noMatches | 送交處理的 final、過濾回音、文字／觸控控制與 nomatch 次數，非字數 |
| counts.errors／lastError | error 回呼（含 no-speech／aborted）與最近需停用辨識的錯誤 |
| lastEvents | 每類事件最近時間，保留已從 ring 淘汰的 audio-start 等時間 |
| history | 最多 24 筆事件、時間、來源、outputKind、whileSpeaking；無內容 |

origin 區分 browser-event、recognition-result（結果衍生判斷）與 controller（程式開關）；不把 aborted 錯誤虛構成收到 onend。eventHandlersExposed 只代表實例暴露的 handler 名稱，不保證 iOS 實際送出事件。沒有 callback 不等於硬體靜音；不額外開一條音訊 getUserMedia、不記錄波形或音量。只把少量收音／說話／錯誤事件加入持久 runtime，不把每個 interim 同步寫入儲存。

語意參考 [Web Speech API 事件定義](https://webaudio.github.io/web-speech-api/#speechrecognition-events)：audio-start 為開始擷取，sound-start 為偵測聲音，speech-start 為辨識用說話，result 為回傳結果。仍以手機實際回報為準，不能宣稱已驗證完整雙向同時收播。

## 本機下載與 crash 線索

一般畫面「下載除錯包」，全螢幕從「⋯」→「螢幕照與回報」開啟，選「下載除錯包」或「展示用螢幕照」。成功準備後自動嘗試下載，並保留可由使用者點擊的「儲存 ZIP」連結；應用程式只能確認 ZIP 已備妥，無法確認手機已寫進檔案 App。換新包或 dispose 會回收舊 Blob URL，不自動上傳。螢幕照裡不畫選單和「正在打包」這類暫時的訊息，`screenshot.omittedTransientUi` 記下排除了哪些。線上回報服務未設定、被擋或限流不影響本機下載。

App 裡的網頁不能下載檔案（人，2026-12-12：「ZIP 無法下載」），所以 `src/devices/platform/save-file.js` 把 ZIP 交給 App：iPhone 開分享選單（選「儲存到檔案」，`SaveFileBridge` in `ios/Yoga2/PracticeView.swift`），Android 存到手機的「下載」（`FileBridge.java`），Mac App 存到「下載」資料夾。課程包的下載也走同一條路。全螢幕時提示放在左上角按鈕下面，不蓋住教練那一行字。

螢幕照拍不成（html2canvas 拋錯）時，包裡只有診斷資料，原因寫在 captureErrors；若瀏覽器整個程序被終止，JS catch 無法完成打包，需重開後再按一次。

`runtime` 包含目前與前一次最多各 300 筆事件；滿了先丟最舊的瑣碎事件（點擊、聲音、網路這類一直來的，`FREQUENT`），關卡、載入和失敗最後才丟，最近 60 筆都留著，丟了幾筆寫在 `dropped`；近期紀錄存於本機 localStorage；只留 allowlist 的階段、錯誤名稱／類別、來源檔名、行列與時間。全域 error／unhandledrejection 只記錄結構化線索，記憶體相關字串僅標為 hint，不代表已證實記憶體不足。不留原始訊息、stack、對話或影像；載入進度去重，避免頻繁同步寫入。儲存被拒／損壞不阻擋網站，診斷標明 persistence。

`previousSessionUnclean` 只表示上一筆前景活動紀錄沒等到正常離開／背景事件。強制關閉、系統回收、重新載入或崩潰都可能缺最後事件；反之，背景先記成 inactive 再被終止也不一定有未正常標記。因此不能用它確診 crash，更無法代替 OS crash dump。另記錄 WebGL context loss、AI phase／code、語音 phase／code、手動課程控制及開始擷取，供比對時間。

## 圖像、構圖與回報

先確認相機實際拍到的範圍，真人腿腳出框無法補回；教練則應維持全身。記錄校準、鏡像、場景尺寸、DPR、全螢幕及當前動作。比例錯誤先保留原狀態，再試重新校準，便於比較。

一鍵回報含 `scene.png`（按下時的畫面，不含相機畫面）、`diagnostics.json`、`report.zip`；不含 `camera.png`（`src/flow/report-panel.js` 用 `camera:false`，主機 `report-server/server.py` 也拒收 camera.png）。相機圖優先採推論同幀原始未鏡像 RGB；無有效幀時標明缺圖或即時備援未配對。場景圖包含網頁練習區，沒有其他 App 或瀏覽器工具列。回報送到主機的 report-server（見 [主機文件](../report-server/README.md)）。

## 日誌與公開資料

- 程式診斷不含影像或問答；骨架只有最近約兩分鐘的關節位置（每秒一筆，見下一節），不含臉；資源 URL 去除 query／fragment，錯誤訊息會刪除問題字串。不自動上傳。
- 主動一鍵回報是另一流程，**會包含畫面截圖（不含相機畫面）與診斷並公開至 GitHub**；送出前確認畫面內容（匯入的教練也會在截圖裡）。建築公司的綁定碼在圖裡畫成圓點（`report-panel.js` 的 `hideCodes`）。
- 執行輸出可重導向本機檔案，例如 `npm run check > /tmp/yoga-check.log 2>&1`。`*.log`、`test-results/`、`.venv/` 與 `dist/` 已忽略，不納入 git。
- 長期追查只保存必要的去識別摘要、可重現步驟、版本與結論，寫入 [問題日誌](logs/ISSUES.md)；測試指令／結果寫入 [驗證日誌](logs/VALIDATION.md)。
- 不保存或貼出權杖、私鑰、cookie、一次性 code、管理者帳號及完整對話。後端金鑰名稱與部署規則見其 README；不可任意旋轉已用於加密 App 設定的金鑰。

### 操作與真人動作時間線

`diagnostics.json.activity` 包含最近 256 筆操作／課程階段／AI、語音、麥克風與相機事件，以及每秒一筆、最多 120 筆的真人骨架樣本。UTC `at`、頁面單調時鐘 `elapsedMs`、`sequence` 與 `courseTime` 可用來對照先後順序。操作保留課程索引、速度、視角及開關值，不保存輸入文字。骨架僅保留可見身體關節的來源影像正規化 x/y 與可信度，排除臉部；不可見、多人、過期或相機關閉不能解讀為正確動作。`observation` 是原始規則結果、`stable` 是穩定化結果，不是任意動作辨識或醫療判斷。

時間線只保留本頁記憶體，重新整理會清空；完整與精簡 ZIP 都包含。沒有連續影片或音訊，無法逐幀重播；原有前一工作階段精簡執行日誌維持獨立。分享 ZIP 也會分享上述動作座標。

### 回答後聆聽恢復

招呼或回答播完後，自動重建仍啟用的 SpeechRecognition，不用手動點開關：有的瀏覽器在播放之後，實例還在卻不再給結果。輸出期間與被打斷時保留原辨識，guidance 短口令不重建。重建有極短的辨識切換間隔，不能保證瀏覽器硬體全雙工。`microphone.counts.reconnects`、`history` 的 reconnect/output-ended 與 activity 麥克風事件可驗證；新連線啟動失敗仍顯示輸入錯誤且取消自動恢復帶練。

### AI 看到什麼

對話／問候／帶練口令 request 都附帶同一格式的當下感知快照：相機狀態、亮度、人數、原始與穩定規則判斷、來源時間、真人 33 關節與可用連線、教練 22 命名關節與連線、課程進度／速度及語音互動狀態。真人座標為未鏡像來源影像 x/y、相對髖部 z，全部乘 1000 取整；第四欄為 visibility×1000。不可見或不在畫面內的關節是 null；過期超過 1500 ms、相機關閉或課程已切換時不送舊骨架。教練是當下真實模型的局部 3D 座標×1000，與真人的影像座標不可直接相減，和畫面骨架顯示開關無關。

`voice.localAIDiagnostics.sensors` 是最後一次實際送入模型的快照，`sensorsRequest` 記錄 request ID／kind／時間；這不是目前每幀狀態，也不包含問題文字。問「我的姿勢如何」，AI 就緒時送 LLM；不可用時用固定的回覆。預取帶練的目標階段可能在未來，prompt 明確區別當下教練骨架與目標階段；口令仍遵守既有動作／方向限制。沒有新增每幀 LLM 推論、自動改課或姿勢正確性保證。

瀏覽器的模型（Qwen3.5 0.8B，`llm-models.json`）以 LiteRT-LM.js 的 `maxNumTokens` 設定上下文上限（`src/devices/ai/litert-web.js`）；輸出上限是回答 160、口令 64 tokens，生成最多 45 秒。

### 上下文大小

App 預設 4K，網頁 2K，iPhone 網頁 1K（AI 和 3D 共用約 1.5 GB，issue 372）；人可以在 AI 設定選 1K／2K／4K／16K，記在 `yoga2.ai.context-window.v2`（`devices/ai/context-settings.js`）。儲存被拒時只保留本頁記憶體。沒有暗中降級，也不用 GPU 上限值推算可用記憶體。

切換先暫停帶練、取消未完的口令和回覆，終止 AI worker 並以新值載入，清空問答記憶；相機與麥克風不動。之前那個 worker 晚到的 ready／reply 不會改變現在的模式或課程。

| 大小 | 帶多少歷史 | 帶什麼感知 |
|---|---|---|
| 1K | 上一輪，各 24 字元；問句最多 80 字元 | 摘要（`representation:skeleton-summary`）：相機狀態、新鮮度、人數、規則結果、看得到幾個關節、雙手是否高過頭、影像平面的肘角、教練的肘角和動作時間；未知是 null |
| 2K | 上一輪，各 96 字元 | 同上（完整的骨架要一千多個 token，問題和回答放不下） |
| 4K | 最近三輪，各 96 字元 | 真人與教練完整的骨架 |
| 16K | 最近六輪，問最多 300、答最多 512 字元 | 同上 |

問答只留記憶體，切背景、停用時清空。`localAIDiagnostics.sensors` 是實際送出的內容，`sourceSensors` 另留同時的完整快照，供除錯。

`voice.contextPreference` 記錄選擇值與儲存是否成功；`voice.localAIDiagnostics.context` 分開記錄 `selected`、`loading`、`active` 與 `status`。只有收到對應 worker 的 ready，且它回報 model.contextWindow 後，active 才會有值。選擇 16K 但仍在載入／失敗時，active 仍是 null。關閉／背景釋放也清除 active。

3D 的圖形記憶體看 `gpuBytes`（`src/devices/gpu/bytes.js`、`tracker.js`）：交給 WebGL 的每張貼圖（含 mip 層）、緩衝、renderbuffer（含反鋸齒）的實際大小，加總、最高點和時間、最大的六個（種類、寬高、MB）；每 5 秒一筆。`webgl` 那一段只走場景，看不到影子、天空光的 render target 和已經離開場景卻沒釋放的東西。重新載入後，上一次的 `gpuBytes`、`gpuPeakBytes` 留在 previous 的摘要裡：iPhone 掉 3D 後重載再下載除錯包，就看得到掉之前用了多少。

操作時間線及持久化 runtime 的 ai／ai-context 事件包含當時 selected／loading／active；webgl-context-lost 額外帶當時上下文值，方便確認掉圖發生在何種模式。前一工作階段可保留這些值；這些不是 RAM 用量量測，WebGL context 遺失只能提示資源壓力，不能單憑此確認 OOM。

### 沒有聲音時，回報包看什麼

| 看哪裡 | 是什麼 |
|---|---|
| 執行紀錄 `sound`，`phase` 是 `deaf` | 播放器說正在播、其實沒有聲音。`code`：`still` 時鐘停著不走、`3d` 手機收走了 3D、`reset` 手機的聲音服務重新開始 |
| 接著的 `resume`、`renewed` | 重新開始、換了新的播放器。只有 `deaf` 沒有這兩個：當時沒有音樂要放，或教練一直在說話 |
| `app-call` `on`／`off` | 別的 App 開始、結束用聲音 |
| 教練的聲音（只有 iPhone） | App 的紀錄裡 `audio came back (原因)` 是換了新的引擎；`no sound from the engine` 是引擎說在跑、其實沒有聲音 |

音樂沒有、教練說話有：先看 iPhone 的靜音開關，它只會關掉音樂（[SHOW_CHECKLIST.md](SHOW_CHECKLIST.md)）。

### 3D 被收走時

系統收走 3D 的那一刻（`webgl CONTEXT_LOST`），失敗紀錄留下當時的數字，重開 App 還在（`src/flow/memory-trace.js`）。原因：每 5 秒一筆的記憶體紀錄只留 5 分鐘，半小時後才送的回報已經沒有那一刻（#2940）。

| 欄位 | 是什麼 |
|---|---|
| `step` | 在哪、哪一步：`hall`、`town`、`enter:beach-1`（開門和載入）、`show:…`、`lesson:…` |
| `cardMB`、`peakMB`、`byOwnerMB` | 顯示卡上有多少、進這一步以來最多多少、誰佔的（town 小鎮、venue 場地、luna 教練、light 燈和影子、show 表演的東西） |
| `textures`、`geometries` | 圖和形狀的數量 |
| `phoneAI`、`phoneAIMB` | 手機自己的 AI 在什麼狀態、模型多大；沒載入就是 0 |
| `camera`、`microphone` | 開著還是關著 |
| `away`、`turned`、`turnedSecondsAgo` | 當時在不在背景；上一次切出去或回來是幾秒前 |
| `phoneFreeMB` | 手機還給多少：iPhone 是 iOS 還讓這個 App 用的，Android 是整支手機空著的；網頁不知道，寫 `null` |
| `before` | 之前最後 6 筆，每 5 秒一筆 |
| `backAfterSeconds` | 幾秒後畫面回來；沒有就是沒回來。超過 45 秒時，執行紀錄還有一行 `webgl-late` |

連著被收走幾次時，`recent` 留最後三次各自的數字。只有數字和狀態，沒有名字、說過的話或圖片。隱私權文字不用改：這些屬於已經寫明的「效能紀錄」和「錯誤紀錄」。

平常每換一步，執行紀錄也記一行 `gpu-phase`，例如 `148.venue:70.luna:55.light:18`；`get_performance` 的 `memory.by_owner_mb` 是現在的，`graphics_mb` 是顯示卡上全部加起來（0.20.140 以前沒算小鎮）。

## 每個檔案都要是同一版

人（2026-12-14）：「按版號更新的時候，結果沒有真的更新到所有檔案，有些檔案是舊的、有些是新的」。GitHub Pages 讓瀏覽器快取 10 分鐘（`max-age=600`），所以每個從自己網站拿的檔案，網址都要帶這一版的 `?v=`。

- 頁面、程式和樣式由 `scripts/prepare-release.mjs` 蓋；教練模型、表演的 `manifest.json`、場景包 `packs/*.bin`、表演音樂經過 `src/versioned.js` 的 `versioned()`。別的網站的檔案（AI 模型、MediaPipe）不動。
- **測試**：完整測試（`node scripts/release-test.mjs`）有一條「every file from the site carries the release version」，
  頁面向自己網站要的檔案只要有一個沒帶版本號就失敗並列出來。單元測試 `tests/versioned.test.js`、`tests/level-prefetch.test.js`。
- 頁面一直開著、中間發了新版：後來進的樓是新版的程式，這是正常的；它和 App 共用的狀態整頁只有一份（`src/show-kit/shared.js`，`tests/two-releases.test.js`）。
- **除錯**：除錯包（回報問題、下載除錯包）裡的 `staleFiles` 列出這次載入、版本號跟 App 不一樣或沒有版本號的檔案，
  `cached: true` 表示是從瀏覽器快取拿的。看到混版時先看這一欄。
