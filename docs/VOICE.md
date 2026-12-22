# 語音操作

五個平台都一樣：**固定說法先接，其他的才交給 AI**。差在 AI 選了指令之後（`src/coach/talk/voice-panel.js` 的 `handleText`）：

- **四個 App**（或網址加 `?voice=ai`）：AI 從指令清單（`AI_COMMANDS`）選一個就**馬上執行**，不是指令就用說的回答。先走固定規則的是：快慢、暫停、繼續、換動作、換課程、換視角、安靜、說明（`isFixedPhrase`）和回報問題；其他句子（例如「打開教練骨架」）也交給 AI。AI 還沒準備好，或這台裝置的 AI 太慢（超過 8 秒），就全部先用固定規則。
- **網頁**：小模型常判斷錯，所以固定規則全部先走，AI 只補剩下的，而且先問再做（下面說明）。

AI 只能做清單上的事。不想用說的，⋯ →「問教練」可以打字，也有「慢一點」「再一次」「暫停」「繼續」四顆按鈕；「教練語音回覆」關掉她只顯示文字，「停止語音」讓她馬上安靜。

## 聲音的三條規則

人 2026-12-15：「聲音的rule 很簡單：麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止聲音輸出（避免兩邊同時）」。程式在 `src/devices/mic/rules.js`。

1. **麥克風一直開。** 表演時也開著。iPhone 例外（網頁和 App，issue 609）：麥克風開著，網頁的音樂就出不來，所以表演放音樂時，相機看到嘴巴動了才開麥克風（`micNeeded()`）。
2. **看到人開口才看麥克風輸入。** 相機要看得到臉、嘴巴在動；否則聽到的內容不讀、不處理。相機關著、背對或臉朝下時，語音指令聽不到，用觸控。
3. **輸入會停止輸出。** 人一開口說話，教練正在說的話、表演和配樂、加油音樂、瑜伽課都停在原處；教練回答完，全部從原處繼續。

保險（防嘴巴被誤判為在動）：沒有字的聲音不算輸入；教練自己剛說的那句被聽回來不算輸入。

## 只在嘴巴動的時候聽（2026-12-14）

人：「camera 看到嘴巴在動，才把聲音分析，其它時候都忽略麥克風的聲音，聲音讀進來不處理」。

- 麥克風在聽、或在等嘴巴動的時候，相機除了姿勢也跑臉部模型（`mouthWanted()`；麥克風關著就不跑，issue 1592；MediaPipe Face Landmarker，`public/models/face_landmarker.task`，3.7 MB，
  `scripts/prepare-pose.mjs` 下載並核對檢查碼），讀下巴張開的程度（`jawOpen`，0 到 1）。
- 1.5 秒內最高和最低差 0.03 以上（`MOUTH.swing`），就算嘴巴在動；看表演時相機 2 秒才讀一次（`SHOW_GAP`），這段時間跟著拉長到最多 5 秒，不然永遠只有一個讀數、比不出來。之後再保留 2.5 秒（辨識器的字會晚 1 到 2 秒才到）。
  程式：`src/coach/watch/mouth-activity.js`。
- 其他時候，麥克風的「開始說話」和辨識出的字都直接丟掉，不暫停課程、不分析、不回答
  （`VoiceSession` 的 `mouthOpen`）。所以：
  - 教練自己的聲音、房間裡的人聲或雜音，都不會再打斷課程（之前回音判斷常被同音字騙過，見下面「回音」）。
  - **相機關著、或臉不在畫面裡，就不能用說的操作**；打字和按鈕照常可用。趴著、背對或側對相機的動作
    看不到嘴，這時說「暫停」也不會被聽。
  - 臉部模型載入失敗（下載不到、裝置不支援）時，姿勢照常判斷，但嘴巴一直算「沒在動」，跟相機關著一樣不能用說的；
    除錯包的 `camera.mouth.faceSeenMs` 一直是 null，就是模型沒載入、或臉從沒進過畫面。
- 除錯包的相機資料裡有 `mouth`（talking、最後一次動的時間、最後一次看到臉的時間）。

## 全部交給 AI：實測

`npm run build && npm run qa:voice-ai`（`scripts/run-voice-ai-qa.mjs`）：真的 App（`?voice=ai`）、真的本機 AI，在 headless Chrome 裡一句一句輸入 `tests/voice-ai/cases.json` 的 38 句，看 AI 執行了什麼、App 畫面有沒有跟著變（速度、播放、視角、動作、相機、骨架、語音）。每句之前用 App 自己的按鈕回到同一個起點。`--models web` 是網頁的 Qwen3.5 0.8B（WebGPU）；`--models system` 是這台 Mac 的 Apple Intelligence，走 App 的原生 AI 介面、用 App 自己的 `SystemLLM.swift`。結果在 [voice-ai-results.md](voice-ai-results.md)。

2026-12-10（當時 34 句）：Apple Intelligence 對 30 句、沒有做錯事、一句約 1.5 秒；Gemma 4 對 29 句、做錯 1 句、一句約 1.3 秒。所以 App 有系統內建 AI 時先用它。

- 「做錯事」：執行了別的指令。「漏掉」：該做的事沒做，改成用說的回答。

## 網頁：固定說法先接

練習的人說一句話，app 依序這樣處理：

1. **語音轉文字**：瀏覽器的語音辨識；iPhone app 用 iOS 語音辨識（`ios/Yoga2/SpeechBridge.swift`）。
2. **固定說法**（`src/coach/talk/voice-intents.js`、`src/coach/talk/voice-controls.js`）：立刻執行，不用 AI、不用網路，舊手機也一樣。
   - 指令原文：開始、暫停、繼續、再一次、下一個、慢一點、慢兩倍、看側面、打開相機、全螢幕、基本課程二……（說「你會什麼」會念出來）。
   - 常見口語：「太快了我跟不上」→ 慢一點；「我累了想休息」「我膝蓋有點痛」→ 暫停；「剛剛那個沒看清楚」→ 再一次；「這個動作我不想做」→ 跳到下一個；「畫面太小了」→ 全螢幕；「教練先不要講話」→ 停止語音；「速度正常就好」→ 一倍速。
   - 「下一個」「下一個動作」就是換到下一個動作（README 和商店說明這樣教）；問「下一個動作是什麼」「接下來做什麼」只回答名稱，不換。課上完了說「下一個」，她說可以「再一次」或「下一關」；在小鎮、換衣服的房間裡沒有課，說「下一個」「開始」「繼續」「再一次」「從頭開始」，她說現在沒有在上課，不會開始一堂課。
   - 選單裡的開關也可以用說的：「關閉受力點」「打開教練骨架」「關閉自動取景」……
3. **AI 判斷**（本機 AI 有開的時候）：固定說法聽不懂的短句，交給 AI 從同一份指令清單（`AI_COMMANDS`）選一個，或回答「無」。
   - 選到指令時，教練先問：「你是要『看側面』嗎？說『對』就照做。」15 秒內說「對／好／是」才執行，而且是照指令原文走第 2 步，所以 AI 能做的事和說指令原文一樣多，不會更多。
   - 回答「無」：當作聊天或提問，AI 教練用說的回答。
4. **AI 回答**：問題、聊天、動作要領。

## 為什麼 AI 要先問

下表是 2026-12-09 當時網頁的 AI（Qwen2.5 0.5B，現在是 Qwen3.5 0.8B）在 Mac 的 Chrome（WebGPU）測 22 句的結果；現在的結果見 [voice-ai-results.md](voice-ai-results.md) 與 [LiteRT-Mac-Test.md](archive/LiteRT-Mac-Test.md)：

| | 句數 | 結果 |
|---|---|---|
| 固定說法接住 | 11 | 11 句都對 |
| 交給 AI | 11 | 對 5 句（2 句找到指令、3 句正確判斷是聊天），錯 1 句（「教練的骨頭線打開」→ 看正面），漏 5 句（變成 AI 用說的回答） |

只靠 AI 時，18 句只對 6～10 句，還會做錯事（「速度正常就好」→ 慢一點、「太快了」→ 快一點）。所以常見說法用固定規則，AI 只補剩下的，而且先問再做。

不交給 AI：超過 40 字的話、單獨一個「對」。換課程、回報問題、選檔案、刪除等仍需要原文或點按。

## 回音：麥克風聽到教練自己的聲音

教練從喇叭說話時，旁邊的麥克風也在聽。教練說「好，繼續帶練」「準備好開始了嗎」，可能被當成練習的人說的「繼續」「開始」。網頁只用文字比對擋回音（`src/coach/talk/voice-session.js` 的 `isEcho`）：聽到的字和教練剛說的幾乎一樣才丟掉，而且故意不丟「繼續」「暫停」「慢一點」這類短指令，免得真的說了卻被當成回音。所以教練的聲音要在進到辨識之前就去掉，也就是手機的回音消除（喇叭放什麼，就從麥克風收到的聲音扣掉）。

### 各平台現況（2026-12-11）

| 平台 | 麥克風 | 教練的聲音 | 回音消除 |
|---|---|---|---|
| Android，有 Google 語音辨識 | 原本由辨識服務自己開（語音辨識模式，沒有回音消除）。改成 App 用通話模式錄、開 `AcousticEchoCanceler`，再經 `EXTRA_AUDIO_SOURCE`（Android 13+）交給辨識服務；服務不接受就退回原本做法，4 輪後再試 App 的聲音（連續不接受就 8、16… 最多 64 輪；App 離開前景或有一輪成功就重來，`OwnMicRetry.java`，#1670）| Android TextToSpeech（`TtsBridge.java`） | 已寫，**沒有在手機上試過**（手邊的 OnePlus 沒有 Google 辨識） |
| Android，沒有 Google 語音辨識（中國版 ROM，如 OnePlus ColorOS） | App 內建的辨識（`LocalSpeech.java`，sherpa-onnx）自己錄音：通話麥克風 + `AcousticEchoCanceler`，聆聽時手機進通話狀態（`CallAudio.java`）；錄音機在連續幾輪之間不關（`MicKeeper.java`），新的一輪先聽上一輪結束後錄到的聲音（最多 1 秒，`PcmRing.java`），最後一輪 3 秒後或 App 到背景時放開麥克風（#1632） | 聆聽時當成通話聲音播放 | 只有通話麥克風時擋掉一部分；加上通話狀態後 OnePlus 實測教練 0 句漏進來（見下面研究） |
| iPhone | `SpeechBridge.swift` 的 `AVAudioEngine` | 原本是 WebKit 的 speechSynthesis，不在 App 的音訊引擎裡，iOS 只會把它調小、不會扣掉。改成 `tts-shim.js` → `AVSpeechSynthesizer.write` → 同一個 `AVAudioEngine` 播放，輸入端開 voice processing | 已寫（PR 86），模擬器沒有回音消除，**還沒在真的 iPhone 上試過** |
| 網頁（瀏覽器） | 瀏覽器的 `webkitSpeechRecognition` | 瀏覽器的 speechSynthesis | 網頁沒辦法設定，只有文字過濾 |

App 現在用哪一種麥克風：Android 在頁面上 `Yoga2SpeechNative.microphone()` 回答 `echo-cancel`（通話模式且回音消除開著）、`call-mode`（通話模式，沒有回音消除）、`recognizer` / `recognition`（原本的做法）；`microphoneNote()` 記最近幾件事（ColorOS 不顯示 App 自己的 log）。

### 怎麼確認的（OnePlus PJZ110，Android 15）

- 手機硬體有回音消除：`dumpsys media.audio_policy` 列出 `record_4ch_aec` 和喇叭的參考訊號 `echo_reference_mic`。
- 原本 Yoga2 聽的時候，`AudioRecord Clients` 是 `Source: AUDIO_SOURCE_VOICE_RECOGNITION`，沒有掛回音消除。
- 改過以後是 `Source: AUDIO_SOURCE_VOICE_COMMUNICATION`，`microphone()` 是 `echo-cancel`。

### 實測（OnePlus，App 內建辨識）

手機自己的喇叭說「慢一點」3 次：

| | 結果 |
|---|---|
| 原本（沒有回音消除） | 每次都清楚聽到「慢一點」，速度真的變慢（自測 `microphone hears 「慢一點」` 通過） |
| 開了回音消除 | 一次都沒聽成「慢一點」；2 次聽到走樣的字（「這一點就」被 AI 判成「上一個動作」並執行，「好你調這八」沒有執行），1 次什麼都沒聽到 |

真人對著手機說話（同一個測試版）：

| 聽到的字 | 誰說的 | 結果 |
|---|---|---|
| 萬一點 | 人說「慢一點」 | 對：慢一點 |
| 在暫停 | 人說「暫停」 | 對：暫停 |
| 好一條長、您好、也、夫妻也比皮牌萬一點 | 教練回話的回音 | 沒有執行 |
| 好不及、以調整為慢季 | 教練說「已調整為慢動作…」的回音 | **錯：各執行一次「慢一點」**，速度從 0.5 倍降到 0.25 倍 |

結論：回音消除沒有讓人的聲音變得聽不清楚，但教練的聲音還是有一部分漏進來，變成走樣的字；文字過濾認不出來，AI 又把它判成指令。

### 研究：中國版手機要怎麼消回音（2026-12-11，OnePlus PJZ110）

中國版 ROM 沒有 Google 辨識，App 自己錄音、自己辨識，所以錄音怎麼開完全由 App 決定。Android 的回音消除掛在「通話」這條路上：規格要求 `VOICE_COMMUNICATION` 錄音要有回音消除，但它拿來當參考的喇叭訊號、開多強，各家 ROM 不同，要實測。把五種設定做成可以切換的測試版（分支 `exp/echo-setups`，`Yoga2SpeechNative.echoSetup(...)`，不發布），每種都讓手機喇叭念 3 句教練的話，看麥克風聽到什麼：

| | 麥克風 | 手機狀態 | 教練的聲音 | 3 句裡聽到幾句 | 誤觸指令 |
|---|---|---|---|---|---|
| 1 | 語音辨識（最早的做法） | 一般 | 媒體 | 3 句，幾乎一字不差 | 3 次（一倍速、繼續、繼續） |
| 2 | 通話 + `AcousticEchoCanceler`（現在 main） | 一般 | 媒體 | 3 句，字走樣（「好繼劇概練雙手…」） | 2 次 |
| 3 | 通話 + `AcousticEchoCanceler` | **通話狀態**（`MODE_IN_COMMUNICATION`，`setCommunicationDevice` 選喇叭） | 媒體 | **0 句** | 0 次 |
| 4 | 同 3 | 通話狀態 | 當成通話聲音（`USAGE_VOICE_COMMUNICATION`） | 0 句 | 0 次 |
| 5 | 同 2 | 一般 | 當成通話聲音 | 0 句 | 0 次 |

- **更正（同一天，真人試過）**：第 3 種在通話狀態下，手機把媒體聲音壓得很小，人說「很小聲」；「0 句」有一部分只是因為小聲，不能用。
- 第 4 種把教練當成通話聲音，音量跟著通話音量。這支手機喇叭的通話音量原本是 2/9；開到 9/9 再量：教練 0 句漏進來，人說夠大聲；Mac 放的「慢一點」聽成「萬一點」→ 慢一點，教練說話時放的「暫停」聽成「問停」→ 暫停。**選第 4 種。**
- 第 5 種（一般狀態 + 通話聲音）沒有再量音量，不用。

外面的聲音還聽不聽得到（Mac 喇叭放「慢一點」，再趁教練說話時放「暫停」，當成人聲）：

| | 單獨說「慢一點」 | 教練說話時說「暫停」 |
|---|---|---|
| 第 2 種 | 聽到（「次意點」） | 只聽到教練的回音，還誤觸「慢一點」 |
| 第 3 種 | 聽到（「那一點」） | 聽到外面的聲音（「正體」），教練的話一個字都沒有 |

Mac 的合成語音、音量又小，兩種設定都聽錯字，這是聲音來源的問題；真人說話在第 2 種是聽對的（見上面實測）。做進 App 以後真人試（OnePlus）：「慢一點」聽對、只執行一次（之前教練的回音會多執行兩次）；教練的話 0 句漏進來；音量鍵調得到教練的音量。**教練說話時插話的「暫停」只聽到後半個字「挺」，沒有暫停**（回音消除會壓掉剛開口的一瞬間），還沒修。

做進 App 的樣子（`CallAudio.java`）：

- 開始聆聽就進通話狀態（`MODE_IN_COMMUNICATION`，聽筒換成喇叭；接了有線、USB 耳機、LE Audio 耳機或助聽器就不進通話狀態（#1660：一般藍牙分不出耳機、喇叭還是車用音響，要藍牙權限才分得出，所以一般藍牙照樣進通話狀態、保留回音消除，代價是聆聽時藍牙耳機是通話音質）），教練的聲音改成通話聲音（`TtsBridge.java`）。
- 一句聽完，網頁馬上會再聽，所以 4 秒內沒有再聽才退出；切到背景、關 App 馬上退出，手機回到一般狀態。
- 來電（#1635）：響鈴時常只是上方的通知，App 還在前面，網頁不會自己停。App 看手機的音訊模式（`PhoneCall.java`）：來電響、接起、別的 App 打電話時，退出自己的通話狀態（不動手機的模式，讓給電話）、放回通話音量；這一輪聆聽先「掛著」（網頁看到已開始，麥克風不開），電話結束再真的開始聽。已經聽到的字先交給網頁。
- 通話狀態下音量鍵調的是通話音量，在這裡就是教練的音量。App 自己記一個「教練音量」（第一次：和媒體音量同比例，至少 2/3），進去時設上、離開時把手機原本的通話音量放回去。
- `Yoga2SpeechNative.audioMode()` 回答 `call` / `normal`。
- 做進去以後在 OnePlus 再量：教練 3 句 0 句漏進來；離開 App 後通話音量回到 2、手機回到一般狀態。

通話狀態的代價：

- 其他 App 的音樂會被當成通話處理（變小、音質變差）；藍牙耳機會切到通話音質。
- 各家 ROM 不同：小米、vivo、華為要各自實測；`Yoga2SpeechNative.microphone()`、`audioMode()` 和自測的「手機聽不到自己的喇叭」就是用來驗這個。
- 有 Google 辨識的手機走同一套（App 錄音再交給辨識服務），還沒有在手機上試過。

iPhone 和 Mac 辨識停掉時，App 告訴網頁原因（`SpeechBridge.swift` 的 `pageCode`）：系統關掉了 Siri 和聽寫是 `service-not-allowed`，沒有網路是 `network`，其他才是 `no-speech`（網頁會再聽一次）。Mac 沒有麥克風時是 `audio-capture`，不會當掉。

回音消除不夠的手機，再加**教練說話時不聽**：只接「暫停」「停」這種短指令，其他話不交給 AI。

參考：[Android 音訊前處理規格（VOICE_COMMUNICATION 要有回音消除）](https://source.android.com/docs/core/audio/implement-pre-processing)、[AcousticEchoCanceler 沒有作用的討論（要 MODE_IN_COMMUNICATION，各機型不一）](https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/questions/34676339/android-acousticechocanceler-not-working)、[Deepgram：先用手機自己的回音消除，太強會吃掉人聲](https://developers.deepgram.com/guides/deep-dives/audio-preprocessing-barge-in)。

### 自測

`android/test.sh` 的 `scripts/android-self-test.mjs`：手機喇叭說 3 次「慢一點」。`microphone()` 是 `echo-cancel` 時，聽到「慢一點」算失敗（`echo cancel: the phone does not hear its own speaker`）；不是的時候，照舊要聽得到（`microphone hears 「慢一點」`）。iPhone 的 `SelfTest.swift` 檢查教練的聲音由 App 播放、一句能完整播完；回音本身要真的 iPhone 才能測。

## 小鎮（娛樂模式）：叫教練走路、轉身、跳舞

按右上的「離開瑜伽館」，或說「離開瑜伽館」「打開娛樂模式」，教練就走出門到小鎮；按「進入瑜伽館」、說「回瑜伽館」「離開娛樂模式」，她走回去。做完一節課不會自己出去（issue 1423）。只有在小鎮的地圖上，說話才會移動教練；練習時的 AI 和指令不變。

教練能做的事是一組工具（`src/coach/talk/coach-tools.js`，MCP 的格式：`name`、`description`、`inputSchema`）：

| 工具 | 參數 | 範圍 |
|---|---|---|
| `walk` | `direction`：forward／backward／left／right（教練自己的方向），north／south／east／west（地圖方向）；`distance_cm` | 10～2000 公分 |
| `turn` | `direction`：left／right；`degrees` | 5～1080 度 |
| `face` | `direction`：north／south／east／west | |
| `jump` | `times` | 1～10 |
| `dance` | `style`：happy／arms／spin，棒球應援舞 strikeout（三振）／hit（安打）／homerun（全壘打）；`seconds` | 2～30 秒 |
| `camera` | `action`：closer／farther（每次約三成）、front／side／back（從教練的正面、側面、背面看）、overview（俯瞰街景，只在地圖上） | 近到她的臉，遠到剛好看得到整個小鎮 |
| `back_to_mat`、`stop` | 無 | |
| `take_taxi` | `to`（可以不寫）：west 北站／hill 山頂站／east 南站 | 「坐計程車」「我要搭計程車」「叫小黃」：去最近的站牌上車，北站、山頂站、南站一直繞；點站牌或想去的地方才下車（issue 1376）。「去山頂站」「坐到南站」「北站下車」：坐到那一站；已經在車上就在那一站下 |
| `leave_taxi` | 無 | 「我要下車」：車停在站牌就馬上下，在路上就下一站下；還沒上車就不坐了 |
| `go_level` | `number` | 去第幾關 |
| `next_level`、`back_to_map` | 無 | 下一關；回地圖 |
| `back_to_practice` | 無 | 回瑜伽館 |
| `set_play_mode` | `on` | 只在 `window.__yoga2Tools` |

一句話怎麼變成動作：

1. 固定說法先接（不用 AI）：「向左轉九十度」「往前走兩公尺」「向東走三步」（一步算 60 公分）「轉半圈」「跳三下」「跳舞」「回到瑜伽墊」「停下來」，鏡頭「靠我近一點」「再近一點」「拉遠一點」「從側面看」，用「然後／再」接起來最多三步。中文數字（九十、一百二十、兩）和阿拉伯數字都可以，沒說距離算 1 公尺、沒說角度算 90 度。
2. 其他說法交給 AI：AI 回一行指令（`walk east 300; jump 2`，最多三步、32 個 token、溫度 0），程式檢查每個參數、超出範圍就夾回去；看不懂或回「無」就當聊天。
3. 教練照順序做：走路時兩腳交替擺動、步伐和速度配合（每秒 0.9 公尺），轉身每秒 180 度，跳一下 0.7 秒；地圖邊界外走不出去。

方向：教練面向鏡頭時，「教練的左邊」是畫面的右邊。東是海，西是墊子對著的陸地那邊，南是有鐵塔的山，北是我的街區（`src/coach/roam/play-motion.js` 的 `COMPASS`）；地圖四邊有「東西南北」的牌子。也可以不用說的：點街道上一個地方，她就走過去。

頁面上的其他 AI 也可以用同一組工具：`window.__yoga2Tools.list()` 列出工具（在瑜伽館時只有 `set_play_mode`，到了小鎮才有教練的工具），`window.__yoga2Tools.call('walk', {direction: 'east', distance_cm: 300})` 執行，`window.__yoga2Tools.state` 是教練的位置（公尺）和朝向。

測試：

- `node scripts/run-voice-ai-qa.mjs --play --models system,web`：句子在 `tests/voice-ai/play-cases.json`，看 AI 換成的指令對不對。
- `node scripts/run-e2e-video.mjs`：從聲音到動作一次跑完並錄成 mp4（`test-results/e2e/yoga2-e2e.mp4`）。Mac 用 `say` 唸出句子，Mac 的語音辨識（SpeechAnalyzer，免授權、在本機）聽成文字，再交給 App 的語音框；AI 是 Apple 內建 AI。先做完整節瑜伽（中間說兩句調速度），再到小鎮說走路、轉身、鏡頭、跳舞、回墊子、離開。每一步檢查教練最後的位置、朝向、鏡頭距離，結果在 `result.json`、`SUMMARY.md`。**這支現在過不了**：它還在等課程結束後自己進小鎮（那個功能拿掉了），檢查的方向也是舊的（以前海是北）；要用之前先改。
