# 網頁程式的模組架構

這份文件說明 `src/` 裡的模組怎麼分層、每一件事由誰負責。要改功能或解 issue 之前先看這裡：先找到「這件事歸誰管」，改那個模組，不要在呼叫的地方另外補一段。

多平台的分工（網頁和四個 App 之間，語音、AI、3D 各由誰做）在 [ARCHITECTURE.md](ARCHITECTURE.md)；關卡的流程在 [PLAY_LEVELS.md](PLAY_LEVELS.md)。

這份文件分兩部分：

- **目標架構**（issue 584：「有一層的模組群：管聲音（輸出）、管麥克風、管顯示、管觸控、管鏡頭，從上而下重新設計好一層一層」；2026-12-15：「GPU，AI，這些有要模組」）：每一層是什麼、介面長什麼樣。
- **現況**：現在每個檔案屬於哪一層、怎麼守住。檔案換了地方就更新這裡。

## 目標架構：由上而下四層

```text
第 4 層  接線        app.js
                     建立各層、把它們接起來、跑主迴圈。自己不含功能。
─────────────────────────────────────────────────────────────────────────
第 3 層  流程        關卡流程 · 選單 · 暫停 · 回報 · 更新
                     決定「現在該做什麼」：走到哪一步、誰要大家停下來。
─────────────────────────────────────────────────────────────────────────
第 2 層  教練        瑜伽課 · 表演 · 地圖上的走跳舞 · 對話（說什麼、聽到什麼）· 姿勢觀察
                     教練會做的事。每一件都能開始、暫停、繼續、結束。
─────────────────────────────────────────────────────────────────────────
第 1 層  裝置        聲音輸出 · 麥克風 · 上下兩列 · 顯示 · 觸控 · 場景鏡頭 · 手機相機 · 顯示卡 · AI · 網路 · 程式檔
                     一個裝置一個模組群，是那個裝置唯一的出入口。
─────────────────────────────────────────────────────────────────────────
第 0 層  平台        瀏覽器的介面，或 App 給網頁的橋（見 ARCHITECTURE.md）
                     Web Audio、speechSynthesis、SpeechRecognition、getUserMedia、
                     WebGL、WebGPU、指標事件、visualViewport、原生 AI（LiteRT-LM）、系統內建 AI。
```

四條規則：

1. **只能往下叫，不能往上叫。** 測試擋的就是這條（`tests/layers.test.js`）。跨過一層往下叫（例如流程層直接用 `devices/display/dom.js`）現在還有八十多處，允許，但新的程式先叫下一層。第 2 層要出聲，叫第 1 層的「聲音輸出」；不可以自己 `new Audio()` 或碰 `speechSynthesis`。第 3 層要教練暫停，叫暫停模組，由它通知第 2 層；不可以自己去停音樂。
2. **往上只用「通知」。** 下層不認識上層。下層發生的事（一句話講完了、手指拖了多少、相機斷了）用建立時傳進來的函式或事件往上報。
3. **第 0 層只出現在第 1 層。** `AudioContext`、`speechSynthesis`、`SpeechRecognition`、`getUserMedia`、`addEventListener('pointer…')`、`renderer`、`visualViewport`、`navigator.gpu`、`__yoga2NativeLLM` 這些字，只可以寫在裝置層的檔案裡。這一條可以用程式檢查（見「怎麼守住」）。
4. **一件事一套邏輯，不留例外**（issue 907，人：「不該有例外」「各種module 都要用一套邏輯，不然bug 清不完」）。哪一層都一樣，見下面的「一件事一套邏輯」。

## 第 1 層：裝置層的模組群

每個模組群放在 `src/devices/<名字>/`；`src/devices/` 最上層不放檔案，測試會擋（#1667）。幾個裝置共用的（意願／系統／需要、開發者選項、權限被拒之後、存檔的 App 橋、平台判斷 `isIOS`／`isPhone`／`appOf`）在 `devices/platform/`。App 的橋（`messageHandlers`、`Yoga2…Native`）和讀 userAgent 判斷平台，只能寫在 `devices/` 裡，測試會擋。目標是對外只有一個 `index.js`；現在別的模組直接引用資料夾裡的檔案（例如 `display/dom.js`）還有六十多處，允許，新的程式優先用 `index.js`。下面的介面表是設計時的目標，寫的是「這件事歸它管」；實際的函式名字以資料夾裡的 `index.js` 為準，現在做到哪裡寫在「狀態」那一段。

### 聲音輸出 `devices/sound-out`

**聲音歸誰，只有 `floor.js` 決定**（人 2026-12-17：「音樂跟語音現在是同一個module?」）。iPhone 一次只把聲音給一邊，後開始的會搶走。規則三條：沒有音樂要放，就不碰音樂的時鐘；她先說，說完安靜 0.4 秒音樂才回來，故事的句子之間不算安靜；音樂剛回來的 0.8 秒內，她等一下再開口。表演在準備時就先把音樂的時鐘叫起來（`prepare()`），開演時已經在走；等開演才叫，遇到一開場就講話的表演會整場沒有音樂。音樂、加油音樂、聲音開關和每次點畫面都問它，誰都不可以自己 `resume()`。

**時鐘說 `running`，不一定真的有聲音**（人 2026-12-31：「切一切之后，突然就会没有声音了…断了一次之后，它就一直断着」）。iPhone 把網頁的聲音和 3D 放在同一個系統程序裡；那個程序被收掉、重新開始之後，聲音可能沒有再開起來，WebKit 的 `state` 卻照樣是 `running`（讀 WebKit 原始碼 `RemoteAudioDestinationProxy.cpp` 得知；手機上是不是這一種，還沒有量到）。所以 `music.js` 不只看 `state`：App 在前面時，`wish.js` 每 3 秒問一次時鐘有沒有往前走（`look()`），停著不走（`still`）、3D 被收走（`3d`）、手機的聲音服務重新開始（`reset`）都算「停了」（`deaf`），照上面同樣的規則回來：App 換一個新的時鐘，瀏覽器把同一個停掉再開（新的要人點一下）。在背景的時間不算停著不走。

**她自己要說的話只排一個隊**（`coach/talk/lines.js`）：主持人的口白、故事、課程結束的話都從這裡。什麼時候留著、什麼時候清掉的規則在 [RULES.md](RULES.md)「她自己要說的話」。真正發聲只有 `devices/sound-out/speaker.js`：一句失敗會重試一次，不影響後面的句子；只有瀏覽器要求先點畫面時才全部等。

教練說的話、表演的音樂、加油的音樂，全部從這裡出去。

| 介面 | 用途 |
|---|---|
| `speak(text, { kind, voice, rate })` → 一句話（可等它講完、可取消） | 教練說話。一次一句，後面的排隊或取代，由 `kind` 決定。 |
| `music.play(src, { at })` / `music.prepare(src)` → 一段音樂（`pause`、`resume`、`stop`） | 表演的配樂；`at()` 是表演現在的秒數。 |
| `cheer.start(style, seconds)` / `cheer.stop()` | 六支舞的音樂，照 `dance-time.js` 的拍子。 |
| `setMuted(on)`、`muted` | 「聲音：開／關」。靜音時三種聲音一起沒有。 |
| `unlocked`、`needsTap`、`unlock()` | iPhone 要人點一下才能出聲；這件事只有這裡知道。 |
| `pause()` / `resume()` | 給暫停模組：說到一半的話停掉、音樂停在原處。 |
| 通知：`onSpeech(start/end/error)`、`onState` | 給「對話」知道一句話講完了，給回報包記錄。 |

**在哪裡：** `src/devices/sound-out/`：`index.js`（對外的入口：`music`、`cheer`、`speech`、`setMuted`、`wish`）、`music.js`、`cheer.js`、`dance-time.js`（舞的時間表）、`wish.js`。`speechSynthesis`、Web Audio、`<audio>` 播放器在 `src/` 裡只出現在這個資料夾（`tests/layers.test.js` 會檢查）。

「說一句話」在 `speaker.js`：一次一句、開始和播放的逾時、失敗後重試、iPhone 要先點一下。它是「對話」（`coach/talk/voice-session.js`）的一組方法，和對話共用同一份狀態。

整頁只有一個聲音時鐘（AudioContext）：`music.js` 建立並看顧它，`cheer.js` 用同一個。暫停時舞的音樂停掉自己的音符並記住位置，繼續時從那裡接著放；不去停時鐘。

### 語言 `devices/language`

App 用中文寫。選 English 時，字在**離開 App 的地方**才換成英文，別的地方都不動；選中文時什麼都不載入、什麼都不換。

| 介面 | 用途 |
|---|---|
| `tr(text)` | 一句中文的英文；中文時原句還你，還沒有英文的也是原句。 |
| `watchPage(document)` | 看著整頁：誰寫了中文，畫出來之前就換好（文字，和 `aria-label`、`title`、`placeholder`、`alt`）。人自己打的字放在 `translate="no"` 裡。 |
| `drawInEnglish()` | 畫在畫布上的字（招牌、看板、照片下的一行）。一個字一個字畫的（夜市的直招牌）是布景，不換。 |
| `sourceText(element)` | 畫面上那一格原本的中文：拿畫面的字來比對時用它，不要用 `textContent`。 |
| `heard(text, { names, choices, pending })` | 人用英文說的一句，換成 App 自己聽得懂的中文說法（「slow down」→「慢一點」）；不是口令的原句還你。見 [VOICE.md](VOICE.md) 的「英文」。 |
| `trLines(text)`、`trAll(value)` | 給外面的 AI 的回答和給人複製的一大段：一行一行換，沒有中文的行（要貼上的指令）一個字母都不動；`trAll` 把整份回答裡的字都換好。 |
| `english()`、`choose('zh' 或 'en')` | 現在是不是英文；換語言（存起來，重新開頁；上課中換，從正在做的那個動作開頭接著上，`lessonURL`）。 |

英文在 `en/*.js`，一本一類：`page`（頁面和選單）、`devices`（相機、麥克風、AI、權限、回報）、`town`（小鎮、表演、商店）、`lessons`（課程）、`coach`（提示、糾正、分數、她自己說的話）、`pieces`（每一課的要領和注意事項，一句一句的）、`talk`（她回答口令的話、小鎮的動作）、`shells`（外殼交來的句子）、`remote`（外面的 AI 看的說明和回答）、`packs`（課程包裡參考的說法）；`hear` 是聽英文的規則。`src/index.html` 的第一段程式決定語言（`?lang=en`、`?lang=zh`，或上次選的），英文時才在 `app.js` 前面載入。怎麼寫見 [RULES.md](RULES.md) 的「中英文」。

**一開始是哪個語言**：`src/index.html` 的第一段程式決定，畫面出來之前就定了。選過的照選的；第一次來（`localStorage` 沒有 `yoga` 開頭的東西）照裝置的語言清單，中文和英文哪個先出現就用哪個，兩個都沒有用 English（清單是日文、中文、英文的人看到中文）；以前來過又沒選過的是中文。測試用的瀏覽器（無畫面、由程式操作）和四個 App 的自測固定是中文，要測英文就在網址加 `?lang=en`。App 自己把裝置的語言清單交給頁面（`window.__yoga2Languages`）：iPhone 和 Mac 給的是系統替這個 App 選的那一種，所以畫面和權限詢問是同一種語言；Android 和 Windows 給整份清單。

**頁面外的字**（App 的外殼）：外殼交給頁面顯示的句子（下載進度、連不上的原因）照寫中文，英文在 `en/shells.js`；系統自己問的權限在 `ios/Yoga2/en.lproj`、`mac/en.lproj` 的 `InfoPlist.strings`，跟著手機或 Mac 的語言（中文只寫在 Info.plist 一處）；外殼自己的按鈕和選單用 `inEnglish("英文", "中文")`（Swift）或 `Say("英文", "中文")`（Windows，跟著頁面選的語言）。測試：`tests/english-shells.test.js`。

### 網路 `devices/net`

所有從網路下載的檔案都從這裡進來（人 2026-12-16，issue 761、762 之後：「網路需要有一個獨立的模組，負責 download。太大、fail 了要重傳，都由這個模組負責。要事先把 request 丟出來，不要最後的時候才要」）。

| 介面 | 用途 |
|---|---|
| `net.get(url, { priority, bytes, keep, signal, onProgress, onEvent })` → 檔案內容 | 現在就要的檔案。斷了自己接著下載。 |
| `net.ahead(url, { priority, bytes, keep })` | 等一下會用到的檔案，先要。之後 `get()` 同一個網址，會接上正在下載的那一個，或直接從瀏覽器拿。 |
| `net.json(url)`、`net.small(url)` | 小檔，不排隊，失敗會再試幾次。 |
| `net.listen(fn)`、`net.diagnostics` | 給執行紀錄和回報包（`network`）：每個檔案什麼時候要的、什麼時候開始、斷在哪裡、從哪裡接、怎麼結束。 |

規則：

1. **大檔一次一個**，最要緊的先：`NOW`（Luna、門口那一關）→ `SOON`（計程車、相機的兩個模型）→ `LATER`（下一關）。被插隊的保留已經下載的部分，之後接著下載。
2. **沒有總時間限制，只看有沒有動靜**：20 秒沒有任何資料才算斷，從斷掉的地方接（HTTP Range）。在背景時等人回來。連續好幾次一點進度都沒有才算失敗，而且一定要說出來。開頁面時載程式也一樣：20 秒還沒好就說「網路很慢，還在下載」，45 秒沒有一個檔案到才說「小鎮未能啟動」（這裡只看得到整個檔案到了沒有）（`src/index.html` 的 `boot-watch`）。
3. **邊下載邊存**（`store.js`，1 MB 一塊）：網頁被關掉或被系統砍掉，下次從存好的地方接。只存網址帶內容編號（`?v=h-…`）或呼叫的人說不會變的檔案。接起來的檔案要先對過編號才交出去。
4. **早一點要**：`flow/early.js` 是網頁第一個跑的程式，App 的程式還在下載時就先要 Luna；Luna 好了就先要下一關的場地（`levels.stockNext()`）；相機一被打開，還在等允許的時候就先要兩個模型。加新的大檔時，先想它最早什麼時候知道會用到，在那裡 `ahead()`。
5. 這個資料夾不引用外面的任何檔案，這樣 `early.js` 才能最先跑。

檔案：`index.js`（排隊）、`file.js`（一個檔案）、`store.js`（存在瀏覽器）、`model-file.js`（網頁版的 AI 模型，大小以 `llm-models.json` 為準（約 490 MB）：人答應才下載，32 MB 一塊直接寫進硬碟，所以不排在上面的隊伍裡）。

不經過這裡的（`tests/layers.test.js` 有名單，其他地方自己下載會被擋）：`update.js`（更新程式不能依賴任何模組）、`devices/code`（程式檔由瀏覽器的 `import()` 載入，這裡只問伺服器在不在）、回報的上傳。three.js 和 MediaPipe 自己的載入器讀的是這裡拿回來的內容（`blob:`）。

`<script>` 的順序：`early.js` 要放在 importmap 後面。iOS 17 的 Safari 遇到第一個模組之後就不再接受 importmap，整頁會開不起來。

**手機的聲音一次只給一個**（issue 768）：iPhone 上教練開口時，系統會把配樂的時鐘停掉（`interrupted`）。`music.js` 在她說完之前不叫醒它（`talking()`），要叫醒也先等 0.4 秒安靜（點選項那一下會同時叫醒配樂和讓她開口，issue 775），點螢幕、`wish.js`、啦啦隊音樂也都經過同一個 `wake()`；說完後配樂從表演當下的時間接著放。一句話的結束事件一直沒來時，`speaker.js` 等大約兩倍的時間就當作說完（`end-lost`，會記在回報包），不重說，後面的台詞照常。

另外：`sha256.js`（一段一段算 SHA-256：下載的模型 8 MB 一次讀，手機不必把 0.5 GB 整個放進記憶體，#1596）。

### 麥克風 `devices/mic`

**聲音的三條規則**（人 2026-12-15：「麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止聲音輸出（避免兩邊同時）」），寫在 `devices/mic/rules.js`，是麥克風和聲音輸出之間唯一的約定：

1. **上瑜伽課時麥克風一直開；其他地方看得到嘴巴就直接說，看不到就點一下開、再點一下關**（人 2027-01-01：「是瑜伽課不能手觸控，不是就用這套」「開攝影機&看得到嘴巴 -> 攝影機偵測，沒開攝影機| 看不到嘴巴 -> 按麥克風按鈕」）。`micNeeded()` 決定要不要開；按鈕的規則在 `tap.js`，畫面在 `devices/bars/talk-button.js`；表在 [VOICE.md](VOICE.md)。嘴巴要讀的時候是 `mouthWanted()`。
   手機本身的例外（issue 609）：iPhone 的麥克風開著時，網頁的音樂出不來，所以表演放音樂時嘴巴動了才開，接著照規則 3 停下音樂。
2. **看得到嘴巴，嘴巴決定；上課時看不到，只靠麥克風**（人 2027-01-01：「有兩種：看不到嘴巴，就只靠mic, echo cancel, 看到嘴巴的才是根據嘴巴決定要不要用聲音」）。看得到臉時，嘴巴沒動，聽到什麼都不看。相機關著、臉不在畫面裡、背對、趴著或臉部模型沒載入時，認出字就算；3 秒看不到臉才換成只靠麥克風，臉回來 1.5 秒再換回來（`coach/watch/mouth-activity.js` 的 `seen()`）。
3. **輸入會停止輸出。** 從第一個字到教練回答完，所有會出聲、會動的東西都停在原處（暫停模組，原因 `hearing`）：教練正在說的話、表演和配樂、加油音樂、瑜伽課。只有教練的回答放行（語音這個部分不受 `hearing` 影響）。回答完全部從原處繼續。

不算人在說話的：沒有字的聲音（嗯、啊）；教練自己剛說的那句被聽回來（`echo.js`）；正在放的歌詞。只靠麥克風時比得更嚴：有一半的字和教練或歌詞一樣就不算，聽不清楚的也不請人再說一次；「暫停」這類短指令照樣算。

| 介面 | 用途 |
|---|---|
| `listen({ lang })` / `stop()` | 開始、停止聽。 |
| `wanted`、`active`、`blocked(reason)` | 人要不要聽、現在有沒有在聽、為什麼不能聽。 |
| `hold(reason)` / `release(reason)` | 暫時不聽（表演放音樂時、教練說話時）；和暫停模組同一種「按住」寫法。 |
| 通知：`onHeard(text, { final })`、`onState` | 聽到的字往上交給「對話」。 |

回音（教練自己的聲音被聽成指令）是聲音輸出和麥克風之間的事：麥克風在建立時拿到聲音輸出的 `onSpeech`，在教練說話時自己決定要不要丟掉聽到的字。上層不用管。

**在哪裡：** `src/devices/mic/`：`index.js`（`createMic()` 給出辨識器，是 `src/` 裡唯一提到 `SpeechRecognition` 的地方）、`listener.js`（開始、重開、讀辨識結果；雜音、嘴巴沒動、回音都在這裡濾掉）、`echo.js`（記住教練剛說的話，比對聽到的是不是回音）。`listener.js` 和 `echo.js` 也是「對話」的方法，和它共用狀態。

還沒做的：相機和麥克風「要不要開」的意願（`devices/platform/media-wish.js`、`flow/default-media.js`）兩個裝置共用，屬於流程；`hold` / `release` 的介面還沒有（表演放音樂時暫停聆聽現在由 `coach/talk/voice-panel.js` 做）。

### 顯示 `devices/display`

| 介面 | 用途 |
|---|---|
| `stage`：3D 畫布、`render(scene, camera)`、畫面大小和更新率 | 唯一碰 `renderer` 的地方。 |
| `layout`：可用範圍、四邊被面板佔掉多少、鍵盤佔掉多少、是否全螢幕 | 取景和面板位置都問這裡；鍵盤（issue 566）、提示框（issue 211）是同一件事。 |
| `slots`（`devices/bars`）：畫面上固定的幾個位置（上方按鈕列、下方控制列、提示、字幕、分數） | 第 2、3 層把要顯示的東西交給位置，不自己 `getElementById`。issue 583（控制都在下方）就是「下方控制列」這個位置的規則。 |
| `copyText(text)`（`copy-text.js`）：放到剪貼簿，成功回 true | 唯一碰剪貼簿的地方（issue 1083）：先用瀏覽器的剪貼簿，不准時用隱藏的文字框。複製不了時由呼叫的人顯示文字讓人長按。 |
| 通知：`onResize`、`onHidden` | |

**在哪裡：** `src/devices/display/`：`scene.js`（建立 renderer、鏡頭、燈光、教練模型）、`picture.js`（`createPicture()`：畫一格、畫面大小和解析度、局部視窗、離屏畫一張圖、`canvas`；3D 被收走時不畫，回來先重做著色程式）、`shaders.js`（把看得到的東西的著色程式在背景分批做好，一次 6 種）、`dom.js`（`el` / `one` / `all`：查找畫面元素唯一的入口）、`lighting.js`、`stage.js`、`coach-look.js`、`practice-layout.js`、`fullscreen.js`、`fullscreen-tools.js`、`keyboard-room.js`、`loading-screen.js`、`front.js`（在前面還是在背景）、`camera-preview-layout.js`。別處不能再直接向 `document` 查元素、不能直接叫 renderer 畫圖或改大小、不能自己建立 renderer 和 OrbitControls（`tests/layers.test.js`）。

例外：`update.js`（更新程式必須在其他東西都載入失敗時還能動，所以不依賴任何模組；它的入口 `update-entry.js` 只多問「在哪個 App」，那個檔自己也不依賴別的）。App 裡版號按鈕只顯示版號，不檢查更新：App 由商店更新。

畫面上的具名位置（字幕、標題、分數、提示、選項）是「上下兩列」`devices/bars`，見下面那一節。版面的邊界量測（`observeStageInsets`）在場景鏡頭的 `framing.js`；搬進 ⋯ 選單的按鈕（正面、側面……）不算擋住畫面。

另外：`awake.js`（上課、看表演時螢幕不要睡：網頁用 Wake Lock，App 叫自己的橋）、`motion.js`（人的「減少動態效果」只在這裡讀：鏡頭直接切換、不滑過去，#1600）。

### 觸控 `devices/touch`

| 介面 | 用途 |
|---|---|
| `onGesture(owner, handlers)`：`tap`、`doubleTap`、`drag(dx, dy)`、`pinch(scale)`、`wheel` | 把畫布上的手勢交給「現在的主人」。主人只有一個（上課的取景、地圖、表演），由第 3 層指定。 |
| `firstTap`：人點過螢幕了沒 | 給聲音輸出解鎖用。 |
| `pause()` / `resume()` | 暫停時手勢不交給任何人。 |

**在哪裡：** `src/devices/touch/`：`index.js`（`onDocument()`：整個頁面的點擊、按下、按鍵；`onStageTap()`：點 3D 畫面，換成 −1…1 的座標；`touched()`）、`camera-gestures.js`（轉動和縮放畫面，每個地方同一套）、`live-input.js`（即時遊戲的左右拖曳和方向鍵）。指標、滾輪、觸控事件和整頁的點擊／按鍵在 `src/` 裡只出現在這個資料夾。

畫面上的手指只有一個入口：`createStageGestures()`（人 2026-12-15：「往上下移，移動多少以上才是移，往左移也是，如果移動太少，就是點擊」）。手指左右、上下都沒超過 `MOVE`（20 像素）就是點擊，後面的鏡頭和手勢完全看不到移動；超過了才從那一刻交給它們。每個手勢都記進回報包（`touch`：點、拖、縮放，移多少、多久、幾根手指）。單一主人：`createStageOwner(who)`。畫面上的手指現在歸誰，和場景鏡頭跟隨的來源是同一個答案（`lesson`、`map`、`show`、`kitten`）；手指只改「人的調整量」，再由現在的來源畫出來，所以一次拖動不會同時動到兩樣東西。個別按鈕的 `click` 屬於顯示它的模組。

另外：`press.js`（中間下方的麥克風：長按也當作點一下）；`taps.js`（什麼算一下點、什麼算雙擊：一根手指、在 `TAP.px` 和 `TAP.ms` 之內放開；所有數點擊的地方都問這裡，issue 663）；`second-tap.js`（連點兩下的第二下只算在第一下點的時候就在那裡的東西上：按了「跳過」，手指下換成課的「暫停」，或同一顆按鈕換了字，0.4 秒內同一個地方的第二下不算；整頁一條規則，哪一顆按鈕都不用自己擋）。

### 場景鏡頭 `devices/stage-camera`

3D 場景裡看教練的那台鏡頭。

| 介面 | 用途 |
|---|---|
| `follow(source)`：鏡頭現在聽誰的 | 來源有四種：上課的自動取景、地圖的導演、表演的分鏡、看小貓。一次只有一個。 |
| `person`：人的調整量（左右幾度、上下幾度、遠近幾倍）；`reset()` | 人的拖、捏和口令（「近一點」「側面」「俯瞰街景」）只改這個數字；換場景歸零（issue 305）。 |
| `laid(鏡位, 眼睛, { far, origin })` → `stand(…)` | 來源給自己的鏡位，這裡照 `round-eyes.js` 疊上人的調整量，再站過去。每個來源都走這一條，沒有第二條。 |
| `walls`、`ground`：她所在的地方說的牆和地面 | 小鎮給小鎮的（房子、樹的粗圖，山坡和山丘的高度），進關卡換成場地的，出來還回去（`flow/place-behind.js`）。來源自己不給牆。 |

**一套規則（人 2026-12-19：「統一成一套規則」）**，上課、小鎮、表演、計程車都一樣：
- 遠近用公尺，多近、多遠的規則在 [RULES.md](RULES.md)「鏡頭碰到什麼才停」；設定裡的「3D 相機遠近」每個地方一樣乘上去。
- 最低到攝影機底下的地面上 12 公分（小鎮的山坡、山丘也是），最高 89°（`round-eyes.js` 的 `FLOOR`、`HIGHEST`）。
- 牆：作者放的鏡位（表演的分鏡，`placed`）人沒轉動就照放；人轉了、拉遠超過它、或是程式算的鏡位（上課、小鎮），碰到牆就停在牆前。停在牆前時鏡頭變廣角，她在畫面裡一樣大、一樣位置，最廣到上下 51°（不管原本是哪種鏡頭）；再往外捏畫面不會變，人的調整量也停在那裡，往內捏馬上有反應。
| `personCanMove`：只讀 | 規則只有一條，見下面「一件事一套邏輯」的「手動鏡頭歸誰」。 |

**在哪裡：** `src/devices/stage-camera/`：`index.js`（`createStageCamera()`：`setPosition` / `copyPosition` / `lerpPosition`、`setTarget` / `copyTarget` / `lerpTarget`、`lookAt`、`fov` / `near` / `far` / `aspect` 加 `project()`、`laid()`、`stand()`、`update()`、`personCanMove`）、`director.js`、`framing.js`。主程式、關卡、娛樂模式裡 75 處直接改鏡頭的寫法都改成走這個介面；`tests/layers.test.js` 檢查別處不能再寫鏡頭的位置、鏡頭參數和看的點。讀（位置、距離、投影）不限制。 點小貓時鏡頭跟著來源 `kitten`（`coach/roam/kitten-look.js`，issues 780、782），地圖和課程的鏡頭不會跟它搶。看的時候她蹲下（`kittenLook.crouch`，`play-motion.js crouched()`，issue 795），鏡頭跟著她的眼睛。

`follow(() => 來源)`：鏡頭一次只跟一個來源——`lesson`（上課視角和自動取景）、`map`（小鎮的導演、開門）、`show`（表演的分鏡、表演後滑向瑜伽墊）、`kitten`（從教練的眼睛看小貓）。這個答案只在 `app.js` 給一次，每次有人寫鏡頭時都會問。每個來源拿到的是 `stageCamera.as(名字)`：輪到它時才寫得進「站在哪、看哪」，其他時候寫了沒有作用，並記在 `refused`（回報包看得到誰在不該寫的時候寫）。鏡頭的焦段不擋：來源離開時自己放回去。表演結束時先把鏡頭放回原處再交出去。

**點 3D 的順序**（`app.js` 的 `onTap` 一處決定）：選單 → 開著的車子鏡頭 → Luna（`coach/model/outfit.js`，連點 7 下換衣服）→ 貓咪和跟著她的寵物（`coach/roam/kitten-look.js`）→ 計程車（`coach/roam/car-cameras.js`）→ 計程車站牌（`coach/roam/taxi-stops.js`）→ 關卡的門和地面。每個模組自己說「這一下是不是我的」。

另外：`adjust.js`（人自己轉、拉、縮放了鏡頭多少，一處記著；換場景時歸零，issue 305、710）；`held-shot.js`（用說的或數字指定的鏡頭，`stageCamera.hold()`：取代那個地方自己的鏡位，跟著她走，牆、地面和手指照舊疊上去；換場景、點兩下、還原就放掉）；`stageCamera.round`：鏡頭繞著她的角度、高度角、距離。

### 手機相機 `devices/body-camera`

看人的那台相機（和場景鏡頭無關，名字要分清楚）。

| 介面 | 用途 |
|---|---|
| `start()` / `stop()`、`wanted`、`active`、`blocked(reason)` | |
| `frame()`：最新一張畫面（只在瀏覽器裡，不離開裝置） | 給姿勢模型。 |
| 通知：`onState` | |

**畫面的方向：** 跟著螢幕要：電腦、橫拿的手機要橫的（640×480，相機自己的整個畫面），直拿的手機要直的。電腦的相機本來是橫的，要直的會被瀏覽器裁掉兩邊：戰士二式平舉的手進不了畫面。

**在哪裡：** `src/devices/body-camera/`：`index.js`（`createBodyCamera()`：瀏覽器給的相機、頁面是否安全、支不支援）、`ask.js`（只問系統的權限，不留著開）、`session.js`（開關、幀率、相機斷線、把畫面交給姿勢模型；畫面和螢幕同一個方向，不同就把寬高對調再要一次；改幀率時每次連大小一起要，#2276、#2277）。`getUserMedia`、`mediaDevices`、`enumerateDevices`、`applyConstraints` 只出現在這個資料夾。

不在這裡的：相機和麥克風「要不要開」的意願（`devices/platform/media-wish.js`、`flow/default-media.js`）兩個裝置共用，屬於流程；`devices/stage-camera/camera-settings.js` 同時存相機幀率和場景鏡頭的遠近（同一個儲存鍵），留在上層當設定。

### 顯示卡 `devices/gpu`

顯示卡只有一張，3D 畫面、AI 模型、姿勢模型都在用。誰用了多少、還剩多少、被系統收走時怎麼辦，只有這裡知道（issue 585：教練貼圖 175 MB 加上 AI 模型，iPhone 進關卡時 3D 被收走，連頁面一起重啟）。

**被收走再還回來**（issue 796）：iPhone 會連程式自己畫的圖一起清掉。`drawn.js` 每半秒看一次場景，把新的畫布圖和房間的光（`scene.environment`）各留一份（共最多 64 MB），還回來時放回去。寫場地或房子的人不用做任何事；教練的圖來自她的檔案，另外由 `display/scene.js refreshCoachTextures` 重讀。

| 介面 | 用途 |
|---|---|
| `budget`：這台裝置給 3D、AI、姿勢各多少 | 依螢幕大小和裝置算一次；其他模組群照這個預算做事。 |
| `textureLimit()`、`fit(model)` | 圖片最長邊的上限（手機 2048、大螢幕 4096），在第一次畫出來之前縮好。 |
| `reserve(who, bytes)` / `release(who)` → 可以／不可以 | 要用一大塊之前先問：載入 AI 模型、進一個場地。不夠時由這裡決定誰讓（例如先放掉上一個場地）。 |
| `used`：貼圖、緩衝區、畫布各佔多少 | 回報包的記憶體數字從這裡來。 |
| `whenIdle()` | 顯示卡做完手上的事了（AI 推論和畫面不要撞在一起）。 |
| 通知：`onLost`、`onRestored` | 3D 被系統收走和回來。顯示層重新上傳畫面、教練層重載圖片，都聽這個。 |
| `pause()` / `resume()` | |

**在哪裡：** `src/devices/gpu/`：`index.js`（`onContext()`：3D 被收走和回來；`createLedger()`：誰佔了多少、放不放得下）、`textures.js`、`bytes.js`、`memory.js`、`tracker.js`（用量）、`owners.js`（每一塊是誰的）、`rest.js`（先從顯示卡放掉，東西還在，要畫時 three.js 自己再傳上去）、`completion.js`（做完了沒）、`scheduler.js`、`budget.js`、`policy.js`（誰先做、各用多少）。`webglcontextlost` / `restored` 只出現在這個資料夾。

記帳會把關：`ledgerLimit()` 給出這台裝置的上限（數字見 [RULES.md](RULES.md)「顯示卡記憶體一本帳」）。教練貼圖、場地的圖片（進場時量 `groupTextureBytes`，離開時放掉）、瀏覽器裡的 AI 模型都登記。場地放進去超過上限時，之後的場地改用手機尺寸的圖片（事件 `gpu-gate`）；已經蓋好的場地不會被拿掉。瀏覽器裡的 AI 模型載入前先問（`runner.js` 的 `mayLoad()`，放不下就是 `GPU_NO_ROOM`）。App 的自我測試會記下這台裝置上帳的實際數字。`logs/memory-diagnostics.js` 是紀錄服務，留在上層。

### AI `devices/ai`

跑語言模型的那個東西。上層只知道「給它一段話，它回一段話或一個動作」；用的是系統內建 AI、App 裡的原生模型，還是瀏覽器裡的模型，上層不知道。

| 介面 | 用途 |
|---|---|
| `status`：沒有／載入中（進度）／可用／失敗（原因） | |
| `load({ context })` / `unload()` | 載入前向顯示卡 `reserve`；被要求讓出時 `unload`。 |
| `ask(messages, { tools, timeoutMs })` → 回答或要做的動作 | 一次一個問題；可取消。 |
| `choice`：這台裝置用哪一個模型、為什麼 | 選擇的順序只寫在一個地方。 |
| 通知：`onState`、`onProgress` | |
| `pause()` / `resume()` | 暫停時不開始新的推論。 |

**在哪裡：** `src/devices/ai/`：`index.js`、`choice.js`、`native.js`、`worker.js`、`litert-web.js`、`context-settings.js`、`diagnostics.js`、`llm-models.json`。WebGPU（`navigator.gpu`）、App 的 AI 橋（`__yoga2NativeLLM`）、模型清單只出現在這個資料夾。

「載入和推論」在 `runner.js`，「問什麼、怎麼用回答」在 `coach/talk/local-ai.js`。載入瀏覽器模型前先問顯示卡的帳（`mayLoad()`）。

### 上下兩列 `devices/bars`

人 2026-12-15：「GUI，就是上下兩列也是 device」。人看的畫面本身是一個裝置，和麥克風、聲音一樣：只有上下兩列，每樣顯示在裡面的東西有一個具名的位置，上層寫位置的名字，不自己找元素（有測試）。

| 位置 | 在哪一列 | 內容 |
|---|---|---|
| `scores` | 上面，左邊 | 瑜伽課的兩個數字（在鏡頭、像教練），站在一公尺外的瑜伽墊上要看得到。`when(…)` 決定現在給不給：只有瑜伽課有；小鎮、表演、過關畫面時這個位置空出來，可以放別的。 |
| `caption` | 下面，訊息行 | 表演的字幕 |
| `barTitle` | 下面，第二行 | 這一列在講什麼（課程，或第 N 關） |
| `choices` | 下面，訊息行上面 | 互動表演的問題和選項、Cosplay 館的教練、衣服和褲子、結局 |
| `hint` | 下面，提示行 | 瑜伽課的提示和下面的數字（`devices/bars/hint.js` 每秒畫 4 次；issue 656 併進來） |

要顯示新的東西，就在這裡加一個位置；不新增浮在 3D 上的卡片、框或面板。

## 畫面的原則

人 2026-12-15：「GUI 介面是跟人溝通的介面，簡潔，上面一條，下面一條，不要一直長出新介面！盡量用圖形表示」。

- 畫面只有兩條：**上面一條**（三個裝置的圖示：麥克風、相機、聲音；外部 AI 的圖示；然後是少數幾個指令）和**下面一條**（唯一的控制列）。新的資訊放進這兩條，不新增浮在 3D 上的卡片、框或面板。要加任何元素之前，先說它放在哪一條。
- 上面一條的內容，由左到右：分數（在鏡頭、像教練，兩個小數字）、麥克風、相機、聲音、AI、地圖／瑜伽館（圖示）、選單。
- 按鈕至少 44 px（issue 1599）；字的大小跟著手機或瀏覽器的設定（issue 1598）；螢幕閱讀器和鍵盤碰不到被 3D 蓋住的東西（`devices/display/fullscreen-tools.js` 的 `inert`，#1585）；Esc 關選單和課程清單。
- 下面一條是一張卡、兩行、高度固定：上一行是訊息（提示、表演的字幕、過關的分數），下一行是標題和按鈕（課程是「課程＋開始帶練」，關卡的課是「第 N 關＋…」，表演是「關卡名＋暫停／跳過」）。訊息行沒有字時也留著，3D 畫面不會因為提示出現或消失而跳動。
- 圖示優先於文字；文字留給螢幕閱讀器。
- 每個裝置有三件事，分開管（`devices/platform/media-wish.js`）：

| | 是什麼 | 誰改 |
|---|---|---|
| 意願 | 人用圖示要求的，會記住 | 只有人 |
| 系統 | 權限給了沒、裝置現在開著沒 | 系統 |
| 需要 | 程式這一刻用不用得到 | 程式 |

  三個都成立，裝置才開著。圖示顯示的是意願，系統還沒給權限時多一個記號；程式暫時不需要，人看到的不變。權限被拒絕不會把意願關掉；回到 App 時重新檢查，沒有就再去要。

## 第 2 層：教練

教練會做的五件事。每一件有同樣的四個動作：`start`、`pause`、`resume`、`stop`，而且自己登記到暫停模組。

| 模組群 | 做什麼 | 用到的裝置 |
|---|---|---|
| 瑜伽課 `coach/lesson` | 課程的時間、動作、口令文字 | 顯示（下方控制列）、聲音輸出（口令） |
| 表演 `coach/show` | 一場表演：姿勢、分鏡、台詞、配樂、場地 | 場景鏡頭、聲音輸出、顯示（字幕）、顯示卡（場地要多少） |
| 走跳舞 `coach/roam` | 地圖上的位置、走路、轉身、跳舞 | 場景鏡頭（地圖導演）、聲音輸出（舞的音樂和時間表） |
| 對話 `coach/talk` | 說什麼、聽到的話是什麼意思、提示、要問 AI 什麼 | 聲音輸出、麥克風、AI |
| 姿勢觀察 `coach/watch` | 人的姿勢、分數、嘴巴在不在動 | 手機相機、顯示卡（姿勢模型）、顯示（骨架、分數） |

資料夾（`src/coach/`）：

| 資料夾 | 裡面有什麼 |
|---|---|
| `coach/lesson/` | `overlap.js`（關節錯開：各部位依序晚一點）、`life.js`（呼吸、重心、頭的微動，疊在姿勢上；身體晃，站著的腳不離開原位）、`course.js`（課程的時間和規則）、`rig.js`、`dance-pose.js`（把舞的一刻擺到她的骨架上，腳踩在地上不動）、`skirt.js`（裙子）、`humanoid-rig.js`、`motion.js`（姿勢）、`guidance.js`（要領）、`panel.js`（課程清單、播放按鈕、時間和口令的畫面）；課程內容在 `courses/` |
| `coach/show/` | `player.js`（播放一場表演）、`show-rig.js`（表演時接管教練的骨架）、`way-back.js`（鏡頭往後最遠到哪面牆）、`walk-aside.js`（表演中點地上，她走過去再走回來，issue 1298）；表演內容在 `shows/`，共用工具在 `show-kit/` |
| `coach/roam/` | `play-mode.js`（地圖上的教練）、`town-map.js`（小鎮地圖用資料說給 AI：每個門、三個計程車站、走路和坐車各幾秒）、`pet-follow.js`（她的寵物跟著她走：在她左後方，她走牠走、她停牠坐下看她；issue 1220；關卡裡坐在墊子旁，先選她腳那一邊，不坐在臉旁邊；issue 2147）、`play-motion.js`（走、轉、跳、舞的姿勢）、`dance/`（編舞，[DANCE.md](DANCE.md)：`moves.js` 舞步、`arms.js` 手臂的姿勢、`choreo.js` 這一刻每個部位在哪）、`play-world.js`、`play-decor.js`、`level-layout.js`（小鎮的街道和建築位置）、`tree-look.js`（所有樹、樹叢、山上植物的樹葉和樹皮，issue 1188）、`town-look.js`（小鎮的樣子：草地、影子、樹叢、天空）、`town-garden.js`（櫻花樹和花瓣、彩旗燈串、路口的拼花地磚）、`road.js`（ㄇ 形馬路）、`play-car.js`（計程車）、`car-cameras.js`（九宮格：八個自駕鏡頭和看駕駛的鏡頭）、`taxi-driver.js`（車裡和駕駛）、`taxi-stops.js`（三個站牌）、`taxi-ride.js`（坐計程車：從點站牌到下車，只有它管）、`mountains.js`（山壁）、`hill.js`（鐵塔的山：路怎麼走、多高、山頂在哪）、`hill-road.js`（把那條路畫出來）、`play-kittens.js`（小鎮和瑜伽館的貓）、`kitten-look.js`（點貓，從教練的眼睛看）、`tap-box.js`（手指有沒有點到小鎮裡的東西） |
| `coach/talk/` | `voice-panel.js`、`voice-session.js`（一段對話）、`voice-controls.js`、`voice-intents.js`（聽到的話是什麼意思）、`only-yoga.js`（只聊瑜伽、App 和小鎮看得到的東西；醫療的請他問醫生：固定的規則，問語言模型之前先擋）、`coach-tools.js`、`local-ai.js`（要問語言模型什麼）、`ai-check.js`（各 App 的自我測試問 AI 的同一份檢查：問只有它答得出來的話，看畫面上的字是不是它說的，記錄在 `devices/ai/watch.js`，#2433；平常不載入）、`coach-context.js`、`coach-background.js`、`hint-manager.js`、`hint-speech.js` |
| `coach/watch/` | `seen.js`（一個關節什麼時候算看到：在鏡頭數字、像教練分數、取景提示、姿勢檢查用同一條，#1505）、`debug-view.js`（相機／骨架除錯畫面什麼時候開、關，選單可以強制打開，issue 1421）、`pose-*.js`（相機看到的姿勢、分數、規則，含它的 worker）、`framing-hint.js`（手機要往哪移）、`skeleton.js`、`luna-frame.js`（比對的身材：Luna 的骨架做這一課，換誰當教練都比它；資料 `luna-frame-data.js` 由 `scripts/luna-frame.mjs` 產生，她的模型換了要重跑）、`mouth.js`、`mouth-activity.js` |
| `coach/body/` | `mass.js`（她的體重和哪些部位可以落地、每個部位的皮膚有多厚：骨架、重力檢查、受力點都用這張表，地板就是她站著時的腳底）、`simulator.js`（身體模擬器：姿勢停住時每個部位承受多少重量、哪些肌肉在用力，issue 1498；肌肉只算它轉得動的方向：膝和肘被往旁邊推、伸直的手肘由骨頭和韌帶撐，髖和腰同時往兩個方向受力就各算一組，側彎算被拉長那一側，垂到底的前彎由背的組織撐、後彎由背肌撐；算不出的：為了穩住而一起出力的肌肉、肩胛的肌肉、手腳靠在自己身上）、`effort.js`（「現在主要用到的肌肉」，給提示列，左右照人的左右寫，跟口令一樣；模擬器每 0.5 秒只算一次，字和畫都用同一份結果）、`marks.js`（受力點和用力的肌肉畫在她身上：遠遠看得到，不用讀字）、`warning-marks.js`（會受傷的提醒畫在她身上：✕ 和箭頭） |
| `coach/model/` | `coaches.js`（有哪些教練、現在叫什麼）、`glb-avatar.js`、`glb-file.js`（檢查一個模型檔）、`coach-glb.js`（換教練；讀不到就重新下載；表演中選的先存好，表演結束才換上，一次換一位）、`coach-store.js`（存在瀏覽器；`glbBytes`：模型在記憶體裡一律是位元組，Blob 只有人自己選的檔案，進門時讀一次，issue 1100）、`clothes.js`（穿哪件衣服、哪條褲子：只有它決定、下載、記住，哪位教練來都穿上）、`wear.js`（布料怎麼貼在身上：照每位教練的骨架量身，一件衣服＝一張布料圖＋幾個尺寸，`AT_LEAST` 是最少要遮住的範圍；著色器在她第一次畫出來之前就準備好，換衣服不重新編譯）、`outfit.js`（Luna 的運動裝）、`head-tilt.js`（檢查用：頭仰幾度） |

表演共用的工具（`src/show-kit/`）：

| 檔案 | 做什麼 |
|---|---|
| `key-poses.js` | 定點：一場表演裡哪幾秒要檢查教練的外型（`keyPoses`），從表演自己的動作表算出來；`tests/looks.test.js` 照著查每位教練 |
| `story.js`、`play.js`、`play-rules.js`、`teller.js`、`perform.js`、`dance-party.js`、`mv-camera.js` | 寫成清單的表演、互動的表演、它的規則、故事一句一句出字、照清單動身體、即時 DJ 舞會（`show.live` 接 `choreo.js` 與串流 24 秒 `cheer.js`）、MV 模式的運鏡（一首歌的哪一秒是哪個鏡位） |
| `poses.js`、`hands.js`、`bones.js`、`head-up.js`、`twin.js` | 現成姿勢、手指和抓東西（兩手捧圓的東西也在這裡：`holder().both`，故事裡用 `grip`；頭比肩膀寬的教練舉不過頭，改抱在胸前：`clearOfHead`）、骨頭的名字、抬頭看前面、第二位演員 |
| `place.js`、`place-looks.js`（天空、水面、紋路、水花、圓角、彎管：介面 1.9）、`gym-spots.js`、`tower-spots.js`、`ocean-spots.js`、`shapes.js`（圓的形狀拼動物）、`kitten.js`、`sea-life.js`（海洋動物）、`name.js` | 用簡單形狀蓋場地、東西的位置、小貓、教練的名字 |
| `noise.js` | 天空、海、水的雜訊（GLSL），全部 shader 共用一份；用整數算，手機的 GPU 才不會在格子邊斷開（#2125） |
| `sight.js` | 有沒有東西擋住；很大的網格分段記外框，只問射線經過的那幾段（#1969） |
| `shared.js` | App 寫、場地和表演讀（或反過來）的狀態，整頁只有一份（`small.js`、`packed.js`、`loading.js`、教練的名字）：頁面開著時發了新版，後來進的樓是新版的程式，它自己的那一份模組也讀得到 App 的 |
| `scan.js`、`packed.js`、`small.js`、`loading.js`、`dispose.js` | 掃描材質和模型、打包的檔案、手機尺寸的圖、下載進度、收乾淨 |

## 第 3 層：流程

資料夾（`src/flow/` 和 `src/logs/`）：

| 檔案 | 做什麼 |
|---|---|
| `flow/level-game.js` | 互動表演（`show-kit/play.js`，例如 gkmike 的破屋翻修，現在在建築公司）：現在第幾題、演完接什麼、中間上課再回來、看過的結局。規則在 `show-kit/play-rules.js`，畫面是 `devices/bars` 的 `choices`。 |
| `flow/live-game.js` | 即時遊戲（例如 gkmike 的數字門大作戰、IC設計龍頭，現在在建築公司）：show 給 `show.live.create({ lesson, seed, tour })` 回傳控制器（`view/choose/drag/key/hurry/backFromLesson`），show 自己的 `frame()` 推進模擬；這裡管手指（`devices/touch` 的 `onLiveInput`）、中間上課再回來、面板重畫、Tour 結束後往下走。面板形狀和 `level-game.js` 的 view 相同。 |
| `flow/level-room.js` | 進關卡前先騰出位子：鏡頭停在門前時放掉看不見的小鎮，場地才開始蓋；進去後放掉整個小鎮（鐵塔除外）；MV 模式不走門：畫面一黑就放掉整個小鎮（`inTheDark`）；離開時放掉玻璃的那張圖和這一關的音樂。規則和數字在 [MEMORY.md](MEMORY.md)。 |
| `flow/memory-phases.js`、`memory-trace.js`、`memory-check.js` | 每一段的顯示記憶體：換一步就記一行誰佔多少；3D 被系統收走的那一刻留下全部數字（[DEBUGGING.md](DEBUGGING.md)「3D 被收走時」）；完整測試檢查出來有沒有放乾淨（[BUILD-TEST.md](BUILD-TEST.md)「記憶體有沒有放掉」）。 |
| `flow/tour.js` | 選單的 Tour：一關一關走過去；Full Class：一堂接一堂；MV（`playMv`）：直接進有歌的那一關（關卡資料的 `mv: true`），一首接一首，沒有結尾。三個同時只有一個。人叫她去別的地方就結束（`play-levels.js` 的 `sent()`；小鎮裡的地面、貓、計程車由 `play-mode.js` 的 `setSent` 告訴它）。等的時間只算有在走的（`pace()`、`lasts()`）。 |
| `flow/play-levels.js`、`play-levels-state.js` | 關卡流程：地圖 → 進場 → 表演 → 上墊 → 上課 → 結果。只決定順序和每一步要叫誰；規則是純函式。 |
| `flow/level-venue.js`、`place-behind.js`（她身後的天空、霧、光，鏡頭最遠退到哪）、`curtain.js`（換場的黑幕）、`level-door.js`、`level-panel.js`、`level-gates.js`、`level-buildings.js`（樓本身一棟一個檔，在 `src/buildings/`）、`level-prefetch.js`、`level-progress.js`、`level-course.js` | 關卡用到的零件：場地載入和預熱、開門、上下兩條裡關卡的字和按鈕（只畫不決定）、地圖上的建築、預先下載、進度、這一關教哪一課。關卡內容在 `levels/`、場地在 `venues/`。 |
| `flow/wardrobe.js` | Cosplay 館：可以當教練的有誰（名單在 `coach/model/coaches.js`），點了就下載（`devices/net`），在原地換上，不重新開始（issue 1107「換GLB 不需要退出，可能要久一點」）。Cosplay 館會場（`venues/cosplay.js`）的人和名牌，在教練換成別人時重畫（衣櫥的 `people().whenChanged`，issue 1126）。換教練這件事只有 `coach/model/coach-glb.js` 的 `createCoachSwitch` 做，「換教練」卡片和「我的造型」也用它；放上舞台只有一個做法：`app.js` 的 `wearCoach`，開始時和每次換教練都用它（先拿掉、釋放舊的那個，一支手機只放一個教練，再放上存著的 GLB 或 Luna），由 `setCoachWearer` 交給 `coach-glb.js`。「換衣服」「換褲子」是同一條面板的另外兩頁，穿脫都交給 `coach/model/clothes.js`；「我的造型」那一頁交給 `flow/my-outfit.js`，這支手機做過的每一套都列在那一頁（issue 1118「我有做GLB怎麼沒得選」：`yoga2.my-outfits.v1`，最多 40 套，最新的在前），點一下就從主機用 ID 拿回來、在原地換上；主機沒有了就從清單拿掉。 |
| `devices/platform/developer.js` | 開發者選項：哪些選單項目是開發者的（效能、強制開相機骨架、AI 上下文、原始診斷），只在開關打開時顯示；App 預設關、網頁預設開，記住人的選擇（#1577）。 |
| `devices/platform/permission-help.js` | 權限被拒之後：每種 App 要到哪裡把相機、麥克風打開（`whereToAllow`），能開的就直接開設定頁（iPhone、Android：`openSettings`）。語音辨識有自己的開關，不是麥克風的（`whereToAllowSpeech`）。相機和麥克風按鈕、相機和語音的訊息都問這裡（#1588）。 |
| `devices/code/signed.js` | 玩家的房子是誰做的（issue 2080）：打包時簽章（`scripts/building-pack.mjs`、`building-key.mjs`，私鑰只在打包的 Mac 上），網頁內建公鑰，從主機拿到的和裝置上存著的都先驗；沒簽、簽錯、被改過、是另一棟的，都不載入並說明原因 |
| `devices/platform/sound-session.js` | 和別的 App 一起出聲（[REMOTE.md](REMOTE.md)）：頁面的聲音用可以混音的那一種，網頁版只在自己的麥克風要用時（`listens`，由 `flow/default-media.js` 說）放開；App 說別的 App 在通話時（`app-call`），麥克風就讓出去，結束再恢復。原生的那一半：iPhone 是 `ios/Yoga2/SoundSession.swift`，只有它設定手機的聲音。 |
| `devices/platform/heat.js` | 手機多熱（issue 2262）：App 問系統，把級別（normal、fair、serious、critical）交給頁面；網頁讀不到，就是不知道。`devices/gpu/budget.js` 在 serious 馬上把 3D 和動作分析降到一半以下、critical 降到四分之一，不等變慢；涼了一級一級回來。critical 時教練說一次。使用者關掉自動調整時不動。原生：`mac/Yoga2/HeatBridge.swift`（iPhone、Mac）、`HeatBridge.java`（Android） |
| `coach/lesson/skin-ease.js` | 髖往旁邊打開時的皮膚：一般蒙皮會在胯下旁邊鼓一包、在髖外側凹進去。載入時把每邊的髖彎到幾個角度，把那一圈撫平，存成 morph target；動作時 `rig.js` 的 `setEase()` 照大腿的方向混合。只做衣服和皮膚是同一張網的 Luna（#2949、[REAL_BODY.md](REAL_BODY.md)） |
| `coach/lesson/round-head.js` | 手臂繞過頭：頭比肩膀寬的教練（阿橘、大肥魚），跳舞和表演時手臂從頭旁邊過，不穿進去；頭多寬照每位教練自己的皮膚量 |
| `coach/lesson/skirt.js` | 裙子（#3033，[DANCE.md](DANCE.md)「裙子」）：整圈掛在腰上，分 24 片，每片上下兩段，只往外擺、不繞圈；腿在下面推多少就讓多少，彎腰時整圈往下垂，不穿過腿和地板。裙布、圍裙、蕾絲在同一個位置就跟同一片，所以一起動。模型裡有 `Skirt…` 骨頭的教練才有；`rig.js` 每擺一個姿勢就算一次，表演和分身也有 |
| `coach/lesson/luna-bend.js` | Luna 彎腿時的形狀（#2949）：模型本身是站直的形狀，腿一彎或打開，臀部、膝蓋、大腿內側就照角度換成 ChatGPT 做的形狀；樹式、深蹲、嬰兒式皮膚碰皮膚的地方，和前彎、三角式、眼鏡蛇式的手臂，再多修一點。`rig.js` 每擺一個姿勢就套一次，表演和分身也有；靠指紋認出這個 Luna，別的教練不動。直接改那幾千個點，不用 morph target（樹式就要 22 個，手機記憶體不夠，#2940） |
| `coach/lesson/luna-bend-data.js` | 上面那些形狀的數字，由 `scripts/luna-bend.mjs` 從 `tools/coach-glb/body-lab/c5` 產生，不要手改 |
| `coach/lesson/sport01-bind.js` | 運動服和花瓣 01 共用的軀幹修正。由 `tools/coach-glb/body-lab/sport01/baseline.mjs` 取出 J4 與彎腿共用的頂點，讓彎腿時保留新版身型。 |
| `coach/lesson/hop.js` | 上課中跳到別的時間（「下一個」「再一次」、點清單裡的動作），她的身體怎麼過去：站著的動作用 `coach/show/arrive.js` 在 0.8 秒內轉過去；從墊子上起來或下去，用 `flow/dissolve.js` 讓前一個畫面淡出。拖時間軸、選單開著、換了教練時不做。 |
| `coach/show/arrive.js` | 表演接到上課，她的身體（issue 2253）：表演最後的每個關節記下來，0.8 秒內轉到上課的姿勢，和鏡頭一起動，腳一直在地上。`app.js` 每一格先拿掉、擺好上課的姿勢、再疊上去；要求減少動態效果的人直接切 |
| `devices/net/player.js` | 玩家字串和這台裝置的金鑰。字串給人看，只能列；改東西（重做、移除、認領、綁定碼）要金鑰，金鑰只有 `devices/net/host.js` 送給主機，不顯示、不進回報（issue 2088）。字串（issue 1084）：這台裝置一個 16 位十六進位的字串，做一次就記住。字串也可以是名字（例如 `gkmike`，人說「gkmike 就是string」）：只有 Claude 打包別人的房子時在主機的 `owner.json` 寫上，裝置不能用名字送出或認領；查的時候兩種一樣（`player.js` 的 `stringOf`，房子和造型都用它）。換手機或多一支手機用「綁定碼」（人：「做「綁定碼」功能」）：舊的那支在我的街區按「綁定新手機」，主機給一個 6 位數、10 分鐘內有效、只能用一次的碼（`buildings.py` `pair_code`，只放在記憶體）；新的那支按「輸入綁定碼」，就改用同一個字串（`player.js` `usePlayer`），那個字串的房子也搬進來，然後重新開始。碼錯太多次（每個位址一小時 8 次）就擋下。裝置的字串也可以取一個名字（人說「My string is cywang」）：主機 Drive 上的 `buildings/names.json`（名字 → 一串或好幾串 16 位字串，Claude 手動寫），用名字或原字串查到的一樣，公開清單和「我的字串」顯示名字。每一棟在街區裡有自己固定的一塊地（人：「新房子就是選一個空地蓋」，選「自動挑空地，已蓋好的不動」）：`my-buildings.js` 給新的一棟第一塊空地，移走一棟就留下空地，沒蓋成的不占地；`level-layout.js` `lotsOf` 是地的固定順序，`gateSpots` 依 `{ lot }` 放。在別人的清單上按一棟（issue 1104「改成：第一次加進來，第二次才走過去」）：第一次加進來，人留在原地；下載好之後再按同一棟，才走過去。新的一棟下載好就直接加進小鎮（`my-buildings.js` `bring` → `town-registry.js` `addOwn` → `play-levels.js` `grown()` 重排關卡、重畫地圖），不重新開始；只有已經在小鎮裡的那一棟換新版本，才等空檔重新開始。打包時 `owner.json` 也可以寫 `core`：這一棟是小鎮裡哪一關的複本（gkmike 的三棟，人說「這三棟先在core 內」）；還在小鎮裡時，清單上按它是走過去，不另加一棟。`host.js` 送主機的每個請求都帶 `X-Player-Id`，主機靠它知道房子、教練是誰的；給朋友後，朋友能列出來挑。只能列，不能刪或改。 |
| `flow/look-editor.js` | 造型編輯（人 2027-01-02：「cosplay 那一個就應該要有编辑能力」）：Cosplay 館的選項，網頁版和四個 App 都有（人 2027-01-02：「所有版本都上」；檔案由 `scripts/build.mjs` 放進 App）。把現在的教練放進 ChatGPT 的 GLB Editor（`tools/glb-editor/`，同一份，不另寫一個），蓋在整頁上；「穿上」檢查過才換（`coach-glb.js` 的 `createCoachSwitch`），名字是教練名加「・造型編輯」（`coaches.js` 的 `EDITED`），最後改好的一套留在這台裝置（`coach-store.js`，`yoga2.look`），換了別的教練再按「改好的造型」穿回來。編輯器在一個框裡跑（`devices/display/editor-frame.js`），CSP 不准它連網路，所以模型和照片不離開裝置。編輯器跟 App 之間只有 `window.glbEditor`（`editor.js` 最後一段）和 `in-app.css`。編輯器有的工具一項都不藏（人 2027-01-02：「都不該被藏起來，變成menu」「包含右邊的選擇」）：「更多工具」打開下方的選單，分檢視、編輯、物件、檔案四頁，裡面就是編輯器自己的按鈕和右邊的面板，搬過來而已（`devices/display/editor-menu.js` 的 `MENU`）。編輯過之後，Cosplay 館有「原來的造型」，按一下就回到原本的教練和衣服。開著時 App 停住、不畫、關麥克風（暫停的名字是 `look-editor`）。Luna 的 01、05 和運動服是換上去的貼圖，打開前由 `coach/model/glb-picture.js` 放進模型；`src/outfits/` 的衣服不在模型裡，打開時會說。網址由 `scripts/sync-pages.mjs` 寫在首頁的 `data-look-editor-url`，`dist/`（App 帶的）沒有。 |
| `flow/my-outfit.js` | 我的造型（客製化）：存教練的參考圖、選一張圖上傳給主機、記住這次的隨機碼、問主機好了沒、做好就取回 GLB 換上。跟主機講話只經過 `devices/net/host.js`，選圖只經過 `devices/display/pick-picture.js`。主機那一邊是 `report-server/outfits.py` 和 `scripts/outfit-job.mjs`（ChatGPT 的）。造型是誰的（issue 1087）：上傳時帶的 `X-Player-Id` 由 `report-server/outfit_owners.py`（Claude 的）記在 Drive 的 `outfit-owners.json`；這支手機以前做的，打開「我的造型」時自動認領一次（`claim`；在那之前不問主機，打開網頁不送玩家字串，和 `privacy.html` 寫的一樣）。Cosplay 館 → 我的造型 →「看別人的造型」輸入字串（或名字），列出那個字串做好的造型（`browse`，`GET /api/player/<字串>/outfits`），按一下就穿上，也加進這支手機的我的造型，但不算這支手機做的（不認領）。主機上這個字串（和它的名字）的造型也會補進來。每一套的小圖（issue 1147）由 `report-server/outfit_thumbs.py`（Claude 的）用 Blender 畫一次、存在 Drive 的 `thumbs/`，App 經 `host.take` 一張一張拿、存在手機上（`picture`）；「移除造型」（issue 1146，`remove`）只從清單拿掉，記在手機和主機的 `outfit-removed.json`，GLB 留著。 |
| `flow/my-songs.js` | 夜總會的客製舞曲（issue 2983，只有網頁版；商店 App 由 `flow/custom.js` 關掉）：送主題和舞風給主機接單、記住這首的隨機碼、問主機好了沒、做好就取回 `song.json` 和 mp3 給 `show-kit/dance-party.js` 播放，也能用朋友的字串看別人的舞曲。跟主機講話只經過 `devices/net/host.js`。 |
| `flow/rooms.js` | 可以走進去選東西的房間（Cosplay 館、建築公司、寵物店）：哪一關的房間就問哪一個，介面一樣（底下那條面板、點的和說的都可以）。寬螢幕和手機橫拿時選項是右邊的一張卡片：房間鋪滿整個畫面，她站在卡片留下的那一塊正中間；過關畫面橫拿時，她整個人在下面那條的上方；直拿時，她整個人站在上面那排按鈕（量真正的位置：手機的時鐘、瀏海會把它往下推，`bars.above`）和下面那條之間，放不下才縮小一點（`createClearPicture`，#2133）。 |
| `flow/custom.js` | 客製化在哪裡有：一條規則 `noCustom(app)`。所有 App（iPhone、Android、Mac、Windows）只有跟著 App 一起來的東西，不拿為單一玩家做的建築、造型、寵物（不問主機、不下載、不載入；App Store 4.7.2、1.2、2.1，Google Play 裝置與網路濫用、使用者產生內容）；只有網頁版有。my-buildings.js、my-pets.js、app.js 都問這裡。 |
| `flow/company.js` | 建築公司（issue 1007）：說說想要的房子、加一張照片、送出、看我的街區；在我的街區按一下複製房子的 ID、複製「我的字串」、看別人的房子（輸入字串或 ID，有小圖，按一下加進來）、公開的房子、公開的字串（每個字串蓋了幾棟，按一個看他的房子，issue 1088）、移走一棟（issues 1075、1084）。說的話在描述時當描述（`heard`），送出交給 `flow/my-buildings.js`。 |
| `flow/my-pets.js` | 寵物店（issue 1220）：上傳自家寵物的照片（只有這台裝置知道的 64 位元 ID）、問主機看懂了沒（`report-server/pets.py` 用 Mac 的 Vision 看出是貓還是狗、毛色）、存在裝置上、哪一隻跟著她（自己的、小鎮的貓狗、不帶）。 |
| `flow/pet-shop.js` | 寵物店的房間：上傳照片、我的寵物、小鎮的貓狗、不帶寵物；問 `flow/my-pets.js`。 |
| `flow/my-buildings.js` | 我的街區：送出蓋樓請求（只有這台裝置知道的 64 位元 ID）、問主機蓋好了沒、取回 zip 存在裝置上（`devices/code/bundle.js`）、啟動時把存著的樓加進小鎮（`flow/town-registry.js`）；`take(id)` 用別人給的 ID 先問主機有這一棟，再跟自己的一樣收下；`browse(字串)` 列出那個字串蓋好的房子，沒給字串就是公開清單；`players()` 列出公開的字串；`look(id)` 拿小圖；啟動時替自己以前蓋的房子向主機認領一次（`claim`）；`remove(id)` 從這台裝置移走（Drive 上還在，用 ID 能加回來）；已收下的有新版本就重新取回，蓋好時在空檔重新開始；主機沒有它的紀錄時，已收下的照樣留在小鎮。 |
| `flow/town-registry.js` | 小鎮的名單：關卡、章節、場地、表演、外觀。內建的（產生的 `src/levels/index.js` 等）加上玩家自己的（`addOwn`，id 一律 `own-<8 位十六進位>`，放在「我的街區」：小鎮北邊同一張地圖上的街區，最多 16 棟，issue 1070）。要問有哪些樓的都來這裡問。 |
| `flow/pause.js` | 暫停：誰按住、哪些事要停（issue 578）。 |
| `flow/her-line.js` | AI 用 `say` 要教練說的話：先停住正在進行的事（在 `pause.js` 按住 `her-line`，只有她的聲音不停），說完一會兒再放開。什麼時候停、等多久、聲音沒出來怎麼辦，只在這裡；哪一句是這種話，由 `coach/talk/lines.js` 的 `stands` 記著（`tests/her-line.test.js`）。 |
| `flow/pause-parts.js` | 暫停時停哪些事：她的課、表演和音樂、她的聲音（人說話時聲音不停）、歡呼音樂（`tests/app-wiring.test.js` 真的跑）。 |
| `flow/course-dispatch.js` | 瑜伽課唯一的改變入口：動作經過 reducePlayback，記下是誰做的（最後 30 個，完整測試印出來）、寫進活動紀錄、同步下方列和她的聲音。 |
| `flow/app-records.js` | app.js 的兩件記帳：每個動作寫進執行紀錄和活動紀錄（相機、AI 的步驟也標在記憶體紀錄），AI 模型在顯示卡帳上的佔用（issue 1189）。 |
| `flow/stage-rules.js` | 舞台的兩條規則：人什麼時候可以轉、縮放 3D（準備好、鏡頭沒在滑到小貓、遊戲沒用手指），和場景的名字（名字換了，視角歸零，issue 305）。 |
| `flow/camera-retry.js` | 相機的姿勢模型載不進來：伺服器有回應就記下，等沒有課、表演、關卡時重開一次頁面（issue 627）。 |
| `flow/show-walk.js` | 表演中點地上：用一個暫停（`walk`）停住表演，她走過去再走回來，放開後表演從停的地方繼續（issue 1298）。 |
| `flow/show-said.js` | 表演的按鈕用講的：暫停、繼續、跳過、快一點、拍照。 |
| `flow/dissolve.js` | 表演接到上課：表演的最後一個畫面蓋在上面、0.45 秒淡出，下面已經是上課的畫面。道具、燈光、魚群不會一格就不見（#2253）。 |
| `devices/platform/web-mcp.js`、`web-mcp-token.js`；`devices/net/web-line.js`、`devices/net/own-relay.js` | 網頁版讓外部 AI 操作的兩種方法（#2784，[REMOTE.md](REMOTE.md)「網頁版」）：把指令交給瀏覽器的 WebMCP，和它的開關（試用碼只放在 `web-mcp-token.js`）；網頁到雲端中轉站的線，和 `ios/Yoga2/CloudLink.swift` 做一樣的事，開關的畫面照用 `cloud-switch.js`。`own-relay.js`：網頁版配對自己電腦上的個人中轉站（#2808，和 `ios/Yoga2/OwnRelay.swift` 同一套），`web-line.js` 用它走 `own` 這條路。 |
| `flow/ai-mode.js` | AI 模式：手機上的 AI、Wi-Fi AI、雲端 AI，三選一；選了就是打開（先同意），換一種時前一種關掉（[REMOTE.md](REMOTE.md)）。 |
| `flow/overlook.js`、`photo.js` | 瞭望鐵塔：把真的小鎮搬到腳下；拍整個城市的照片、顯示、存檔。 |
| `flow/way-out.js` | 離開關卡回到地圖：變暗、收場地、教練站回那棟樓門口。還沒走完時（`out`），Tour、Full Class、要去的下一關都等她出來；這時的「回地圖」（按的、說的都走 `play-levels.js` 的 `toMap()`）把要去的下一關取消。 |
| `flow/early.js` | 網頁第一個跑的程式：App 還在下載時就先要教練的模型。 |
| `flow/menu.js` | ⋯ 選單：打開時按住暫停；Tour 按鈕（從第 1 關瑜伽館開始，有課的關各走一次）、Full Class 按鈕（瑜伽館每堂課一堂接一堂，issue 1389）、MV 按鈕（夜總會的歌一首接一首）。 |
| `flow/remote.js`、`remote-commands.js`、`remote-http.js`、`remote-diary.js`、`remote-things.js`、`remote-speech.js`（她正要說什麼）、`remote-talk.js`（`wait_event`：使用者對著 App 跟 AI 說話）、`remote-log.js`（發生了什麼，一件一行）、`remote-guide.js`（給第一次連上的 AI 的玩法）；`devices/platform/ai-consent.js`、`ask-person.js`（AI 請本人按的確認）、`remote-switch.js`、`cloud-switch.js`、`tab-visit.js`（只到這個分頁關掉為止的開關）、`ai-button.js`（AI 圖示） | 讓 AI 操作（issue 2271、2297，[REMOTE.md](REMOTE.md)）：打開前的說明和同意、給 AI 的紀錄和分頁、AI 借用的聲音和本機 AI 用完還原，相機和麥克風一來就關、本人同意才開；接起來、唯一的一份指令、REST 和 MCP 的回答；選單裡的開關和 key。收發在 App 的原生端：iPhone 和 Mac 共用 `ios/Yoga2/RemoteServer.swift`、`RemoteGuard.swift`、`PhoneCertificate.swift`，Mac 自己的位址和 key 在 `mac/Yoga2/RemotePlace.swift`、`RemoteKeys.swift`；Android 是 `RemoteBridge.java`、`RemoteServer.java`；Windows 是 `windows/Yoga2/RemoteBridge.cs`、`RemoteServer.cs`、`RemoteStore.cs`、`RemotePlace.cs`、`RemoteCertificate.cs`。電腦上的字：`devices/platform/index.js` 的 `ofDevice`，和 `index.html` 的 `of-phone`、`of-computer`。 |
| `flow/remote-body.js`；`coach/lesson/adjust.js`、`coach/lesson/pose-places.js`（手、腳、腰、頭的常用位置）、`coach/watch/skeleton-now.js`、`courses/pack-write.js` | AI 動教練的關節（[REMOTE.md](REMOTE.md)「專家用說的改姿勢」）：一步一步疊在姿勢上的寫法、讀整副骨架、把課程和姿勢寫回課程包。 |
| `flow/remote-coach.js` | AI 下載、換上、退回教練的 GLB（[REMOTE.md](REMOTE.md)）。 |
| `flow/remote-events.js` | 畫面和課程變了，照 MCP 的 Events 標準讓 AI 問得到（[REMOTE.md](REMOTE.md)）。 |
| `flow/screen-words.js` | 現在的畫面用文字說（[REMOTE.md](REMOTE.md)）：有名字的東西（招牌的字 `userData.sign`、`userData.says`、固定的幾個名字）在畫面的哪一邊、多大。 |
| `flow/remote-menu.js`、`remote-packs.js` | 選單的每一項給 AI 的位置：設定、指令，或為什麼留給人（多一個按鈕沒寫就不過）；AI 下載、加、退回課程包（[REMOTE.md](REMOTE.md)）。 |
| `flow/ai-for-yoga.js` | AI 只在練瑜伽時開（issue 1189）：在瑜伽館，或小鎮關卡正在教課；其他時候（小鎮、關卡的秀）關掉 AI，App 放掉模型，顯示卡記憶體留給 3D；回到瑜伽再載入。語音面板每次載入 AI 都先問這裡。 |
| `flow/visit-switches.js` | 換課是換一頁：這一次來訪裡人切過的開關（帶練語音、教練語音回覆、自動取景、教練骨架、省電模式）和速度跟著到下一頁，只留在這個分頁；離開超過 10 分鐘就是新的來訪，一切照平常。 |
| `flow/default-media.js` | 開機和回到 App 時，照人的意願去要相機、麥克風、聲音（規則在 `devices/platform/media-wish.js`）。 |
| `flow/report-panel.js`、`report-core.js`、`pack-panel.js`；`devices/platform/save-file.js` | 回報問題、存檔、課程包。 |
| `logs/` | 紀錄：`runtime-log`、`failure-log`、`activity-log`、`memory-diagnostics`、`task-performance`。另有 `task-performance-panel.js`（選單裡的效能數字）。只有 `app.js` 建立它們，下層用傳進去的函式（`onRuntime`、`onFailure`）寫。 |

`src/` 最上面只剩 `app.js` 和不屬於任何層的四個檔：`release.js`（版號）、`versioned.js`、`update.js`、`update-entry.js`（更新，必須能獨立運作）。

`tests/layers.test.js` 守著：流程不自己播表演、不自己蓋場地、不自己建按鈕，`play-levels.js` 的行數也有上限。

## 現況

資料夾就是層：

```text
src/app.js        第 4 層  接線、開機順序、主迴圈、唯一的 dispatch
src/flow/ logs/   第 3 層  流程、紀錄
src/coach/        第 2 層  lesson · show · roam · talk · watch · model（內容：courses/ shows/ show-kit/）
src/devices/      第 1 層  sound-out · mic · bars · display · touch · stage-camera · body-camera · gpu · ai · net · code · language · platform
```

- 第 0 層的東西（Web Audio、`speechSynthesis`、`SpeechRecognition`、`getUserMedia`、指標事件、`camera` 的寫入、`renderer`、找元素、`webglcontextlost`、`navigator.gpu`、原生 AI 的橋）都只出現在它的裝置資料夾裡，各有一條測試。
- 沒有任何檔案 import 上一層的檔案（`devices` < `coach` < `flow`、`logs` < `app.js`），有一條測試。

## 怎麼守住

`tests/layers.test.js` 給每個裝置一條檢查：它的關鍵字（例如 `speechSynthesis`）在 `src/` 裡只可以出現在指定的資料夾。之後有人在別處直接用，單元測試就會失敗。所有檔案也檢查 `import`：不可以 import 上一層的資料夾（同一條測試，依資料夾判斷層）。新檔案放進哪個資料夾，就受那一層的規則管。

## 已經定下來的擁有者

| 事情 | 擁有者 | 其他人怎麼用 |
|---|---|---|
| **暫停**：教練的所有事一起停、一起繼續 | `flow/pause.js` | 要暫停的人 `pause.hold('名字')`，好了 `pause.release('名字')`。會動、會出聲的東西 `pause.register('名字', { pause, resume })`；可以加 `{ except: ['hearing'] }` 表示某個原因不停它。現在按住的人有 `menu`（選單）、`show-button`（表演的暫停）、`hearing`（人在說話，到她回答完）、`kitten`（上課中看小貓）和 `walk`（表演中走過去）。 |
| **手動鏡頭歸誰** | 場景鏡頭的 `personCanMove`，只有 `app.js` 的 `whoMoves()` 設定它 | 沒有人設定它。規則每個地方都一樣，暫停時也可以動：[RULES.md](RULES.md)「現在人能不能動鏡頭」（程式是 `flow/stage-rules.js` 的 `personMayMove`）。 |
| **瑜伽課的時間和播放狀態** | `app.js` 的 `dispatch` | `dispatch({ type: 'play' / 'pause' / 'seek' / 'tick' })`。 |
| **關卡走到哪一步** | `flow/play-levels-state.js`（規則）、`flow/play-levels.js`（執行） | `levels.command(...)`、畫面上的按鈕。 |
| **表演的時間、音樂、結束時刻** | `coach/show/player.js`（流程只問它結束了沒） | `levels.pause()` / `levels.resume()`、`levels.showTime`（只讀）。 |
| **教練在地圖上的位置和動作** | `coach/roam/play-mode.js`、`coach/roam/play-motion.js` | `playMode.run([...])`；每一格由主迴圈給它經過的時間。 |
| **AI 模型的選擇和載入** | `devices/ai/choice.js`（選哪個）、`devices/ai/runner.js`（載入和推論） | App 只照 `choice.js` 的順序做。 |
| **版本號** | `release.js`（由 `package.json` 產生） | `versioned(url)`。 |

## 一件事一套邏輯

每一件事的唯一規則、規則在哪個檔案、用哪個測試守住，全部列在 **`docs/RULES.md`**（「規則一覽」）。這裡不再另外寫一份。

## 暫停模組

`flow/pause.js` 是「教練暫停」唯一的入口（issue 578）。

```text
選單打開 ── pause.hold('menu') ──┐
（之後別的東西也可以按住）       ├─► pause.js ──► 瑜伽課  ：dispatch pause／play
選單關閉 ── pause.release('menu')┘       │        關卡    ：levels.pause()／resume()
                                         │        口白故事：voicePanel.holdLines()／goLines()（人說話時也停）
                                         │        語音    ：voicePanel.hush()／unhush()（人說話時不停，她要回答）
                                         │        音樂    ：soundOut.pause()／resume()（應援的音樂）
                                         │        走到旁邊：flow/show-walk.js 的 walk.hold()（issue 1298）
                                         └──────► 主迴圈  ：走路、轉身、跳舞的時間不前進
```

- **暫停只是教練暫停**（人 2026-12-19）：停的是教練的課、表演和音樂、她說話、她走跳舞的時間；畫面、小貓、鏡頭照常，人照樣可以轉、縮放。
- 選單開著時畫面停在最後一格（issue 618），那是選單的事，不是暫停的一部分：主迴圈看 `pause.reasons` 有沒有 `menu`；人動了鏡頭才重畫。
- 可以同時有好幾個「按住的人」，最後一個放開才恢復。
- 每個登記的東西只停「當時正在跑的」，恢復時只把那些接回去。課除外：課要不要接著上，只有下面說的那一個地方記。
- 恢復的順序和暫停相反。其中一個出錯會記進失敗紀錄，其他的照常。
- **暫停結束後課要不要繼續，只有 `flow/pause-parts.js` 記**（`going`）：暫停中誰要課開始（回答完、「跳到下一個」、按鈕、關卡的課），都等最後一個放開才開始，不會在選單後面、看小貓時、她回答時自己跑；暫停中說「暫停」、離開瑜伽館或換了課，就不再繼續。人自己按「繼續」時，選單和看小貓先結束（`letGo`）。每個課程動作做完，`app.js` 都告訴它（`course(action)`）。

走路、轉身、跳舞的時間由主迴圈停（`app.js`：暫停時經過的時間是 0），不另外登記。

## 主迴圈

`app.js` 的 `animate` 每一格依序做：

1. 瑜伽課往前走，只有在上課而且不在娛樂模式時。
2. 擺教練的姿勢，三選一：關卡的表演、娛樂模式的走跳舞（暫停時經過的時間是 0）、瑜伽課的動作。
3. 關卡的計時和地圖視角。
4. 決定手動鏡頭歸誰，更新鏡頭。
5. 提示和語音的更新（暫停時不做）。
6. 自動取景、畫出這一格。

凡是「每一格要做」的事都放在這裡，不要另外開自己的 `requestAnimationFrame`；這樣暫停、畫面隱藏、降低更新率才會一起生效。

## 解 issue 時怎麼動架構

1. 先問「這件事歸誰管」。找不到擁有者，或是有兩個地方各管一半，那就是 bug 的來源：先把擁有者定下來。
2. 不要在呼叫端「記住原狀、做完還原」（issue 579）。改成由一個地方照規則算。
3. 不要在呼叫端為新的情況多補一個呼叫（issue 578）。改成共用的模組，讓每一塊自己登記。
4. 要用裝置（出聲、聽、畫、收手勢、動鏡頭）就叫裝置層；裝置層還沒有那個介面，就先加在裝置層。
5. 改完更新這份文件的表，並且讓新模組有自己的單元測試；issue 的情境另外放進 `scripts/release-test.mjs` 的 issue 區。

## 新功能要回答的問題

寫之前先回答，答案寫進 [RULES.md](RULES.md) 那件事的規則，並且各有一個測試；不適用就說不適用。

1. 做到一半**離開**、按停止、再按一次、連按兩下，會怎樣？程式每次等待之後，有沒有再問人還要不要？
2. **暫停**、打開選單、人開口說話、切到**背景**再回來，會怎樣？
3. **重新開頁面**記得什麼？網址帶的選擇還算不算？
4. 在這時**換教練**（不重新開頁面）、換衣服、帶寵物，誰要跟著更新？
5. **五個平台**各有沒有？做不到的，按鈕有沒有藏起來？最舊的系統可以嗎？
6. 站姿、地板、**左右**、手機直拿和橫放、手機很忙（每秒只看兩次）時對不對？
7. 開了**減少動態**、靜音、不給相機或麥克風、沒有 AI 時怎麼用？
8. **存不了資料**、沒網路、送出去沒有回音、主機沒開時，人看到什麼？會不會變成兩份？
9. 這件事的狀態記在哪**一個**地方？程式自己做的，會不會蓋掉人做的？
