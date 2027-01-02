# 功能總表

更新日期：2026-12-26（對照到 v0.20.89）。人在網頁或 App 裡碰得到的每一個功能，一列一個：做什麼、程式在哪、各平台差在哪、哪份文件寫它、哪些測試守著。用字照 [TERMS.md](TERMS.md)。

**怎麼讀**

- **平台差異**：網頁、iPhone、Android、Mac、Windows。「一樣」是五個都一樣（同一份網頁程式，沒有分平台）；只寫不一樣的地方。「App」是四個商店 App。
- **文件**：沒寫資料夾的都在 `docs/`。`缺` 是沒有文件說到它；`不符` 是文件說的和程式不一樣，後面是文件的位置（現在沒有）。
- **測試**：`名字` 是單元測試 `tests/<名字>.test.js`（`tests/docs.test.js` 檢查這裡寫的程式、文件、測試都在）；「完整」是 `scripts/release-test.mjs` 裡的那一段；「自測」是 App 的自我測試（iPhone、Mac 的 `SelfTest.swift`，Windows 的 `SelfTest.cs`，Android 的 `scripts/android-self-test.mjs`）；`缺` 是沒有測試執行到它。「比對文字」是測試只讀原始碼找字串，沒有執行。

**怎麼保持最新**

1. 加、改、拿掉一個功能的 PR，同時改這裡的那一列。沒有文件或測試就寫 `缺`，不要空著。
2. 改了選單（`src/index.html`、`src/devices/display/fullscreen-tools.js` 的 `GROUPS`），對一次第 10 節；改了聽得懂的話，對一次第 7 節。
3. 每次發版後跑 `node scripts/docs-behind.mjs`：列出上面那一版之後改過、這裡有寫到的程式。對過、改好，再改上面的日期和版號（[RULES.md](RULES.md)「工作方式」第 18 條）。

---

## 1. 開始、畫面、鏡頭

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 開啟：先下載教練，顯示「正在載入 Luna：幾 MB」；失敗有「重新載入」。瀏覽器封鎖網站儲存也開得起來，只是重開就忘記 | `src/flow/early.js`、`src/devices/display/loading-screen.js`、`src/index.html`（`boot-watch`） | App：教練在 App 裡，不下載；失敗的話說「關掉 App 再重新打開」 | MODULES.md（網路）、RULES.md | `net`、`net-file`、`boot-watch`、`own-storage`；完整 761；自測「3D scene ready」 |
| 3D 被系統收走又還回來：說「3D 畫面正在恢復」，回來後卡片回到原本的樣子（第一次載入時就是下載到哪裡）；在前面等 45 秒沒回來，多一個「重新載入」，還是繼續等，晚回來也自己接著走；在背景不算 | `src/devices/gpu/index.js`（`onContext`）、`src/devices/gpu/drawn.js` | 一樣 | RULES.md、MODULES.md（顯示卡） | `context-lost`、`boot-watch`（卡片）、`drawn-pictures`、`coach-textures-refresh`；完整 372、1339 |
| 全螢幕：畫面一直填滿 | `src/devices/display/fullscreen.js` | 網頁：第一次點畫面時連瀏覽器的列也藏起來（iPhone Safari 不行）。App 沒有這顆按鈕。Mac 開啟就全螢幕（Control+Command+F 切換），Windows 按 F11 | MAC_APP.md、APPS.md、README.md | `fullscreen`、`fullscreen-tools`；完整「first tap goes full screen」；自測（Android）「opens full screen」 |
| 上面一條：兩個分數、麥克風、相機、聲音、外部 AI（開或關）、離開／進入瑜伽館（關卡裡是「回地圖」）、⋯ | `src/index.html`、`src/flow/level-panel.js`、`src/devices/bars/` | 一樣 | MODULES.md（畫面的原則） | `bars`、`level-panel`、`touch-size-1599`（比對文字）；完整 1599 |
| 下面一條：課程名稱、開始帶練／暫停／繼續；上一行是提示或字幕 | `src/coach/lesson/panel.js`、`src/devices/bars/hint.js` | 一樣 | MODULES.md | `hint-display`、`controls-at-bottom`；完整 583 |
| 轉、縮放鏡頭：一指轉、兩指或滾輪縮放、點兩下還原；暫停時也可以 | `src/devices/touch/camera-gestures.js`、`src/devices/stage-camera/round-eyes.js` | 一樣 | RULES.md（鏡頭） | `camera-gestures`、`round-eyes`、`scene-reset`、`stage-gestures`；完整 241、305、579 |
| 自動取景：上課時把她整個人框在畫面裡，起身、張開手時鏡頭提早 3 秒開始，一次慢慢退完（`LEAD`）；鏡頭前 2 公尺內有欄杆或繩子，就站到它前面 | `src/devices/stage-camera/framing.js`、`src/coach/show/way-back.js` | 一樣 | PLAY_LEVELS.md、MODULES.md | `auto-framing`、`steady-insets`、`way-back`、`place-behind`；完整 457 |
| 中文或 English：選單最上面選，選好重新開頁，記得上次的；整個 App 用那個語言，教練說英文，也聽得懂英文口令。第一次來的人跟著裝置的語言：中文和英文哪個排在前面就用哪個，兩個都沒有用 English；以前來過的人維持中文，要換自己選 | `src/devices/language/`、`src/flow/menu.js`（`setupLanguage`） | 一樣；沒有語音辨識服務的 Android，選 English 時不能用說的 | MODULES.md、RULES.md、VOICE.md | `english`、`english-voice` |
| 螢幕不要睡：上課、看表演時不暗下來；選單開著或表演暫停時照手機的設定 | `src/devices/display/awake.js` | 網頁和 Windows 用 Wake Lock；iPhone、Mac、Android 由 App 做 | RULES.md | `awake`、`awake-platforms` |
| 暫停：選單開著、她在回答、看小貓、切到背景時，課、表演、音樂、她的話一起停；從背景回來，課要按「繼續」，表演自己接著演 | `src/flow/pause.js`、`src/flow/pause-parts.js`、`src/devices/display/front.js` | App：聆聽本來開著，回來會再開 | RULES.md、MODULES.md（暫停模組） | `pause`、`lesson-after-pause`、`front`、`default-media` |
| 重新開頁面：記得在小鎮哪裡（每個地方都記）、街景朝哪邊、鏡頭轉到哪 | `src/devices/code/index.js` | 一樣 | RULES.md | `code-files`、`wardrobe` |
| 打字時鍵盤不蓋住輸入框 | `src/devices/display/keyboard-room.js` | 一樣 | MODULES.md | `keyboard-room`、`no-focus-zoom`；完整 336、1544 |

## 2. 小鎮

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 離開瑜伽館到小鎮：不管用按鈕、用說的還是 Tour，她都從瑜伽館門口走出來 | `src/coach/roam/play-mode.js`、`src/flow/play-levels.js` | 一樣 | PLAY_LEVELS.md | `play-timeline`、`door-faces-street`、`level-flow`；完整「離開瑜伽館」1282、1317 |
| 點一棟樓：她走到門口，門打開就進去；檔案沒到會說「還在下載」 | `src/flow/level-gates.js`、`level-door.js`、`level-prefetch.js` | App 讀自己的檔案，不下載 | PLAY_LEVELS.md、ARCHITECTURE.md | `level-gates`、`level-prefetch`、`level-venue`；完整「walk in」1362 |
| 點街道：她走過去停在那裡 | `src/coach/roam/play-mode.js`（`tapStreet`） | 一樣 | README.md、PLAY_LEVELS.md | `play-camera-pivot-town`；完整 1309 |
| 叫她走、轉身、跳、跳舞（說法見第 7 節） | `src/coach/roam/play-motion.js`、`src/coach/talk/coach-tools.js` | 一樣 | VOICE.md（小鎮） | `play-motion`、`coach-tools`；完整 1256 |
| 六支舞：輕快、揮手臂、轉圈、三振、安打、全壘打，每支有自己的舞步和音樂，三位教練跳得不一樣 | `src/coach/roam/dance/`、`src/coach/lesson/dance-pose.js`、`src/devices/sound-out/dance-time.js`、`cheer.js` | 一樣 | [DANCE.md](DANCE.md) | `dance`、`dance-luna`、`dance-man`、`dance-orange`、`cheer-music`、`sound-out`；完整 227 |
| 計程車：點站牌或說「坐計程車」，在北站、山頂站、南站一直繞；點站牌、想去的地方，或說「我要下車」「去山頂站」才下車 | `src/coach/roam/taxi-ride.js`、`taxi-stops.js` | 一樣 | PLAY_LEVELS.md、VOICE.md、README.md | `taxi-ride`、`play-car`；完整 864、1301 |
| 點計程車：看九個車上鏡頭的畫面（八個自駕鏡頭、中間看駕駛）；再點一下關掉 | `src/coach/roam/car-cameras.js` | 一樣 | README.md、MODULES.md | `car-cameras` |
| 點小貓：小鎮五隻（省電模式兩隻）、瑜伽館兩隻；她走過去蹲下，從她的眼睛看牠；再點一下離開 | `src/coach/roam/kitten-look.js`、`play-kittens.js` | 一樣 | README.md、RULES.md、MODULES.md | `kitten`、`kitten-look` |
| 俯瞰街景：從高處看整個小鎮 | `src/devices/stage-camera/map-view.js` | 一樣 | RULES.md | `map-view`、`play-camera-pivot-town`；完整 1302 |
| 寵物跟著走；進關卡坐在瑜伽墊旁邊 | `src/coach/roam/pet-follow.js` | 一樣（哪一隻見第 9 節） | MODULES.md | `pets`；完整 1264、1274 |

## 3. 十四棟樓

都在 `src/levels/`（資料）、`src/buildings/`（外觀）、`src/venues/`（裡面）、`src/shows/`（表演）。五個平台一樣，除了 8、12、13（見第 9 節）。文件是 [PLAY_LEVELS.md](PLAY_LEVELS.md)。共用的測試：`levels`、`buildings`、`shows`、`level-words`、`town-core`；完整測試對 2 到 7、9、10、11、14 每一關都走「走進去、表演、上課、過關、出來」。

| 關 | 做什麼 | 教的課程 | 程式 | 單獨的測試 |
|---|---|---|---|---|
| 1 瑜伽館 | 直接上課，沒有表演 | 基本課程一 | `src/levels/hall-1.js` | `tour`；完整「in the hall」 |
| 2 看房 | 帶你看房子，屋頂會打開 | 基本課程二 | `src/shows/house.js` | `show-head-level`；自測「level 1」走的是這一關（第一個有表演的） |
| 3 沙灘排球 | 和分身打排球 | 訓練重點課程 | `src/shows/beach.js` | `twin-colours` |
| 4 運動場 | 地板動作，有播報 | 山式課程 | `src/shows/athlete.js` | `flags`、`eyes-ahead`（比對文字） |
| 5 健身房 | 壺鈴、跳箱、藥球、引體向上 | 前彎課程 | `src/shows/workout.js` | `arms`；完整 1338 |
| 6 夜市格鬥 | 對 NOVA | 扭轉課程 | `src/shows/fighter.js` | `show-captions` |
| 7 擂台摔角 | 對 ROXY | 深蹲課程 | `src/shows/wrestle.js` | `show-captions` |
| 8 Cosplay 館 | 換教練、換衣服、換褲子、我的造型 | 不上課 | `src/flow/wardrobe.js` | `wardrobe`、`clothes`、`outfit` |
| 9 機器人訓練館 | 教機器人拿雞蛋 | 戰士課程 | `src/shows/robots.js` | `buildings` |
| 10 瞭望鐵塔 | 坐電梯上去看整個城市、拍照 | 平衡與側伸課程 | `src/shows/tower.js` | `overlook`、`photo`；完整 1299、1377 |
| 11 海洋生物館 | 鯨鯊、水母、海龜、企鵝、海獅 | 地板課程 | `src/shows/ocean.js` | `sea-life` |
| 12 建築公司 | 請主機蓋自己的樓 | 不上課 | `src/flow/company.js` | `my-buildings` |
| 13 寵物店 | 選誰跟著走 | 不上課 | `src/flow/pet-shop.js` | `pets`、`my-buildings` |
| 14 哲學課堂 | 蘇格拉底問你問題，你選，走到三種結局之一 | 基本課程一（第二輪） | `src/shows/philosophy.js` | `level-game`、`story-voice`；完整「its questions are answered」 |

## 4. 一關的流程

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 表演：暫停、繼續、跳過；3D 還在準備時寫「準備中…」；要先點一下才有聲音時有「點一下開始表演」「開啟聲音」 | `src/coach/show/player.js`、`src/flow/level-panel.js` | 一樣 | PLAY_LEVELS.md | `level-panel`、`show-needs-tap`、`show-voice`、`show-end-time`；完整 337、575、578 |
| 表演中點地上：表演停住，她走過去再走回來 | `src/flow/show-walk.js` | 一樣 | README.md、PLAY_LEVELS.md | `show-walk`；完整 1298 |
| 會問問題的表演：點選項或用說的，「快一點」跳到下一題，結局會記住 | `src/flow/level-game.js`、`src/show-kit/play.js` | 一樣（內建的只有哲學課堂；成就只有玩家蓋的樓用到，網頁版才有） | YOGA_CITY_BUILDING.md | `level-game`、`story-voice`、`show-voice` |
| 即時遊戲：手指左右拖或方向鍵控制她 | `src/flow/live-game.js`、`src/devices/touch/live-input.js` | 內建的樓都沒有用；只有玩家蓋的樓，所以 App 沒有 | MODULES.md | `live-game`；CI `test:building-api`（範例樓自己的遊戲） |
| 表演完在原地鋪瑜伽墊上課；看不到她就換到場地的墊子 | `src/flow/play-levels.js`、`src/flow/place-behind.js` | 一樣 | PLAY_LEVELS.md | `lesson-spot`、`place-behind`、`practice-mat` |
| 過關：在鏡頭和像教練的平均（相機沒開只寫「過關！」）、「下一關」「再一次」；進度記在裝置上，全部的關都可以直接去 | `src/flow/level-panel.js`、`src/flow/level-progress.js` | 一樣 | PLAY_LEVELS.md | `play-levels-state`、`levels`；完整「the lesson ends in the result」 |
| 回地圖：右上按鈕（或說「離開」），從那棟樓的門口出來；門還在開、表演剛結束時也可以 | `src/flow/way-out.js`、`src/flow/play-levels.js` | 一樣 | PLAY_LEVELS.md | `way-out`、`level-flow`、`leaving-a-show`、`way-out-to-map`；完整「回地圖」 |

## 5. 教練和課程

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 四位教練：Luna、阿橘、阿中、大肥魚 | `src/coach/model/coaches.js`、`src/coach/model/coach-glb.js` | 一樣 | README.md、coaches/README.md、COACH_GLB_OK.md、REAL_BODY.md | `wardrobe`、`coach-glb`、`coach-ok`（只量 Luna）、`real-body-coaches`（跟真人比）；完整「the coach's GLB is OK」 |
| Luna、阿橘、阿中和大肥魚的嘴巴照說的字開合，不說話時閉上；Luna 與大肥魚皆支援唱歌對嘴母音與微笑；Luna 說到逗號、句號也閉上，張得越高就越窄，講話、唱歌都一樣 | `src/coach/watch/mouth.js`、`src/coach/watch/sing-mouth.js` | 一樣 | GLB_CHANGE.md、RULES.md | `mouth`、`lip-loop`、`sing-mouth`、`character-asset`；完整 1347 |
| 她的姿勢照每位教練自己的身材擺：停留時手、腳、膝蓋貼著墊子，手臂不穿過頭和身體，抬手時上臂往外轉，髖和膝彎的地方皮膚不塌 | `src/coach/lesson/rig.js`、`src/coach/body/mass.js` | 一樣 | POSE_REVIEW.md、MODULES.md | `floor-contacts`、`floor-skin`、`body-through`、`arm-turns`、`arm-flip`、`tree-pose`、`skin-check`、`hip-crease`、`hip-corner`；CI `test:pose-sheet` |
| 站著時呼吸、重心微動，在墊子上停留時也呼吸 | `src/coach/lesson/life.js`、`src/coach/lesson/rig.js` | 一樣 | MODULES.md | `natural-motion`（多半比對文字） |
| 十套課程、31 個動作 | `src/courses/index.js` | 一樣 | README.md、src/courses/README.md | `courses`、`course-pack`、`rig-lessons`、`rig-legs`、`pose-references` |
| 選課程和動作：下面的「課程」按鈕，點了就開始 | `src/coach/lesson/panel.js` | 一樣 | README.md | `courses`；完整 1401 |
| 暫停、繼續、再練一次；拖進度 | `src/coach/lesson/course.js` | 一樣 | README.md | `course`；完整「開始帶練」 |
| 播放速度：1×、慢 2×、慢 4×、1.5× | `src/coach/lesson/course.js` | 一樣 | README.md | `course`、`voice-intents` |
| 鏡子跟練：她做你的鏡像，課程說的左右是你的左右 | `src/coach/lesson/course.js`（`mirrorMotion`） | 一樣 | README.md | `course`、`screen-left-right`、`pack-in-use` |
| 前彎、深蹲時她轉側面；地板課她轉 90° | `src/coach/lesson/course.js`（`coachTurn`） | 一樣 | src/courses/README.md | `course`；完整 1464 |
| 教練說口令，畫面同時顯示口令和呼吸 | `src/coach/lesson/guidance.js`、`src/devices/bars/hint.js` | 一樣 | src/courses/README.md | `guidance`、`voice-guidance-panel`、`hint-display`；完整「every lesson has 呼吸」 |
| 「現在用力」：她這個姿勢用到的肌肉 | `src/coach/body/effort.js` | 一樣 | README.md、MODULES.md | `effort-text`、`body-simulator` |
| 開始前顯示「不是醫療建議」 | `src/devices/bars/hint.js` | 一樣 | STORE_IOS.md（商店文字） | `store-p2`；完整 1575 |

## 6. 相機、姿勢、分數、提示

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 相機按鈕：記得你要不要開；第一次打開就問；被拒絕就關著、畫斜線，按它才再問；找不到相機時有驚嘆號 | `src/flow/default-media.js`、`src/devices/platform/media-wish.js` | 被拒絕後再按：iPhone、Android 打開系統設定頁；Windows 由 App 再問一次；Mac、網頁說到哪裡打開 | RULES.md、ARCHITECTURE.md | `default-media`、`media-wish`、`permission-help`、`mac-camera-on-use`；完整「the person turns the camera on」 |
| 相機看你的姿勢，畫面不離開裝置 | `src/devices/body-camera/session.js`、`src/coach/watch/pose-worker.js` | 一樣 | POSE_EVALUATION.md | `camera-session`、`pose-worker`、`one-person-twice`；自測「camera pose engine」 |
| 上課時顯示你的相機畫面和骨架，像鏡子：直的畫面在教練下面，橫的在右邊 | `src/coach/watch/debug-view.js`、`pose-debug.js` | 一樣 | README.md | `camera-debug-default`、`frame-still`、`pose-debug`；完整 1427、1434；CI `test:mirror` |
| 相機畫面上兩副骨架：橘色是你，綠色是「你的身材做她的姿勢」；差最多的關節用紅圈圈起來 | `src/coach/watch/pose-compare.js` | 一樣 | README.md、POSE_EVALUATION.md | `pose-compare`；完整 1445、「ideal skeleton」 |
| 每個動作的資料，輪流寫在提示下面那一行：誰要小心（最先）、呼吸（每個動作都有）、現在用力、其他注意事項、建議保持幾秒、主要訓練（內建的動作都有；很短的動作可能輪不到） | `src/courses/`、`src/devices/bars/hint.js` | 一樣 | README.md、POSE_EVALUATION.md | `pose-compare`；完整「every lesson has 呼吸」 |
| 兩個分數（0 到 9）：在鏡頭、像教練 | `src/coach/watch/pose-score.js`、`pose-compare.js` | 一樣 | POSE_EVALUATION.md | `pose-score`、`bars`；完整 1445；`scripts/score-check.mjs` |
| 取景提示：往後退、往左走一步、開燈 | `src/coach/watch/framing-hint.js` | 一樣 | POSE_EVALUATION.md | `framing-hint`、`seen-one-rule` |
| 姿勢提示和安全提醒；做完一個動作（最後一個也是）顯示吻合和保持幾秒（只算停住、而且做對的時間）；旁邊有人一閃而過不影響 | `src/coach/watch/pose-evaluation.js`、`pose-body.js` | 一樣 | POSE_EVALUATION.md、HINT_STATE.md | `pose-evaluation`、`pose-panel-evaluation`、`pose-body`、`pose-review`；完整「the words under the camera」 |
| 膝蓋內扣、前膝內倒、樹式踩到膝蓋：畫在 Luna 身上，✕ 是不對的關節，粗箭頭是該往哪裡移；她會轉到看得見箭頭的方向（多半是正面） | `src/coach/body/warning-marks.js`、`src/coach/watch/pose-compare.js`（`createWarningHold`） | 一樣 | README.md、POSE_EVALUATION.md、RULES.md | `warning-marks`、`pose-panel-evaluation` |
| 用說的糾正：短句，說往哪邊動；說了就說完，講不完就不開口；預設 7 秒最多一次，可以改；可能受傷的馬上說 | `src/coach/talk/hint-speech.js`、`src/coach/watch/spoken-cue.js` | 一樣 | HINT_STATE.md | `spoken-cue`、`hint-speech`、`hint-manager`、`lesson-voice`、`lesson-short-holds`；完整 1445 |
| 強制打開相機／骨架畫面（開發者） | `src/coach/watch/debug-view.js` | App 預設看不到 | MODULES.md | `camera-debug-default`、`developer` |

## 7. 用說的操作

### 規則

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 聽：麥克風一直開；看得到你的嘴時，在動才算；看不到時，上課只靠麥克風，其他地方要按按鈕；你一開口，課、表演、音樂都停，她回答完再繼續 | `src/devices/mic/rules.js`、`listener.js` | iPhone（網頁和 App）：表演放音樂時，嘴動了才開麥克風 | VOICE.md | `mic-rules`、`mouth-activity`、`show-hears-mouth`、`voice-session` |
| 語音變文字；系統關掉語音辨識或聽寫（說到哪裡打開）、沒有網路、沒有麥克風時說原因 | `src/devices/mic/index.js`、App 的 `SpeechBridge`、`LocalSpeech.java` | 網頁：瀏覽器的（不支援就只能打字）。iPhone、Mac：Apple。Windows：系統的。Android：Google 的；沒有就用 App 內建的 | ARCHITECTURE.md、VOICE.md | `app-shims`、`apple-speech`；自測「speech recognition comes from …」 |
| 不把教練自己的聲音當成你說的 | `src/devices/mic/echo.js` | iPhone、Android App 有回音消除；網頁、Mac、Windows 只比對文字 | VOICE.md | `mic-echo`、`echo-guard`、`call-mode`；自測（Android）「echo cancel」 |
| 固定的說法先做，其他交給 AI | `src/coach/talk/voice-panel.js` | App：AI 選了就做。網頁：先問「你是要…嗎？」，說「對」才做。網址加 `?voice=ai` 就和 App 一樣 | VOICE.md | `voice-guidance-panel`、`voice-controls`；完整 376；`npm run qa:voice-ai` |
| 打字問（問教練）和四顆按鈕（慢一點、再一次、暫停、繼續） | `src/coach/talk/voice-panel.js` | 一樣 | README.md、VOICE.md | `fullscreen-tools`、`voice-guidance-panel` |

### 聽得懂的話

前面可以加「教練」「請」「幫我」，繁體、簡體都可以。說「你會什麼」她會念一部分。

| 在哪裡 | 說什麼 | 做什麼 | 程式 | 測試 |
|---|---|---|---|---|
| 上課 | 開始、繼續、準備好了、休息好了；停、暫停、等一下、等等等、我還沒準備好、我累了、我去上廁所、休息完再開始；膝蓋痛、頭暈、抽筋、不舒服、我跌倒了、幫幫我、地震了（用問的「頭暈可以繼續嗎」也算）；沒事了、不痛了、好多了 | 繼續；暫停，等你說繼續；停課，叫人不要硬練 | `src/coach/talk/voice-intents.js` | `voice-intents` |
| 上課 | 慢一點、太快、跟不上；正常速度、一倍速 | 慢一級；回到 1 倍 | `voice-intents.js` | `voice-intents` |
| 上課 | 快一點（從現在快一級，和「慢一點」相反）、一點五倍；慢兩倍、半速；慢四倍、最慢 | 換速度 | `src/coach/talk/voice-controls.js` | `voice-controls` |
| 都可以 | 大聲一點、小聲一點、聽不到；音樂太吵了 | 說按音量鍵；說按上面的「聲音」 | `src/coach/talk/voice-controls.js` | `voice-controls` |
| 上課 | 再一次、重播、沒看清楚；從頭開始、重新開始 | 這個動作再做；整堂重來 | 兩個檔 | `voice-intents`、`voice-controls` |
| 上課 | 下一個、下一個動作、跳過、不想做；上一個動作；第二個動作 | 換動作。問「下一個動作是什麼」只說名稱 | `voice-controls.js`、`voice-intents.js` | `voice-controls`、`voice-intents` |
| 上課 | 基本課程二、課程三、換到深蹲課程；換一堂課；這一堂的動作名稱 | 換課程（重新載入；速度和切過的開關跟著過去，`src/flow/visit-switches.js`），「換一堂課」是下一堂；跳到那個動作。別堂課的動作名稱聽不懂 | `voice-controls.js` | `courses`、`voice-controls` |
| 上課 | 現在做什麼、接下來做什麼、還有多久、還剩幾個動作、怎麼做、要領、「仙人掌手臂要注意什麼」、我懷孕了、高血壓可以做嗎、誰不能做、怎麼呼吸、我做得對嗎、我這樣做對不對、我哪裡做錯了（不在上課時說「上課的時候我才看你的姿勢」）、你有看到我嗎、你好 | 用說的回答；不在上課時說現在沒有在上課 | `voice-intents.js` | `voice-intents` |
| 都可以 | 看正面、看側面、看背面、重設視角 | 換鏡頭 | `voice-controls.js` | `voice-controls` |
| 都可以 | 打開／關閉：相機、全螢幕、省電模式、教練骨架、受力點和肌肉、帶練語音、教練語音回覆、自動取景、除錯畫面 | 切換那一項 | `voice-controls.js` | `voice-controls` |
| 都可以 | 停止語音、安靜、靜音、太吵；可以說話了、取消靜音；停止聆聽、不要聽了 | 她不說話（音樂用「聲音」按鈕關）；她再開口，表演中也馬上有效（「教練語音回覆」關著也一起打開；「聲音」關著就寫出來請人按）；只關麥克風，相機照舊 | `voice-controls.js` | `voice-controls`、`default-media` |
| 都可以 | 截圖、拍螢幕照；回報問題，接著說一句；檢查更新；重試聲音；重試 AI 教練 | 按那顆按鈕 | `voice-controls.js` | `voice-controls`；完整 297、219 |
| 都可以 | 離開瑜伽館、打開娛樂模式；回瑜伽館、回到練習 | 到小鎮；回來 | `src/coach/talk/voice-panel.js` | `voice-guidance-panel`；完整 |
| 都可以 | 第二關、下一關、進去、去健身房、去看企鵝、回地圖、離開、再一次（過關後） | 走到那一關；回地圖 | `src/coach/talk/coach-tools.js` | `level-words`、`coach-tools` |
| 小鎮 | 往前走一公尺、向東走三步、後退、過來；向左轉九十度、轉一圈、面向東邊、轉過來；跳三下 | 走、轉、跳（最多三步，用「然後」接） | `coach-tools.js` | `coach-tools`、`play-motion` |
| 小鎮 | 跳舞、轉圈的舞、揮手臂的舞；全壘打、安打、三振 | 跳舞 | `coach-tools.js` | `coach-tools`；完整 227 |
| 小鎮 | 近一點、拉遠、從側面看、俯瞰街景；坐計程車、去山頂站、坐到南站、我要下車；回到墊子；停下來 | 鏡頭；計程車；走回墊子；停 | `coach-tools.js` | `coach-tools`、`taxi-ride` |
| 表演 | 暫停、繼續、跳過、上課、快一點、拍照、存照片（鐵塔上）；第一個、選項裡的字 | 和按鈕一樣 | `src/flow/show-said.js`、`coach-tools.js` | `show-voice` |
| Cosplay 館、建築公司、寵物店 | 選項的字或「第幾個」；建築公司和看別人的造型在聽時，說的話當作描述或字串 | 選那一項；記下來 | `src/flow/show-said.js`、`rooms.js` | `my-buildings`、`show-voice` |

AI 可以選的指令是 `voice-controls.js` 的 `AI_COMMANDS`（32 個，含十套課程），在小鎮是 `coach-tools.js` 的 `COACH_TOOLS`（14 個）：走 `walk`、轉身 `turn`、面向 `face`、跳 `jump`、跳舞 `dance`、鏡頭 `camera`、回到墊子 `back_to_mat`、停下來 `stop`、回去練習 `back_to_practice`、坐計程車 `take_taxi`、下車 `leave_taxi`、去哪一關 `go_level`、下一關 `next_level`、回地圖 `back_to_map`；AI 做不了清單以外的事。同一組小鎮工具也在 `window.__yoga2Tools`，給頁面上的其他 AI 用。

## 8. AI 教練和聲音

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 和 AI 教練說話 | `src/coach/talk/local-ai.js`、`src/devices/ai/runner.js` | 網頁：Qwen3.5 0.8B，要 WebGPU。iPhone 網頁沒有，畫面說要用 App。App：先用系統內建的（iPhone、Mac 的 Apple Intelligence，Android 的 Gemini Nano），沒有就用 Gemma 4；Windows 只有 Gemma 4 | APPS.md、ARCHITECTURE.md | `local-ai`、`llm-choice`、`native-llm`、`litert-web`；自測「local AI loads」「AI runs …」 |
| 「允許下載 AI 模型」：按了才下載，按鈕寫大小 | `src/devices/ai/native.js`、`runner.js` | 網頁約 0.5 GB；App 約 2.6 到 3.5 GB。下載中相機照常用；離開瑜伽館，下載自己繼續 | RULES.md、README.md、APPS.md | `native-llm`、`model-size-words`；完整 328 |
| 從本機檔案載入模型 | `src/coach/talk/voice-panel.js`、`src/devices/ai/native.js` | 網頁、Android 有按鈕選檔案；其他 App 把檔案放進 `models` 資料夾 | APPS.md、README.md | `native-llm`、`app-bridges`（App）、`local-ai`、`litert-web`（網頁） |
| AI 只在練瑜伽時開：到小鎮、看表演時放掉模型，回來再載入 | `src/flow/ai-for-yoga.js`、`src/devices/ai/runner.js` | 一樣 | RULES.md | `ai-for-yoga`、`local-ai`、`app-bridges`；完整 1189；自測（Mac）1189 |
| AI 準備好會打招呼；「和 Luna 打招呼」按鈕 | `src/coach/talk/voice-panel.js`、`src/flow/default-media.js` | 一樣（沒有 AI 就不會打招呼） | README.md | `default-media`、`voice-guidance-panel` |
| 持續姿勢偏差時，AI 補充說明（預設 20 秒一次） | `src/coach/talk/hint-speech.js` | 沒有 AI、或這台裝置回答超過 1 秒就沒有 | HINT_STATE.md | `hint-speech` |
| 回報這句：按兩次，把教練最後那句回答公開回報 | `src/flow/report-panel.js` | 一樣 | STORE_ANDROID.md、`privacy.html` | `report-panel`、`report-answer-size` |
| 教練說話 | `src/devices/sound-out/speaker.js`、`src/coach/talk/lines.js` | 網頁、Mac、Windows：瀏覽器或 WebView 的聲音。iPhone、Android：App 播放。沒有中文語音會說去哪裡下載 | ARCHITECTURE.md | `voice-session`、`lines`、`android-voice`、`tts-shim`；自測「speech output …」 |
| 聲音按鈕：關掉就全部沒聲音，會記住；AI 只關教練或只關音樂時有「–」的記號，按一下兩個都回來 | `src/devices/sound-out/wish.js` | 一樣 | MODULES.md | `sound-wish`、`sound-out`；完整 219 |
| 麥克風按鈕：上課時在右上，和相機各自開關；其他地方在中間下方，點一下開，再點一下關 | `src/flow/default-media.js` | 一樣 | README.md | `default-media`；完整 1428 |
| 表演的配樂；她說話時音樂讓開 | `src/devices/sound-out/music.js`、`floor.js` | iPhone 要先點過畫面才有聲音 | MODULES.md、SHOW_CHECKLIST.md | `sound-unlock`、`story-sound`；完整「its sound plays」；`scripts/check-shows.mjs` |
| 來電或別的 App 通話時不聽，音量放回去；告訴網頁；不要音訊焦點 | `PhoneCall.java`、`CallAudio.java`、`SoundBridge.java` | 只有 Android App | VOICE.md | `phone-call`、`call-release` |
| 通話後音樂自己接著播，不用點畫面；播放器回不來就換新的，從原來的地方接 | `src/devices/sound-out/floor.js`、`music.js`、`cheer.js` | 一樣；真的電話還沒試過 | VOICE.md | `sound-with-calls` |
| 切到別的 App 再回來，音樂和教練的聲音自己回來；播放器說正在播、其實沒聲音，也會發現並換新的 | `src/devices/sound-out/music.js`（`look`、`doubt`）、`ios/Yoga2/SpeechBridge.swift`（`comeBack`） | 音樂四個 App 和網頁都有；教練的聲音那一半只有 iPhone。真的 iPhone 還沒確認 | MODULES.md、VOICE.md | `sound-comes-back` |
| 連上的 AI 能做的事（MCP）：人在選單和畫面上做得到的都可以，還有鏡頭角度、擺教練的姿勢、改課程、換教練 GLB、重新啟動聲音；開相機、送出回報、拿掉自己的東西只能準備好，由人按 | `src/flow/remote.js`、`remote-commands.js` | 四個 App 和網頁版（連法不一樣，見第 10 節） | REMOTE.md | `remote`、`remote-ask-person` |

## 9. 造型、樓、寵物、照片、匯入

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 換教練 | `src/flow/wardrobe.js` | 一樣 | README.md、PLAY_LEVELS.md | `wardrobe` |
| 換衣服（5 件）、換褲子（5 條） | `src/coach/model/clothes.js`、`src/outfits/` | 一樣 | src/outfits/README.md | `clothes` |
| 連點 Luna 7 下換運動裝 | `src/coach/model/outfit.js` | 一樣，只在 Cosplay 館 | README.md、PLAY_LEVELS.md | `outfit` |
| 我的造型：存參考圖、上傳新造型，主機做成 3D 自動換上；再穿、移除 | `src/flow/my-outfit.js`、`report-server/outfits.py` | 只有網頁版 | README.md、src/outfits/README.md | `my-outfit`、`wardrobe`、`host-custom-flows`；`report-server/test_server.py`；自測「no player-made …」（確認 App 沒有） |
| 造型編輯：在現在的教練身上圈範圍、貼照片、填顏色、抹勻；穿上、匯出 GLB、換回原來的 | `src/flow/look-editor.js`、`tools/glb-editor/` | 網頁版和四個 App；「執行腳本」只有網頁版 | MODULES.md、RULES.md | `look-editor`；`npm run test:look-editor`（加 `-- --app=ios` 測 App 的那一份） |
| 看別人的造型：輸入字串 | `src/flow/my-outfit.js` | 只有網頁版 | README.md | `my-outfit` |
| 建築公司：說想要的房子、加照片、送出；重做（蓋好前原來那棟還在）、移走；蓋好了但存不下就說，按那一棟再拿一次 | `src/flow/company.js`、`my-buildings.js` | 只有網頁版。App 進得去，只說「新的房子會跟著 App 更新一起出現在小鎮裡」 | README.md、report-server/README.md | `my-buildings`、`host-custom-flows`；`report-server/test_server.py` |
| 我的街區：最多 16 棟；複製字串和 ID、看別人的房子、公開的房子、公開的字串 | `src/flow/company.js`、`src/flow/town-registry.js` | 只有網頁版 | README.md、MODULES.md | `my-buildings` |
| 綁定新手機：6 位數綁定碼 | `src/flow/my-buildings.js`、`src/devices/net/player.js` | 只有網頁版 | README.md、report-server/README.md | `my-buildings` |
| 寵物店：上傳寵物照片（最多 4 隻）；小鎮的三隻貓、一隻柴犬；不帶 | `src/flow/my-pets.js`、`pet-shop.js` | 上傳照片只有網頁版；App 只有小鎮的 | README.md、MODULES.md | `pets`、`my-buildings` |
| 從鐵塔拍整個城市的照片，存照片 | `src/flow/photo.js` | 手機網頁、iPhone：分享選單；Android：「下載」；電腦：下載 | RULES.md | `photo`、`save-file`；完整 1333、1377 |
| 換教練 GLB：選自己的模型，先檢查再換上（表演中選的，表演結束才換）；還原 Luna | `src/coach/model/coach-glb.js`、`glb-file.js` | 一樣，只存在裝置上 | GLB_IMPORT.md | `coach-glb`、`glb-upload`、`store-local-import` |
| 課程包：上傳、貼上、下載範本、複製範本、下載、移除、還原；瀏覽器不讓網頁存東西就說，不加入 | `src/flow/pack-panel.js`、`src/courses/pack.js` | 一樣，只存在裝置上（Mac 用 macOS 的選檔案畫面） | src/courses/README.md、course-packs/README.md | `course-pack`、`pack-in-use`、`pack-panel`、`store-local-import` |

## 10. ⋯ 選單，每一項

打開時教練暫停（`src/flow/menu.js`；`menu-one-at-a-time`、`menu-show-camera`；完整 343、578、618）。組在 `src/devices/display/fullscreen-tools.js`；測試 `fullscreen-tools`、CI `test:settings-layout`。

| 組 | 項目 | 說明 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|---|
| 最上面 | 中文／English | 見第 1 節 | 一樣 | MODULES.md | `english` |
| 最上面 | Tour | 從第 1 關開始，有課的關各走一次；再按停 | 一樣 | PLAY_LEVELS.md、TERMS.md | `tour`、`sent-elsewhere`；自測（iPhone `--rounds`） |
| 最上面 | Full Class | 在瑜伽館一堂接一堂上完十套課程；再按停；也能用說的開始和停止 | 一樣 | TERMS.md | `tour`；完整 1389、1473 |
| 最上面 | MV | 夜總會的歌一首接一首，只有歌、舞、運鏡和歌詞；再按停；也能用說的開始、停止、換歌 | 一樣（歌是內建的） | PLAY_LEVELS.md「MV 模式」、TERMS.md | `mv-mode`；完整「MV 模式」 |
| 最上面 | 關於與授權 | 素材的作者和授權、隱私權政策、使用說明與支援 | 一樣（連結用瀏覽器打開） | README.md、STORE_IOS.md | `credits` |
| 最上面 | 版號 | 點了檢查並載入最新版 | App 只顯示版號，更新在商店 | DEBUGGING.md、README.md | `update`、`update-entry`（比對文字）；完整「the page is the release version」 |
| 最上面 | 全螢幕／退出全螢幕 | 藏瀏覽器的列 | App、iPhone Safari 沒有 | README.md | `fullscreen` |
| 語音與 AI | 帶練語音 | 口令要不要說 | 一樣 | README.md | `voice-guidance-panel` |
| 語音與 AI | 姿勢語音間隔、AI 補充間隔 | 多久說一次 | 一樣 | HINT_STATE.md | `hint-speech` |
| 語音與 AI | AI 狀態、允許下載、重試、從本機檔案載入 | 見第 8 節 | 上下文和失敗診斷要開「開發者選項」 | APPS.md | `ai-context-settings`、`local-ai` |
| 語音與 AI | AI 模式：手機上的 AI、Wi-Fi AI、雲端 AI，三選一 | 預設是手機上的 AI（電腦上寫「電腦上的 AI」）。選另外兩種就是打開，先問同不同意，不同意就留在原來的；換一種，前一種真的關掉。網頁版沒有 Wi-Fi AI，那一格是「這個瀏覽器裡的 AI（WebMCP）」；這個版本沒有的不列 | 一樣 | REMOTE.md | `ai-mode` |
| 語音與 AI | Wi-Fi AI | 選了並同意後，有 key 的 AI 用 REST 或 MCP 操作 App；預設關著。電腦上，同一台電腦的 AI 也連得到（127.0.0.1） | 四個 App | REMOTE.md | `remote`、`remote-native`、`android-remote`、`desktop-remote` |
| 語音與 AI | 雲端 AI（Claude、ChatGPT） | 手機主動連到雲端中轉站（打開就能用）或個人中轉站（在自己的電腦上，要貼網址和配對碼），Claude 和 ChatGPT 登入後可以操作 App；預設關著 | iPhone 和 Android 的 App，商店版也有；網頁版只有雲端中轉站；Mac、Windows 沒有 | REMOTE.md | `remote`、`remote-native`、`android-cloud` |
| 問教練 | 你說／教練、四顆按鈕、輸入框、教練語音回覆、停止語音、回報這句 | 見第 7、8 節 | 一樣 | README.md、VOICE.md | `fullscreen-tools`、`voice-guidance-panel` |
| 教練與畫面 | 正面、側面、背面、重設視角 | 換鏡頭 | 一樣 | README.md | `touch-size-1599`（比對文字） |
| 教練與畫面 | 教練骨架 | 顯示她的骨架線 | 一樣 | README.md | `skeleton`、`coach-skeleton-neck`；完整 285 |
| 教練與畫面 | 受力點和肌肉 | 上課時在她身上畫出哪裡撐著體重、哪些肌肉在用力；預設開，會記住 | 一樣 | README.md、RULES.md | `body-marks`；完整 1498 |
| 教練與畫面 | 自動取景 | 關掉就用固定的鏡頭 | 一樣 | README.md | `auto-framing` |
| 教練與畫面 | 換教練 GLB | 見第 9 節 | 一樣 | GLB_IMPORT.md | `coach-glb` |
| 課程 | 剩餘時間、進度、速度、課程包 | 見第 5、9 節 | 一樣 | README.md | `course`、`course-pack` |
| 相機 | 啟用相機與語音 | 兩個一起開 | 一樣 | README.md | `default-media` |
| 相機 | 相機輸入 FPS、辨識 FPS 上限 | 看得多快 | 一樣 | LATENCY.md | `camera-settings` |
| 相機 | 3D 相機遠近（0.25 到 4 倍） | 看教練的遠近 | 一樣 | README.md | `camera-settings` |
| 效能 | 省電模式 | 畫面和場景簡單一點 | 一樣 | PERFORMANCE.md、PLAY_LEVELS.md | `shadow-quality`、`workload-budget` |
| 效能 | 3D FPS、CPU／GPU 降載、自動降規、AI 等待上限、效能監測 | 開發者用 | App 預設看不到 | PERFORMANCE.md、TASK_PERFORMANCE.md | `performance-policy`、`task-performance`、`task-performance-panel` |
| 螢幕照與回報 | 回報問題 | 寫一行，把日誌和螢幕照公開到 GitHub；沒送出時同一行字重送同一份，換一行字就是新的一份 | 一樣 | README.md、`privacy.html` | `report-panel`、`report`；完整 250、297、348 |
| 螢幕照與回報 | 下載除錯包、展示用螢幕照 | 只存在裝置上 | iPhone：分享選單；Android：「下載」；Mac：「下載」資料夾；其他：瀏覽器下載 | README.md | `report-panel`、`save-file` |
| 螢幕照與回報 | 開發者選項 | 顯示上面那些開發者的項目，會記住 | 網頁預設開，App 預設關 | ARCHITECTURE.md | `developer` |

## 11. 離線、更新、無障礙

| 功能 | 程式 | 平台差異 | 文件 | 測試 |
|---|---|---|---|---|
| 離線使用 | `scripts/build.mjs`、App 的 `LocalServer` 等 | App：都可以，除了下載 AI 模型、回報、部分手機的語音辨識。網頁：不行，只會保留下載過的大檔 | APPS.md | `app-package`、`no-custom-in-apps`；自測「every file from inside the app」「page loads …（offline）」 |
| 下載斷了接著下，重開也接著下 | `src/devices/net/` | 主要是網頁；App 只有 AI 模型 | MODULES.md | `net`、`net-file`；完整 761 |
| 程式檔沒載到：自己重新開一次 | `src/devices/code/index.js` | 一樣；iPhone 還會請 App 檢查自己的伺服器 | MODULES.md | `code-files`；完整 627、1417 |
| 減少動態效果：鏡頭直接切、計程車快三倍、畫面不滑動、等待的圓環改成忽明忽暗、不轉 | `src/devices/display/motion.js` | 一樣（讀系統設定） | README.md、MODULES.md | `reduced-motion`、`easier-to-see`；完整 1600 |
| 字大小跟著系統，可以放大網頁 | `src/style.css`、`ios/Yoga2/PracticeView.swift`（`TextSize`） | iPhone App 跟系統的字級，其他跟瀏覽器或 WebView | README.md、MODULES.md | `text-size-1598`（比對文字）；完整 1598 |
| 按鈕至少 44 px | `src/style.css` | 一樣 | MODULES.md | `touch-size-1599`（比對文字）；完整 1599 |
| 螢幕閱讀器：被 3D 蓋住的不念 | `src/devices/display/fullscreen-tools.js`（`inert`） | 一樣 | MODULES.md | `fullscreen-tools` |
| Esc 關選單、關課程清單 | `src/flow/menu.js`、`src/coach/lesson/panel.js` | 一樣 | README.md、MODULES.md | `menu-one-at-a-time`（選單）、`lesson-panel`（課程清單） |

## 12. App 才有的

| 功能 | 程式 | 平台 | 文件 | 測試 |
|---|---|---|---|---|
| 權限一次問一個，拒絕過只有自己按圖才再問 | `PermissionQueue.java`、`PagePermission.java` | Android | APPS.md | `permission-queue`、`android-decisions` |
| 開系統設定頁 | `SettingsBridge.java`、`PracticeView.swift` | iPhone、Android | ARCHITECTURE.md | `permission-help`；按下去真的打開：缺 |
| 知道手機多熱，告訴頁面（四級） | `mac/Yoga2/HeatBridge.swift`；`HeatBridge.java`、`HeatLevel.java`、`heat-shim.js` | iPhone、Mac；Android | APPS.md、MODULES.md | `heat`、`android-heat`；手機上用假的級別試過 |
| 選檔案 | `FileChoice.java`、`MainActivity.java`；Mac 的 `main.swift` | Android、Mac（其他的網頁元件自己有） | APPS.md、MAC_APP.md | `file-chooser`、`app-bridges` |
| 頁面的程序被系統收走：自己再打開頁面 | `MainActivity.java`、`PracticeView.swift`、`MainForm.cs` | App（Mac 的 WebKit 自己會） | APPS.md | `app-bridges`（只讀程式）；要在裝置上試：BUILD-TEST.md |
| 接上鍵盤、摺疊機打開：課不中斷 | `AndroidManifest.xml` | Android | BUILD-TEST.md | `app-bridges`（只讀程式） |
| 返回鍵：有上一頁就回上一頁，沒有就離開 | `MainActivity.java`（`followBack`；Android 15 以前是 `onBackPressed`） | Android | STORE_ANDROID.md（二、執行品質） | `tests/app-bridges.test.js`（只看程式），真手機看過 |
| 選單列：關於、結束、重新載入、全螢幕、剪下貼上 | `mac/Yoga2/main.swift` | Mac | MAC_APP.md | 缺 |
| 外部連結在瀏覽器打開 | 四個 App 的殼 | App | APPS.md | 缺 |
| 自我測試：頁面、語音、3D、AI、第一個有表演的關卡、沒有玩家做的東西 | `SelfTest.swift`、`SelfTest.cs`、`scripts/android-self-test.mjs` | App | APPS.md、BUILD-TEST.md | `ios-self-test`、`app-words-1577` |

## 13. 主機做的事

主機是開發者的一台 Mac（`report-server/`）。文件是 [report-server/README.md](../report-server/README.md)，測試是 `npm run test:report-server`（`report-server/test_server.py`）。App 只用回報問題和回報這句。

| 功能 | 程式 | 網址 | 文件 |
|---|---|---|---|
| 收回報問題和回報這句，開 GitHub issue；同一份不開兩次，有次數上限 | `server.py`、`limits.py` | `POST /api/report` | 有 |
| 我的造型：做 GLB、小圖、認領、移除 | `outfits.py`、`outfit_owners.py`、`outfit_thumbs.py` | `/api/outfit`… | 有 |
| 夜總會的客製舞曲：寫詞、作曲、量節拍 | `nightclub.py`、`scripts/nightclub-job.mjs` | `/api/nightclub`… | 有 |
| 建築公司：收請求、開只有 ID 的 issue、給做好的檔案、重做 | `buildings.py` | `/api/building`…、`/api/buildings/public` | 有 |
| 寵物：看照片是貓還是狗、毛色，讀完就刪照片 | `pets.py` | `/api/pet`… | 有 |
| 字串、名字、綁定碼 | `buildings.py` | `/api/player`…、`/api/players/public` | 有 |
| 兩條公開網址，換了自己寫到 `report-url.json` | `tunnel.py`、`src/devices/net/host.js` | `/api/status` | 有 |
| 關著的部分（主機啟動時沒有 Drive，或執行中 Drive 不見了）回 503，App 等一下再問；404 才是沒有這一個 | `server.py` | 全部 | 有 |
| 收 iPhone 自我測試的結果 | `selftests.py` | `POST /api/self-test`… | 有 |

## 14. 網址參數（網頁）

| 參數 | 做什麼 | 程式 | 文件 | 測試 |
|---|---|---|---|---|
| `?course=<id>`、`&lesson=<第幾個>` | 打開那一堂課、那個動作；只開始一次，重新開頁面不再自己開始 | `src/coach/lesson/course.js`、`src/app.js` | src/courses/README.md、RULES.md | `course2`、`course` |
| `?voice=ai` | 和 App 一樣，AI 選了就做 | `src/coach/talk/voice-panel.js` | VOICE.md | `voice-guidance-panel` |
| `?report=http://localhost:…`、`?report=off` | 回報送到這台電腦測試；關掉 | `src/flow/report-core.js` | report-server/README.md | `report` |
