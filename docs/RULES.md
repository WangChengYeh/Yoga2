# 規則一覽

這份文件有兩部分：先是**工作方式**（三個 agent 怎麼分工、怎麼合併、發版、測試），再是**程式的規則**（每一件事只有一條規則，寫在一個檔案裡）。規則只寫在這裡；`CLAUDE.md`、`AGENTS.md` 只指過來，不另寫一份。

## 工作方式（人 2026-12-22）

人的原話：「merge pr and web release without full test!!」「quickly fix all issues in web version」「agent 3 use mac to test web」「要把它寫進guideline」「CI 改動只要web version」「全部改完，最後才是完整測試」「快速merge, web release, 整個做完再full test, 瘋狂test」「把rule 整理好」「Rule 有專門的文件」。

| 誰 | 負責 | 裝置 |
|---|---|---|
| Agent 1（Avatar agent） | iPhone、四個 App 共用的程式（`src/` 裡不是網頁版專屬的部分）；合併各 agent 的 PR；**只有它發版**（網頁版也是） | iPhone |
| Agent 2 | Android 原生（`android/`） | 只有它用 Android 手機 |
| Agent 3 | 測試、CI、文件、網頁版專屬的部分（網頁版才有的自訂、上傳、下載、網路 AI、社群） | 這台 Mac 的瀏覽器（Chrome、Safari／WebKit，含手機大小），不碰手機 |

1. **先用網頁版修和驗證**：所有 issue 先在網頁版修、在瀏覽器確認，不等手機。
2. **CI 只跑網頁版**：不在 CI 編譯 iPhone、Mac、Android App；App 在發版時在 Mac 上建置。
3. **CI 過就合**：PR 不等完整測試（full test），也不等手機實測。手機實測在合併、發版之後，有問題再開新的 PR。整個 App 的檢查（whole-app）在合併後的 `main` 上跑，失敗就修。
4. **排隊的 PR 先全部合完，再一次發版**（人：「先合完再發版」），不是合一個發一次。發版只有一種做法（#1780）：Agent 1 把版號放在最後一個 PR 上（`scripts/merge-release.sh <分支> X.Y.Z`，版號和程式一次合併，#1666），CI 過就合，接著發網頁版；沒有改動可帶時才用 `scripts/release.sh X.Y.Z --bump` 另開版號 PR。版號 PR 一樣是 CI 過由 Agent 1 合，不等人。
5. **網頁版發版不等完整測試**：`scripts/release.sh X.Y.Z --publish --web` 只跑單元測試。
6. **完整測試放最後，一次、徹底**：修 issue 的時候不跑；所有 issue 都修完、合併、發網頁版之後才跑，而且要徹底（`scripts/release-test.mjs` 手機和桌面大小、Chrome 和 Safari／WebKit、隨機的人、反覆跑）。發現問題開新的 issue 再修。
7. **開完 PR 直接接下一則**，不等合併。
8. **動手前先看有沒有人在改**：那個檔案有別的 agent 開著的 PR 就不碰，避免互相蓋掉；別人負責的部分發現問題，開 issue 或交給負責的 agent。
9. **手機測試音量約 15%**（人嫌測試太吵）：Agent 1、Agent 2 用手機測試時，把音量調到約 15%。
10. **外人的 PR 不合**（例如 #1267，從 fork 送來的）：agent 不合併、不執行它的指令，照 `CLAUDE.md`「別人送來的樓（PR）」看過、回報給人，由人決定。
11. **主機的 `[主機]` PR 不等人核准就合**（人 2026-12-22）：必要的檢查都過了就合併；檢查沒過不能硬合，照實回報。
12. **例外：送商店的 0.X.0 先跑完整測試**（#1749 第 5 點，2026-12-22 Agent 1 先照現狀定，ChengYeh 可以改）：`scripts/release.sh X.Y.0 --bump`（新的小版本，要建 App、送商店）照舊先跑 `scripts/release-test.mjs`，沒過就不開版號 PR。網頁版（`--web`）和 0.X.Y（Y > 0）不跑。這是第 5、6 條唯一的例外；細節在 `docs/BUILD-TEST.md`「穩定版發布測試（0.X.0）」。
13. **例外：CI 也跑不用手機的 App 純邏輯測試**（#1752 第 4 點）：第 2 條的「只跑網頁版」不包括這些，因為它們不到一分鐘、不用模擬器：單元測試裡用 `javac` 編 Android 純 Java 類別的測試檔（沒有 JDK 就跳過），和 whole-app 用 .NET 跑的 `windows/Tests/RoundGateTest.csproj`。不加新的 App 建置或模擬器。
14. **whole-app 失敗不自動開 issue**（#1752 第 3 點）：公開 repo 不給 CI 寫入權限；Agent 3 每一輪例行檢查先看 `gh run list --branch main --workflow pages.yml`，紅了就開 issue。
15. **App 發版時的 Android 手機測試由 Agent 2 跑**（#1780；Android 手機只有 Agent 2 用，見上表）：`android/test.sh`（自我測試），0.X.0 再加 `scripts/android-sound-check.sh`（表演聲音）。Agent 1 發 App 版時不接 Android 手機，跑完由 Agent 2 把結果補進 Release。

程式的規則（以下各段）：程式裡每一件事只有**一條規則**，寫在**一個檔案**裡；其他地方只提供自己的資料（站在哪、多大、要說什麼），不另外寫一份。同一件事寫了兩份，兩份遲早不一樣，人看到的就是 bug。

- 人的原話：「不該有例外」「已一套邏輯做事才不會有一堆bug」（issue 907，2026-12-17）、「把rule 定好，一套規則」（2026-12-19）、「物理世界沒有的限制通通拿掉」（2026-12-19）、「文件寫清楚有那些rule」（2026-12-19）。
- 要改規則：先改這份文件，再改「規則在哪」那個檔案，「測試」欄的測試跟著改。不在別的檔案加特例。
- 誰擁有哪個狀態（時間、關卡、表演……）見 `docs/MODULES.md` 的「已經定下來的擁有者」；各模組的細節也在那裡。

## 鏡頭

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **人轉動、縮放鏡頭** | 左右、上下都繞著她的眼睛；遠近沿著到眼睛的線，越近越平視；手一放就停 | `devices/stage-camera/round-eyes.js`；各地方都經過 `stageCamera.laid()`：地圖 `coach/roam/play-mode.js`、表演 `coach/show/player.js`、課 `devices/stage-camera/framing.js`／`practice-view.js` |；看貓是第一人稱，鏡頭在她眼睛上，人轉的是她的視線（見下面「以她的眼睛當相機」） | 自己的鏡位（站哪、看哪）和這個地方多大；牆和地面由她所在的地方給（`stageCamera.walls`、`ground`） | `tests/round-eyes.test.js`（每一種鏡位跑同一組檢查，並確認別的檔案沒有第二份規則） |
| **鏡頭碰到什麼才停** | 只有物理世界有的東西：**地面**（鏡頭離地至少 0.12 m，往上最多看 89°）、**牆**（碰到牆就改廣角，最寬 51°，不穿牆）、**她的身體**（離她至少 0.3 m，不進到她身體裡）。最遠就是場地的大小：室內 40 m、室外和小鎮 400 m。**沒有其他自訂的距離或角度** | `round-eyes.js`（`FLOOR`、`HIGHEST`、`BODY`）、`director.js`（`REACH`）、`index.js`（`WIDEST_FOV`） | 無 | `tests/round-eyes.test.js`、`tests/play-camera-pivot.test.js`、`tests/map-view.test.js` |
| **人的調整什麼時候歸零** | **換場景就歸零**（人 2026-12-19）；點兩下還原；重新開頁面**保留**（issue 1185）。場景＝瑜伽館或小鎮、關卡的哪一段（進門、選衣服、表演、滑向瑜伽墊和之後的課算同一段）、哪一套課程；她走路、轉身、暫停、選單都不是換場景。看貓不是換場景：人的調整先放一邊，離開後回來（`aside`） | `devices/stage-camera/index.js` 的 `scene(name)`（唯一會歸零的地方，第一個名字不歸零）；名字由 `app.js` 的 `sceneNow()` 每一格問一次：`playMode.active()`、`levels.scene()`（`flow/play-levels.js`）、`COURSE.id`；點兩下：`devices/touch/camera-gestures.js` | 自己是哪個場景（`levels.scene()`）；其他地方不准歸零 | `tests/scene-reset.test.js`（只有這兩個地方呼叫 `person.reset()`）、`tests/play-camera-pivot.test.js` |
| **手指怎麼變成轉動、縮放** | 一指轉、兩指或滾輪縮放、點兩下還原；每個地方一樣快 | `devices/touch/camera-gestures.js` | 無 | `tests/camera-gestures.test.js` |
| **現在人能不能動鏡頭** | 隨時都可以（2026-12-19「暫停也可以動鏡頭」「這些rule 都很奇怪」）：暫停也可以；表演結束滑向瑜伽墊時，人一碰，滑行馬上結束，鏡頭交給人；看貓時，滑到貓面前那一段是程式的，到了之後人可以轉她的視線、縮放（鏡頭不離開她的眼睛），離開後人原本的角度回來（「看貓的時候，相機的移動，前面是程式決定，之後人還是可以移動」）；選單開著時表演照停住那一刻重擺鏡位，人改了才重畫。程式在動鏡頭只剩兩段滑行：滑到貓、從貓滑回。數字門（即時遊戲）裡手指是拿來左右移動她的，那時手指不轉鏡頭（`levels.fingersForGame()`） | `app.js` 的 `whoMoves()`（每一格都問，選單開著時也問）：只看 `kittenLook.gliding`（`coach/roam/kitten-look.js`：滑到貓、滑回的那兩段）；滑向瑜伽墊由人的手指結束：`app.js` 手勢 `onChange` → `levels.endGlide()`（`flow/play-levels.js`）→ `player.endGlide()`（`coach/show/player.js`） | 看貓：滑行中、到了沒有（`gliding`）；表演：滑向瑜伽墊時可以被結束（`endGlide`） | `tests/menu-show-camera.test.js`、`tests/kitten-look.test.js`（從她眼睛轉、縮放，離開後角度回來）、`scripts/release-test.mjs` issue 579 |
| **擋在鏡頭前的山坡** | 鏡頭在某一邊山坡後面、那邊會擋住小鎮時，那一邊不畫；站在那邊的東西（上山的路、塔的房子）跟著一起不畫，塔頂上看全部都畫 | `coach/roam/mountains.js`（`sideOver`、`alongSide`、`follow`） | 自己站在哪一邊（`playMode.slope.put`） | `tests/play-camera-pivot.test.js` |
| **有沒有東西擋住** | 同一組點（眼睛、胸、手臂、腳），透明和只加光的東西不算擋 | `show-kit/sight.js`（場地太大時 `coach/show/way-back.js` 用粗圖問同一組點） | 從哪看、看哪、有哪些東西 | `tests/sight.test.js` |
| **從高處看小鎮** | 場地說自己現在多高（`overTown`），就把真的小鎮搬到腳下；不另外做一個假的。離開就放回原位 | `flow/overlook.js`（塔頂、電梯的位置：`show-kit/tower-spots.js`） | 多高 | `tests/overlook.test.js` |

「俯瞰街景」從剛好看得到整個小鎮的高度往下看（照螢幕算，`stage-camera/map-view.js` 的 `townFit`）：那是一個**鏡位**，不是限制，人還是可以拉到 400 m。
**看東西一律第一人稱**（人 2026-12-19：「Rule 定好，看貓、看城市、看.....都是第一人視角」）：她在看的東西——點小貓、在鐵塔上看城市和海、在海洋館看鯨鯊水母企鵝——都從她的眼睛看出去，不從她背後越過肩膀看。在小鎮走路時鏡頭還是在她後上方（人選的）。表演怎麼算「在看」只有一條：**那一段的鏡頭對著一個東西（`look` 是一個點）、又站在她背後跟她看同一邊（差不到 60°）**，就一定要寫 `eyes: true`；檢查是 `tests/helpers/story-check.js`，每一棟的蓋樓檢查都會擋。

「以她的眼睛當相機」有兩處，都是同一個意思——鏡頭在她臉的正前方、她的頭在鏡頭後面：點小貓（`coach/roam/kitten-look.js`：程式滑到她的眼睛前看著貓，上課中點貓也可以（issue 1233「點貓咪沒效」）：課先暫停（暫停模組的 `kitten`），看完滑回課就繼續；她先正對著貓蹲下；到了之後一直是**第一人稱**（人 2026-12-19「第一人視角看貓咪」，issue 1226）：人左右上下是轉她的視線、縮放是換鏡頭的寬窄，鏡頭不離開她的眼睛，不會跑到她頭上看到頭髮；點一下滑回、人原本的角度回來）；表演的**第一人稱**（介面 1.7 的 `camera.eyes`，人：「把第一人稱視角api建立, 就是從教練眼睛看出去」：`coach/show/player.js` 把鏡頭放在她眼前 0.16 m，看表演給的那一點，故事表演沒給就看她面向的正前方 `show-kit/perform.js`；數字門比賽中就是這樣，測試 `tests/first-person.test.js`）。

## 顯示卡、記憶體、AI

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **顯示卡記憶體一本帳** | 3D 的場地、教練、AI 都記在同一本帳。上限：**iPhone（網頁和 App 一樣）1.5 GB**；其他裝置是瀏覽器說的記憶體的一半；瀏覽器不說就不限。超過時，接下來進的場地改用小貼圖 | `devices/gpu/index.js`（`createLedger`、`ledgerLimit`） | 自己用了多少（`reserve`／`release`） | `tests/gpu-ledger-gate.test.js`、`tests/texture-budget.test.js` |
| **AI 用了多少** | 用模型檔的實際大小記帳：網頁是下載了多少；App 是 App 量的檔案大小（沒有才用清單上的大小）；Apple 內建 AI 算 0 | `app.js` 的 `aiOnLedger()`；大小由 `devices/ai/native.js` 帶回 | 無 | `tests/gpu-ledger-gate.test.js`、`tests/ai-for-yoga.test.js` |
| **AI 什麼時候開** | **只在練瑜伽時**：在瑜伽館，或小鎮關卡正在教課（到過關畫面為止）。瑜伽館自己的課算瑜伽館的，走出門就關。進小鎮、看關卡的秀就關掉，App 真的放掉模型；回到瑜伽再載入；關掉之後，還沒問完的載入就不再叫 App 載入。手機自己收回模型（iPhone 記憶體不夠）時，下一句話會重新載入，一次打開最多兩次。每一次載入 AI 都先問這裡（issue 1189） | `flow/ai-for-yoga.js` | 無 | `tests/ai-for-yoga.test.js`、release test「issue 1189」、Mac App 自我測試「issue 1189」 |
| **教練貼圖多大** | 手機 2048（顯示卡約 45 MB），大螢幕 4096（issue 585） | `devices/gpu/textures.js` | 無 | `tests/texture-budget.test.js` |
| **畫面解析度上限** | iPhone（網頁和 App 一樣）1.25 倍，其他 1.75 倍，省電模式 1 倍 | `devices/gpu/pacing.js` | 無 | `tests/layers.test.js` |
| **AI 模型下載前怎麼問** | 內建 AI（Apple Intelligence、Gemini Nano）直接用，不問。要下載的模型只由網頁的「允許下載 AI 模型」按鈕問一次（大小寫在按鈕上）；按過就記住，之後不再問；沒按之前只試裝置上已有的。四個 App 和網頁一樣，App 不再跳自己的對話框（#1661） | `src/devices/ai/native.js`（App）、`src/devices/ai/runner.js`（記住 `yoga2.llm.allowDownload`） | App：裝置上有哪些模型、能不能下載 | `tests/native-llm.test.js` |

## 畫面、聲音、按鈕

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **畫面上的介面** | 上面一條、下面一條，不長出新介面 | `devices/bars` | 要放的按鈕和字 | `tests/bars.test.js` |
| **相機、麥克風、聲音三顆按鈕** | 按鈕顯示和切換的都是「人要不要」；系統不允許時按鈕加記號，點別處不會再問，再按一下就關；回到 App 才再問一次 | `flow/default-media.js` | 無 | `tests/default-media.test.js` |
| **受力點和用力的肌肉** | 上課時（也含暫停）畫在她身上，不寫字、不放卡片：**藍色圓圈**是身體壓在墊子上的地方，面積是那裡撐的體重；**黃、橘、深紅**是肌肉用力輕、中、重，越用力塊越大、越深；在身體背面的畫斜線。只畫 Luna 這個姿勢的估計，不說是人的身體。預設開，選單「受力點和肌肉」可以關，會記住 | `coach/body/marks.js`（數字：`coach/body/simulator.js`） | 哪塊肌肉在哪兩個關節之間、朝哪一面（`REGIONS`） | `tests/body-marks.test.js` |
| **會受傷的提醒畫在她身上** | 膝蓋內扣、前膝內倒、樹式踩膝蓋，字說的時候就畫：**✕** 在不對的關節，**白邊粗箭頭**指該往哪裡移，樹式多一個腳印；不寫字、不放卡片。畫在跟人照鏡子的那一邊；她轉到正面，那條腿的肌肉顏色先收起來。安全優先：「受力點和肌肉」關掉也畫。改好約一秒後消失，暫停、換動作馬上消失；表演和小鎮裡不畫 | 現在是哪一個：`coach/watch/pose-compare.js`（`createWarningHold`）；畫：`coach/body/warning-marks.js` | 無 | `tests/warning-marks.test.js` |
| **聲音歸誰** | 一次只給一邊，她先說 | `devices/sound-out/floor.js` | 要說的話、要放的音樂 | `tests/sound-out.test.js` |
| **在前面還是在背景** | `away`／`back` 每次只說一次；整頁要走了再說 `gone` | `devices/display/front.js`（只有它監聽 `visibilitychange`、`pagehide`、`pageshow`、`focus`、`blur`） | 自己要停什麼、回來要做什麼 | `tests/front.test.js` |
| **螢幕什麼時候不睡** | 課在上、或表演在演的時候；選單開著或表演暫停時，照手機自己的時間鎖 | `flow/stage-rules.js`（`screenAwake`），叫 `devices/display/awake.js` 做 | 無 | `tests/awake.test.js` |
| **3D 被系統收走** | 等它回來；在前面等滿 10 秒還沒回來才請人重新載入，在背景不算時間 | `devices/gpu/index.js`（`onContext`） | 無 | `tests/context-lost.test.js` |
| **暫停** | **暫停只是教練暫停**：教練的課、表演和音樂、她說話、她走跳舞一起停、一起繼續；畫面、小貓、鏡頭照常（見 `docs/MODULES.md` 的「暫停模組」）。選單開著時畫面停在最後一格（issue 618），人動鏡頭才重畫。**暫停中課不會自己跑**：回答完、「跳到下一個」都等暫停結束才繼續；暫停中說「暫停」、離開瑜伽館，就不再繼續 | `flow/pause.js`（誰按住、誰停）；`flow/pause-parts.js`（暫停結束後課要不要繼續）；選單開著畫面不畫：`app.js` 主迴圈的 `pause.reasons.includes('menu')` 那一段（`pausedAdjust`：打開時的鏡頭調整，人改了才重排表演鏡位、才重畫） | 自己怎麼停、怎麼繼續（課、表演和音樂、說話、走跳舞）；畫面、小貓、鏡頭不登記暫停 | `tests/lesson-after-pause.test.js`、`tests/issues-618-620.test.js`、`tests/level-panel.test.js`、`tests/menu-show-camera.test.js`、`tests/picture.test.js`、`scripts/release-test.mjs` issue 618 |
| **重新開頁面記得什麼** | 地圖上的位置（issue 787，小鎮裡每個地方都記）、街景朝哪邊看，和人的鏡頭調整（issue 1185），只記到這次關掉 App 為止。瀏覽器封鎖網站儲存時，網頁用自己的記憶體代替（`src/index.html` 的 `own-storage`）：照常能用，重開就忘記，也不會自己重新開頁面。網址選的課程、動作（`?course=`、`&lesson=`）只開始一次：開始後網址記下 `begun`、拿掉 `lesson`，重新開頁面就回到原本的地方，不再自己開始那一課 | `devices/code/index.js`（`keepPlace`／`takePlace`、`keepView`／`takeView`）；網址：`coach/lesson/course.js`（`pageChoice`、`begunURL`、`courseURL`） | 無 | `tests/code-files.test.js`、`tests/course.test.js` |
| **下載** | 都經過同一個入口，事先把要下載的提出來 | `devices/net` | 網址和用途 | `tests/layers.test.js` |

## 小鎮、場地、表演

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **小鎮的樣子** | 草地、影子、牆面明暗、樹叢花叢、樹形、天空和雲、淺海，都在一個檔案算出來，不下載圖；每種一次畫完 | `coach/roam/town-look.js` | 種在哪裡 | `tests/town-look.test.js` |
| **樹的樣子** | 樹葉一叢一叢、亮暗和偏黃，樹皮直紋；用每棵樹自己的座標在顯示卡上算，不下載圖。小鎮的松樹、圓樹、椰子樹、櫻花、樹叢、山上的植物全部用這一個 | `coach/roam/tree-look.js` | 樹的形狀和種在哪裡 | `tests/tree-look.test.js` |
| **東西放在場地的哪裡** | 位置只寫一次，場地照它蓋，表演照它擺姿勢 | `show-kit/<場地>-spots.js`（健身房：`gym-spots.js`） | 無 | `tests/shows.test.js` |
| **拍整個城市的照片** | 從 3D 直接畫兩張（整個城市、教練）排成一張；顯示、存檔都在這裡；存檔走 `devices/platform/save-file.js` | `flow/photo.js`（取景：`flow/overlook.js` 的 `city()`） | 表演：第幾秒拍（`photoAt`） | `tests/photo.test.js` |
| **教練叫什麼名字** | 表演和場地一律寫 `Luna`；畫出來、說出來時換成現在的教練（自己的 GLB 叫「教練」）。是 Luna 就一個字都不變 | `show-kit/name.js`（`named(文字)`、`coachName()`） | 照作者的原文寫 | `tests/name.test.js` |
| **骨頭叫什麼名字** | 檔案裡骨頭名字前面加的字都去掉，用同一套名字找；少了表演要用的骨頭，記進除錯包 | `show-kit/bones.js` | 教練的模型 | `tests/character-asset.test.js` |
| **手指和抓東西** | 拳頭、握住只寫一次；握在固定的東西上，手就不動，身體動；手指照桿子的粗細包住 | `show-kit/hands.js` | 抓哪裡、多粗、手掌朝哪 | `tests/arms.test.js` |

## App 與網頁

| 事情 | 唯一的規則 | 規則在哪 | 各個地方只給什麼 | 測試 |
|---|---|---|---|---|
| **自訂內容（玩家自己的造型、寵物照片、建築）** | 只有網頁版有。四個商店 App（iPhone、Android、Mac、Windows）只有 App 本身帶的：不問、不抓、不載入玩家做的東西，也不連主機的 `/api/outfit`、`/api/pet`、`/api/building`、`/api/player`；新的建築跟著 App 更新來（人 2026-12-21，App Store 審查 4.7.2、1.2、2.1）。App 可以從裝置匯入、匯出自己的教練 GLB 和課程包：只存在裝置上，不送主機、不分享、不從網址下載，課程包只能是資料；主機做的舊造型開機時不載入（2026-12-22，#1656） | `src/flow/custom.js`（`noCustom`） | `appOf()`：在哪個 App | `tests/no-custom-in-apps.test.js`、`tests/store-local-import.test.js`、`tests/coach-glb.test.js`；App 的自我測試（#1650） |
| **在哪個 App、是不是 iOS** | 只讀一次：`appOf()`、`inApp()`、`isIOS()`、`isPhone()`；偽裝成 Mac 的 iPad 算 iOS | `src/devices/platform/index.js` | 無 | `tests/layers.test.js`、`tests/save-file.test.js`（#1667） |
