# 除錯與日誌指南

先記錄網站版號、裝置與瀏覽器、橫直向／全螢幕、權限、操作順序，再保存畫面上的完整錯誤。不要只記「AI 不能用」或把所有載入失敗歸為記憶體不足。

## 失敗紀錄（v0.16.13 起）：一個除錯包就要能修

除錯包 `diagnostics.json` 最上面的 `failures` 是每一次失敗的完整紀錄，重新開頁面也留著（`localStorage` 的 `yoga2.failures.v1`，最新 12 筆）。每筆有：時間、版號、模組（ai／camera／voice／speech／scene／webgl／js）、代碼、階段、原始錯誤（名稱、訊息、stack、位置），以及當時的狀況（`context`）。AI 的 `context` 包含模型 id、下載到幾 bytes（`modelStore.received`／`wanted`）、最後一次進度、失敗資源、GPU 能力、最近的階段。

- 正在載入時頁面被關掉或殺掉（iOS 不給錯誤）：下次開啟時記一筆 `INTERRUPTED`，附上當時的階段和下載到幾 bytes。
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
| `Tensor-cache ... exceeds shard size 0` | 讀到空分片 | v0.9.4 起使用 IndexedDB，僅針對損壞清指定模型並重試一次 |
| `MODEL_SHARD_INVALID` | 分片驗證／單次復原後仍失敗 | 保存驗證大小、資源與復原紀錄，再決定是否手動重新下載 |
| 載入／回答逾時 | 載入連續 180 秒沒有任何進度／回答超過 45 秒，保護已觸發 | 保存當時階段；不能據此確定手機效能或網路根因 |
| `Illegal invocation` | 曾確認是原生計時器接收者錯誤 | v0.9.2 已修；先核對更新是否生效 |

「重新下載模型」清除本模型 IndexedDB 快取；會重新耗用下載流量。一般 GPU、記憶體或網路錯誤不會自動盲目重下載。舊 Cache API 權重不再使用，但可能仍佔儲存空間。

## AI 啟動後招呼（v0.9.10）

流程為：模型下載／啟動 → ready → AI 生成招呼 → 嘗試語音播放 → 等使用者回應。不在下載前播固定開場；招呼本身不會啟動課程。生成使用模型 request，但不把合成的招呼指令寫入使用者短暫問答記憶。

瀏覽器阻擋時，場景保留「和 Luna 打招呼」，點擊直接播放準備好的有聲招呼。捕捉階段略過同一按鈕，避免點擊處理兩次；重開聆聽後才發聲，避免 enable() 先取消招呼。播放開始與完成分開記錄；僅 onend 完成才收起入口，先被使用者插話則轉交對話，不重複招呼。

診斷布林值：`welcomeDelivered` 為已收到播放開始，`welcomeCompleted` 為收到結束，`welcomePreparing` 為生成中，`welcomeEngaged` 為使用者已介入。這些事件不證明手機喇叭實際有聲；仍需現場確認音量、裝置輸出及瀏覽器狀態。

AI 對話無開關，進入即準備；失敗按「重試 AI 教練」。切背景釋放，返回前景或 bfcache 還原時重新準備模型；不因此重開相機／聆聽。上一輪問答各最多 96 字，只在記憶體接續對話，不進診斷／回報，停用或背景時清除。

## 語音播放

語音輸入與輸出分開判讀。v0.9.6 起在獨立語音播放狀態保留代碼，回報診斷包含 `lastAudioError`、`audioBlocked`；錯誤紀錄可能保留上次失敗，應搭配當下狀態與重現步驟判讀。

| 代碼 | 含義 |
| --- | --- |
| `not-allowed` | 合成器回報不允許播放；可能需要點擊啟用 |
| `start-timeout` | 10 秒內沒有收到語音開始事件 |
| `playback-timeout` | 已開始但 60 秒內沒有正常結束 |
| `prime-timeout` | 舊版靜音準備逾時；v0.9.11 已移除靜音 utterance |
| `prime-failed`／其他名稱 | 保留合成器事件或例外代碼，尚未分類的原因需依裝置重現 |

v0.9.11 點「重試聲音」直接重播保留的失敗句子；不再用音量 0 的句子宣告已準備。只有真正 utterance.onstart 才標記播放已啟動。start-timeout 重試改用系統預設語音（lang=zh-TW），不指定先前的 voice 物件。原生引擎存在沒有本程式對應 utterance 的佇列時先清理；不因播放關閉 mic，也不假裝這已證實手機根因。輸出失敗不再關閉麥克風，文字保留，該次課程不自動恢復。若語音辨識本身拒絕／失敗，仍可能獨立停止聆聽。

### start-timeout 的診斷與證據

10 秒內未收到開始事件只代表事件未到，無法單憑此判定是手勢、聲音包、佇列、音訊路由或同時收播。錯誤下方「複製聲音診斷」包含版號、瀏覽器、失敗時的 paused／pending／speaking、voiceCount、要求的語系、userActivation（不支援時 null）、收音實例及最近 12 筆事件時間；不含句子、影像、錄音或模型問答。Clipboard 失敗可長按文字。回報問題也會帶相同引擎摘要。

新問題與手動跳轉會清除過期重試；音訊仍被阻擋時，新文字回答替換重試目標。一般頁面點擊只預載聲音清單，不會偷偷重播；明確按重試才發聲。失敗後重播不恢復原先已取消的自動接續意圖。

參考：[WebKit Bug 321436](https://bugs.webkit.org/show_bug.cgi?id=321436) 的開發者回報提及 iOS 收播互相影響與 TTS pending 卡住；[Web Speech API issue 96](https://github.com/WebAudio/web-speech-api/issues/96) 將此歸為瀏覽器實作問題。這些是相似案例，不能直接當成此手機的根因。保留 mic 是產品要求；不強制改成半雙工，也未宣稱原生 iOS API 保證可同時收播。

## 播放時插話（v0.9.7）

語音輸出與模型思考不再主動停止辨識，使用 continuous 模式；瀏覽器結束一輪時重新連接，手動關閉／背景／權限或服務錯誤才停止。診斷的 `listening` 是開啟意圖，`recognitionAttached` 是當下辨識實例是否存在，不能只看前者認定硬體正收音。

播放期間 speechstart 無法區分人聲與喇叭，故等待第一個非回音的 interim／final 文字才取消 TTS、嘴型與舊 AI 問答。未播放且無回音尾段時仍可由 speechstart 暫停。文字比對忽略標點，濾掉目前口令片段及結束後 1.2 秒的尾音；獨立暫停等短控制可通過（與整句口令完全相同時仍視為回音）。這不是聲學消回音，辨識錯字、混音或使用者重複原句仍可能誤判，需手機實測。

目前沒有另開 WebAudio 麥克風或完整 AEC 管線，也不宣稱瀏覽器保證全雙工。若手機播音時本身中止辨識，請保存服務錯誤、狀態、喇叭／耳機模式與 OS／瀏覽器資訊。

## 真實包判讀與 v0.9.13 修正

已收到 v0.9.12 真實手機包。AI 約 6 秒 ready，初次招呼時 userActivation 的 active／hasBeenActive 都是 false，佇列 pending／speaking／paused 均 false，仍有 69 個 voice。約 10 秒後逾時；之後使用者點擊且改用 system-default，開始事件距 speak-request 為 46 ms。兩個條件同時改變，不能獨立證明是手勢或指定 voice；目前更不應把它當作佇列已卡住或模型未載入。

v0.9.13 在明確得知頁面尚無互動時先保留句子、顯示啟用按鈕，不製造 10 秒逾時。當前回答也可等啟用再播放，期間保持暫停。初次點擊走已觀察到成功的系統 voice 路徑。互動 API 不存在時不猜測，維持原播放／錯誤處理。

包內另有一次 voice error，但沒有 speech error；按原程式路徑判讀，與語音輸入服務出錯後呼叫整個 stop() 一致，原包未記錄具體辨識錯誤碼，無法回補。現在輸入錯誤只停止辨識，保留 TTS 及其 watchdog，另外記 lastRecognitionError／恢復時間；不因重開 mic 取消招呼。手動「停止語音」與背景仍停止全部。錯誤後不自動恢復課程。

相機為 active、video readyState=4，但結果 stale、無配對推論幀與人像校準；不能單憑 readyState 說相機仍正常更新，也不能確定卡在去背模型載入。新增 pipeline 的 attempts／accepted／slow／inFlightAgeMs、lastAcceptedAgeMs、lastVideoTime／videoCurrentTime、tracks（狀態／muted／enabled），engine stage 可分 capture-frame、portrait-loading、pose-inference、portrait-inference、mask-compose。這些是診斷增補，尚未宣稱修好相機卡住。

包內前次有 pagehide／background，previousSessionUnclean=false，沒有記錄 JS／WebGL／GPU OOM 錯誤。這只代表此包沒抓到崩潰證據，不能排除其他時間曾 crash；GPU 的 maxBufferSize 不是可用 RAM。原始 ZIP 與照片不放公開 repo，僅去識別化 flags／相對時序存成測試 fixture。

## 麥克風狀態（v0.9.14）

v0.9.13 的 listening／recognitionAttached 只表示程式意圖與實例存在。camera.pipeline.tracks 來自 video-only stream，不能拿來當麥克風 tracks。新版 ZIP 的 voice.microphone（聲音複製診斷也包含）分開記：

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

## v0.9.13 第二份真實包

目前片段有 reply 與多段 guidance 的開始／結束事件，lastAudioError／lastRecognitionError 均 null，收音意圖與實例仍存在；前一段曾有 audio-capture。包內當時沒有 input lifecycle 或 result 次數，因此不能判斷本次是否實際收到使用者語音，或只是手動控制。

相機 attempts=39、accepted=38、slow=0，一個推論在途 163 ms，最近接受結果 488 ms 前，上一推論 570 ms，video time 有前進，track live／未 muted；去背已在場景。關節不足是這個鏡頭的可見性提示，不是已證實管線卡住。未記錄 crash。

實際 scene.png 被下載下拉選單與「正在打包」訊息遮住；擷取前收起兩層選單，clone 才隱藏 report-notice（含 fullscreen CSS 的 display 覆蓋），不動原始相機影像、不隱藏普通播放控制。screenshot.omittedTransientUi 記錄排除項目，ZIP 連結仍在實際頁面上。

## 本機下載與 crash 線索（v0.9.12）

一般畫面「下載除錯包」，全螢幕從「⋯」→「螢幕照與回報」開啟，選「下載除錯包」或「展示用螢幕照」。成功準備後自動嘗試下載，並保留可由使用者點擊的「儲存 ZIP」連結；應用程式只能確認 ZIP 已備妥，無法確認手機已寫進檔案 App。換新包或 dispose 會回收舊 Blob URL，不自動上傳。線上回報服務未設定、被擋或限流不影響本機下載。

App 裡的網頁不能下載檔案（人，2026-12-12：「ZIP 無法下載」），所以 `src/devices/platform/save-file.js` 把 ZIP 交給 App：iPhone 開分享選單（選「儲存到檔案」，`SaveFileBridge` in `ios/Yoga2/PracticeView.swift`），Android 存到手機的「下載」（`FileBridge.java`），Mac App 存到「下載」資料夾。課程包的下載也走同一條路。全螢幕時提示放在左上角按鈕下面，不蓋住教練那一行字。

螢幕照拍不成（html2canvas 拋錯）時，包裡只有診斷資料，原因寫在 captureErrors；若瀏覽器整個程序被終止，JS catch 無法完成打包，需重開後再按一次。

`runtime` 包含目前與前一次最多各 32 筆事件，近期紀錄存於本機 localStorage；只留 allowlist 的階段、錯誤名稱／類別、來源檔名、行列與時間。全域 error／unhandledrejection 只記錄結構化線索，記憶體相關字串僅標為 hint，不代表已證實記憶體不足。不留原始訊息、stack、對話或影像；載入進度去重，避免頻繁同步寫入。儲存被拒／損壞不阻擋網站，診斷標明 persistence。

`previousSessionUnclean` 只表示上一筆前景活動紀錄沒等到正常離開／背景事件。強制關閉、系統回收、重新載入或崩潰都可能缺最後事件；反之，背景先記成 inactive 再被終止也不一定有未正常標記。因此不能用它確診 crash，更無法代替 OS crash dump。另記錄 WebGL context loss、AI phase／code、語音 phase／code、手動課程控制及開始擷取，供比對時間。

## 圖像、構圖與回報

先確認相機實際拍到的範圍，真人腿腳出框無法補回；教練則應維持全身。記錄校準、鏡像、場景尺寸、DPR、全螢幕及當前動作。比例錯誤先保留原狀態，再試重新校準，便於比較。

一鍵回報含 `scene.png`（按下時的畫面，不含相機畫面）、`diagnostics.json`、`report.zip`；不含 `camera.png`（`src/flow/report-panel.js` 用 `camera:false`，主機 `report-server/server.py` 也拒收 camera.png）。相機圖優先採推論同幀原始未鏡像 RGB；無有效幀時標明缺圖或即時備援未配對。場景圖包含網頁練習區，沒有其他 App 或瀏覽器工具列。回報送到主機的 report-server（見 [主機文件](../report-server/README.md)）。

## 日誌與公開資料

- 程式診斷不含影像、骨架或問答；資源 URL 去除 query／fragment，錯誤訊息會刪除問題字串。不自動上傳。
- 主動一鍵回報是另一流程，**會包含畫面截圖（不含相機畫面）與診斷並公開至 GitHub**；送出前確認畫面內容（匯入的教練也會在截圖裡）。
- 執行輸出可重導向本機檔案，例如 `npm run check > /tmp/yoga-check.log 2>&1`。`*.log`、`test-results/`、`.venv/` 與 `dist/` 已忽略，不納入 git。
- 長期追查只保存必要的去識別摘要、可重現步驟、版本與結論，寫入 [問題日誌](logs/ISSUES.md)；測試指令／結果寫入 [驗證日誌](logs/VALIDATION.md)。
- 不保存或貼出權杖、私鑰、cookie、一次性 code、管理者帳號及完整對話。後端金鑰名稱與部署規則見其 README；不可任意旋轉已用於加密 App 設定的金鑰。

### v0.9.15 操作與真人動作時間線

`diagnostics.json.activity` 包含最近 256 筆操作／課程階段／AI、語音、麥克風與相機事件，以及每秒一筆、最多 120 筆的真人骨架樣本。UTC `at`、頁面單調時鐘 `elapsedMs`、`sequence` 與 `courseTime` 可用來對照先後順序。操作保留課程索引、速度、視角及開關值，不保存輸入文字。骨架僅保留可見身體關節的來源影像正規化 x/y 與可信度，排除臉部；不可見、多人、過期或相機關閉不能解讀為正確動作。`observation` 是原始規則結果、`stable` 是穩定化結果，不是任意動作辨識或醫療判斷。

時間線只保留本頁記憶體，重新整理會清空；完整與精簡 ZIP 都包含。沒有連續影片或音訊，無法逐幀重播；原有前一工作階段精簡執行日誌維持獨立。分享 ZIP 也會分享上述動作座標。

### v0.9.16 回答後聆聽恢復

v0.9.15 使用者包顯示：手動關閉／開啟辨識後各有一組有效辨識與正常 TTS start/end；回答後原辨識實例仍附著，但沒有後續 result/end/error，直到下一次手動重啟。這支持回覆後連線失效的工作假設，不能單由無事件證明瀏覽器硬體根因。

正式介面在 welcome/reply 的原生播放結束事件後自動重建仍啟用的 SpeechRecognition，無須手動點開關；輸出期間與被打斷時保留原辨識，guidance 短口令不重建。重建有極短的辨識切換間隔，不能保證瀏覽器硬體全雙工。`microphone.counts.reconnects`、`history` 的 reconnect/output-ended 與 activity 麥克風事件可驗證；新連線啟動失敗仍顯示輸入錯誤且取消自動恢復帶練。這不是 v0.9.14 playback-timeout 的修復。

### v0.9.17 · LLM 感知與 16K 上下文

對話／問候／帶練口令 request 都附帶同一格式的當下感知快照：相機狀態、亮度、人數、原始與穩定規則判斷、來源時間、真人 33 關節與可用連線、教練 22 命名關節與連線、課程進度／速度及語音互動狀態。真人座標為未鏡像來源影像 x/y、相對髖部 z，全部乘 1000 取整；第四欄為 visibility×1000。不可見或不在畫面內的關節是 null；過期超過 1500 ms、相機關閉或課程已切換時不送舊骨架。教練是當下真實模型的局部 3D 座標×1000，與真人的影像座標不可直接相減，和畫面骨架顯示開關無關。

`voice.localAIDiagnostics.sensors` 是最後一次實際送入模型的快照，`sensorsRequest` 記錄 request ID／kind／時間；這不是目前每幀狀態，也不包含問題文字。規則式「姿勢如何」現在在 AI 就緒時也送 LLM；不可用時仍採基本回覆。預取帶練的目標階段可能在未來，prompt 明確區別當下教練骨架與目標階段；口令仍遵守既有動作／方向限制。沒有新增每幀 LLM 推論、自動改課或姿勢正確性保證。

模型 `context_window_size=16384`（16K），診斷 model.contextWindow 可查；輸出上限仍為回答 160／口令 64 tokens。最近六輪問答只留記憶體，各使用者最多 300 字元、回答最多 512 字元，清背景／停用會清空。16K 是整體上下文上限，不代表每次送滿或有無限記憶；本版仍保留 45 秒生成逾時。增加 KV 配置與實際輸入長度可能增加 RAM、GPU 與等待時間，沒有宣稱手機穩定性已驗收。

瀏覽器的模型（Qwen3.5 0.8B，`llm-models.json`）以 LiteRT-LM.js 的 `maxNumTokens` 設定此上限（`src/devices/ai/litert-web.js`）。

### v0.9.18 · 4K／16K 對照

AI 對話教練設定新增上下文選項：4K（4096，預設）與 16K（16384）。使用獨立 localStorage key `yoga2.ai.context-window.v1` 記住選擇；儲存被拒時只保留本頁記憶體。舊版固定 16K 不會自動成為已選擇值。全螢幕原控制會移入 ⋯，沒有新增常駐文字。

切換先暫停帶練、取消舊口令／回覆，終止舊 AI worker 並以新值載入，清空問答記憶；不更動相機與麥克風原本狀態。舊 worker 的延遲 ready／reply 不會恢復舊模式或課程。4K prompt 僅帶上一輪各 96 字元的精簡歷史，16K 最多六輪；兩種模式都帶完整當下可用的真人與教練骨架，不以較小上下文刪骨架。沒有暗中降級或因 GPU 上限值推算可用記憶體。

`voice.contextPreference` 記錄選擇值與儲存是否成功；`voice.localAIDiagnostics.context` 分開記錄 `selected`、`loading`、`active` 與 `status`。只有收到對應 worker 的 ready，且它回報 model.contextWindow 後，active 才會有值。選擇 16K 但仍在載入／失敗時，active 仍是 null。關閉／背景釋放也清除 active。

3D 的圖形記憶體看 `gpuBytes`（`src/devices/gpu/bytes.js`、`tracker.js`）：交給 WebGL 的每張貼圖（含 mip 層）、緩衝、renderbuffer（含反鋸齒）的實際大小，加總、最高點和時間、最大的六個（種類、寬高、MB）；每 5 秒一筆。`webgl` 那一段只走場景，看不到影子、天空光的 render target 和已經離開場景卻沒釋放的東西。重新載入後，上一次的 `gpuBytes`、`gpuPeakBytes` 留在 previous 的摘要裡：iPhone 掉 3D 後重載再下載除錯包，就看得到掉之前用了多少。

操作時間線及持久化 runtime 的 ai／ai-context 事件包含當時 selected／loading／active；webgl-context-lost 額外帶當時上下文值，方便確認掉圖發生在何種模式。前一工作階段可保留這些值；這些不是 RAM 用量量測。上一份 v0.9.17 包的 WebGL context 遺失與非正常結束只能提示資源壓力，不能單憑此確認 OOM。

### v0.9.19 · 預設 1K

新增 1024 token 選項並設為預設，保留 4096／16384。偏好 key 升級為 `yoga2.ai.context-window.v2`，不沿用舊版較大的模式；新選擇仍會記住。載入狀態、持久化 runtime／操作時間線與 context-loss 模式欄位接受 1024。

1K 無法容納完整雙方座標及既有 prompt，因此明確使用 `representation:skeleton-summary`，包含相機狀態／新鮮度／人數／規則結果、可見關節數、雙手是否高於頭部、真人影像平面肘角及教練模型肘角／動作時間等。未知仍為 null；它不等於送出完整骨架，也不作醫療或正確性判斷。1K 問句最多 80 字元，上一輪各 24 字元；4K／16K 保留既有完整骨架格式。

`localAIDiagnostics.sensors` 為實際送出的摘要，`sourceSensors` 另保留同時的完整來源快照，供除錯而非額外送入 1K。這是降低配置與輸入負擔的對照模式，不代表 WebGL 遺失根因已確認或手機已通過穩定性驗收。

## 更新後新舊檔案混在一起（2026-12-14）

人：「按版號更新的時候，結果沒有真的更新到所有檔案，有些檔案是舊的、有些是新的」。

- **原因**：頁面、程式和樣式都帶 `?v=版本`（`scripts/prepare-release.mjs`），每一版網址不同，一定是新的；教練模型
  `luna-v2.glb`、表演的 `manifest.json`、場景包 `packs/*.bin`、表演音樂沒有帶，GitHub Pages 讓瀏覽器快取 10 分鐘
  （`max-age=600`），所以新程式可能配上舊的教練或舊的場館。
- **修正**：這些都經過 `src/versioned.js` 的 `versioned()` 加上 `?v=版本`。別的網站的檔案（AI 模型、MediaPipe）不動。
- **測試**：完整測試（`node scripts/release-test.mjs`）有一條「every file from the site carries the release version」，
  頁面向自己網站要的檔案只要有一個沒帶版本號就失敗並列出來。單元測試 `tests/versioned.test.js`、`tests/level-prefetch.test.js`。
- **除錯**：除錯包（回報問題、下載除錯包）裡的 `staleFiles` 列出這次載入、版本號跟 App 不一樣或沒有版本號的檔案，
  `cached: true` 表示是從瀏覽器快取拿的。看到混版時先看這一欄。
