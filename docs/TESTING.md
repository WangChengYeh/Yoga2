# 測試與驗收

什麼時候跑哪種測試（PR 只等 CI，完整測試在發版之後背後跑）：[RULES.md](RULES.md)「工作方式」。執行紀錄見 [VALIDATION](logs/VALIDATION.md)。

## 兩種測試（2026-12-16：「要真的UT, 不能跑太久！」）

**單元測試**：`npm run check`，本機約 30 秒，每個測試檔不超過 5 秒。GitHub 上分到兩台機器，各跑一半的檔案（`UNITS_PART`），兩半都過 `build` 才算過。每個 PR 只等這個，和同時跑的另一個工作（lint、`test:report-server`、build）；兩個各自最多 4 分鐘。

- 只測一個模組，別的東西用替身；一條規則跨好幾個模組時，真的模組照 `app.js` 接起來跑（[RULES.md](RULES.md)「工作方式」第 17 條）。不開瀏覽器、不複製整個 App、不真的等時間：時間用 `t.mock.timers` 或把等待的函式傳進去。
- 一個檔超過 5 秒就失敗（`scripts/unit-tests.mjs`；GitHub 的機器比較慢，那裡是 8 秒（issue 1752））。電腦正忙時超過的檔，會自動單獨再跑一次，還是太慢才算失敗。教練髖部撫平的皮膚（`skin-ease.js`）算一次約 0.3 秒，每個測試檔都用同一份：算好的放在暫存資料夾，檔名由模型和程式的內容算出來（`tests/helpers/ease-shelf.js`）。慢的改寫，或搬到 `tests/slow/`。
- 要等時間的測試用 `tests/own-time.js` 的假時鐘，不要真的等。
- 沿著一堂課的時間一路量她姿勢的測試，用 `coachMotionAt(id, t)`（`src/coach/lesson/course.js`）擺姿勢，不用 `lesson.motion(t)`：頁面播的就是它，手臂和身體比課程慢一點跟上，左右也對調。只量停住的那一刻，兩個都可以。

**整個 App 的檢查**：合併到 `main` 之後 GitHub 才跑（`.github/workflows/pages.yml` 的 `whole-app`），不擋 PR。失敗了就接著修。

```sh
npm run build                 # 靜態網站 dist/；index.html 必須和 src 同步
npm run test:slow             # tests/slow/：每一版蓋樓介面的範例樓整套走一次；Luna 的每個點都不穿過墊子；每堂課、三個教練的上臂都不扭細；上衣背面的貼圖（jpeg-js）；我的造型的讀圖（只有這個要 Mac、Blender，別的電腦跳過）
npm run test:settings-layout  # Chromium：全螢幕設定選單 6 種版面
npm run test:building-api     # Chrome：走進範例樓、看表演、接瑜伽課
npm run test:mirror          # Chrome：相機畫面和它的骨架一起鏡像（issue 1603）
npm run test:look-editor      # Chrome：走進 Cosplay 館打開「造型編輯」，每個工具都用一次、兩指縮放連做很多次（轉動、選範圍、點選擴張）、穿上、換回原來的造型（issue 3124；GitHub 上是自己一個 job，截圖留在 CI；`-- --only=mark` 只跑名字裡有 mark 的）
npm run test:look-editor -- --app=ios   # 同一套，用 App 裡的那一份網頁（先 npm run build）；也可以 android、mac、windows
npm run test:coach-render     # Chrome：第一次開網站，教練有畫出來（截圖留在 CI）
npm run test:pose-sheet       # Chrome：Luna 擺出每一課的姿勢，畫成一張姿勢圖（留在 CI；改了姿勢由 Claude 看，見 RULES.md「工作方式」第 19 條）
npm run test:pose-photo       # Luna 的半身圖跑 MediaPipe 骨架（需要 Python 3.12）
```

whole-app 也用 .NET 編譯、執行 Windows App 不需要 Windows 的那段（`windows/Tests/RoundGateTest.csproj`，issue 679）。單元測試裡有十幾個檔用 javac 編 Android 的純 Java 類別（沒有 JDK 就跳過）；`call-release` 連 `CallAudio.java`、`TtsBridge.java` 也編，用幾個小替身代替它們叫到的 Android（`tests/helpers/java.js` 的 `stubs`）。這兩種是「CI 只跑網頁版」的例外（不到一分鐘、不用模擬器），見 [RULES.md](RULES.md)「工作方式」第 13 條。

改到哪一塊，合併前在本機跑那一塊的就好，例如改選單跑 `test:settings-layout`，改蓋樓介面或主機的讀圖（`scripts/coach/read_clothes.py`）跑 `test:slow`。

`test:coach-render` 用全新的瀏覽器設定檔（上次存的教練 GLB 不會換掉 Luna），等 3D 準備好，再數畫面上半中間「不是背景」的像素。教練藏起來時是 0，會失敗。也檢查沒有要求已移除的學員模型。

## Luna 的姿勢（2026-12-12：「Luna 要擺出各種瑜伽姿勢都要漂亮」）

- `tests/pose-stretch.test.js`（在 `npm test` 裡）：每一課停留的中間，Luna 全身（身體、衣服、臉、頭髮）網格上每一條邊比站好時被拉長多少，超過 6 公分就失敗（破圖）。正常彎曲最多 4.9 公分（側彎）；7.6 公分時上衣側邊會翹出去。
- `npm run test:pose-sheet`：同樣的姿勢畫成 `test-results/pose-sheet/poses.png`，一個姿勢一列：正面、左前 45°、側面、胸口腋下特寫（往前彎時換成背面）。改了模型（`scripts/build-coach.py`）、骨架（`src/coach/lesson/rig.js`）或動作，做的人看過圖、把看到的寫進 PR（RULES.md「工作方式」第 19 條）；這張只有 Luna，阿橘、阿中也要畫、要看。
- `tests/skin-check.test.js`（#2060「GLB file 形變很嚴重」）：三位教練、每個停留，量皮膚有沒有塌。髖部的皮膚保留多少圓度（1 是站著時的樣子，至少 0.75）、小腿在膝蓋裡扭了幾度（最多 50）、腳踝摺了幾度（最多 42）。量法在 `tests/helpers/skin-check.js`，給任何一個教練的 GLB 都能用：`skinCheck(路徑)` 回傳每個停留的 `{ id, t, hip, knee, ankle }`（各分左右），`skinBad(rows)` 回傳超出範圍的，沒有就是空的。
- `tests/pose-knowledge.test.js`（#2060「知识 pose」）：三位教練的停留照瑜伽教學頁說的做：前彎的手扶在小腿或墊子、站多寬、前大腿多低、膝蓋在腳踝上方、後腳踝折多少、手後背的手在脊椎上而手腕不折、三角式的骨盆和手、深蹲的腳尖。`tests/pose-references.test.js` 的參考檢查三位教練都跑，阿橘做不到的有他自己的數字。
- `tests/pose-jumps-*.test.js`（#2060）：動起來不跳。三位教練的每堂課，進出停留時每秒 30 格，每根骨頭和前一格比：站著的動作一格不超過 6 公分、22 度；躺下和起身很快，13 公分（阿橘 15.5）、30 度。停著的圖看不出手在一格裡翻半圈。
- 要教練擺姿勢的測試，用 `tests/helpers/character.js` 的 `readyCoach(path)`：一個檔裡每位教練只準備一次，大家共用，跟 App 一樣。準備一次 Luna 在 Mac 上要 0.5 到 1.4 秒（#2148），每項測試各準備一次就會超過時間。會轉動、移動或改模型的測試才自己 `loadCharacter`。
- `tests/tree-pose.test.js`（#2060「樹式的姿勢很差」）：三位教練的樹式，整個腳掌離大腿多遠、骨盆和身體有沒有歪、兩手對不對稱。`tests/tree-pose-way.test.js`：抬腳的路上有沒有穿過腿，雙手在胸前合掌（#2634）；從前一個檔案拆出來，各自留在 GitHub 的 8 秒裡。`tests/hip-corner.test.js`：抬起的腿外側，從骨盆到大腿是一條順的線，沒有折進去的角。
- `tests/hip-crease.test.js`：放大才看得到的三種毛病，Luna 和阿中都量：樹式胯下皺成一團、抬起的髖前突出一個小角、深蹲時短褲和大腿之間透光。把身體畫成影子再量，量法在 `tests/helpers/skin-outline.js`。
- `tests/body-through.test.js`：三位教練、每個停留，手臂有沒有穿過頭、三角式的手有沒有陷進小腿，抬起的頭（眼鏡蛇式、牛式）有沒有看前面。量法在 `tests/helpers/body-through.js`。
- 看圖要放大看髖部、手肘、腳踝，不是只看全身：這三種在全身圖上看不到。
- 同一個指令也畫各關卡的第二個人（沙灘隊友、NOVA、摔角對手，是 Luna 換顏色的複本），每人一張，姿勢和 Luna 的一樣：`poses-beach.png`、`poses-nova.png`、`poses-foe.png`。還會逐格檢查貼圖的換色，有一項超過門檻就失敗：衣服沒換到（上限 0.5%）、皮膚被染成衣服（0.05%）、短褲和上衣顏色互換（0.05%）、頭髮沒換到（2%）、臉被染成頭髮（0.1%）。衣服和皮膚、頭髮和臉交界 3 格內的混色不算。改了 `src/show-kit/twin.js` 或 Luna 的貼圖，做的人看過這張圖再開 PR。
- 試新的第二人顏色，不用改程式：`npm run build && npm run twin -- --top '#ff8800' --legs '#222222' --hair '#c8a060' --skin 0.95,0.88,0.82`（`--hair`、`--skin` 可以不給）。只畫這個人（每一個姿勢）到 `test-results/pose-sheet/twin-try.png`，也跑同樣的嚴格檢查。看過可以，再把顏色加進 `src/show-kit/twin.js` 的 `TWINS`，關卡寫 `dressTwin(THREE, twin, TWINS.名字)`。

Windows 版可以在 Mac 上用 `windows/package.sh` 建置；在真的 Windows 上自我測試要手動執行 GitHub Actions `windows.yml`（那台電腦沒有能用的 GPU，AI 用 CPU 跑一句）。

## 只能在本機跑（要真的裝置或模型檔）

| 指令 | 驗什麼 |
|---|---|
| `mac/test.sh [--packed] [--ai system\|gemma]` | Mac App 在自己的 WebKit 裡：頁面、macOS 語音辨識、3D、中文語音、本機 AI 跑兩句；有 Apple Intelligence 時跑兩次（Apple 內建 AI 一次、Gemma 4 一次）；WebGPU 只回報 |
| `node scripts/android-self-test.mjs` | 接上的 Android 手機：語音輸出（TextToSpeech）、麥克風聽到手機自己說的「慢一點」、原生 AI（問只有 AI 答得出來的話，答案要是 AI 自己寫的，#2433） |
| `npm run qa:voice-ai` | 38 句語音指令經過真的模型（網頁版是 Qwen3.5 0.8B，`.cache/models/` 的模型檔），結果寫到 [voice-ai-results.md](voice-ai-results.md)；加 `-- --models web,system` 也跑這台 Mac 的 Apple Intelligence（用 App 自己的 `SystemLLM.swift`，經 `scripts/system-llm-tool.swift`） |
| `YOGA2_GPU=1 node scripts/release-test.mjs`（full test；一次只跑一個，不和別的測試搶機器） | 整個網頁照人的走法：瑜伽館帶練、issue 段（每個修好的 issue 一個 case：219 沒有重試聲音按鈕、說「重試聲音」有用、聲音按鈕關開；285 教練骨架肩膀；241 瑜伽館縮放與點兩下復原、小鎮拖曳以 Luna 為中心；250 回報問題的訊息在按鈕下方；227 應援舞有音樂、準時結束；251、266 在這裡做不到，看單元測試）、每一關表演和瑜伽、回瑜伽館，約 15 分鐘；`--issues` 只跑到 issue 段。發版之後在背後跑，不擋發版；送商店審查的那一版要有結果（[RULES.md](RULES.md)「工作方式」第 6、12 條） |
| `node scripts/check-file-versions.mjs` | 發版前自動跑（`scripts/release.sh`，約半分鐘）：開網頁走過瑜伽館、小鎮和一個關卡，每個從自己網站抓的檔案都要帶這一版的版本號；沒有就擋下不發，並列出是哪支程式、哪一行要的 |
| `node scripts/prepare-loop-qa.mjs && YOGA2_GPU=1 node scripts/run-loop-qa.mjs --cases tests/loop-qa/cases.json`（先 `npm run build`） | 教練跑完課程，畫面交給真的 MediaPipe，正式的姿勢判斷讀結果，她自己沒過就以錯誤結束（[LOOP_QA.md](LOOP_QA.md)） |
| `YOGA2_GPU=1 node scripts/score-check.mjs`（先 `npm run build`） | 「像教練」的分數和實際差幾度對不對得上（issue 903） |
| `npm run test:random` | 隨機的人：走 40 步、拍照，Claude 一張一張看（[BUILD-TEST.md](BUILD-TEST.md)「隨機的人」） |
| `npm run test:pictures` | 每個畫面的圖：瑜伽館、選單、小鎮、三間房間（Cosplay 館、建築公司、寵物店）、每一關的表演、上課和過關，直拿、橫拿、電腦各一張，Claude 一張一張看（[BUILD-TEST.md](BUILD-TEST.md)「每個畫面的圖」） |

iPhone、Mac 的 Swift 聲音程式（`ios/Yoga2/`、`mac/Yoga2/` 的錄音、播放、辨識和音訊路由）沒有會執行的單元測試（`tests/ios-mic-tap.test.js`、`tests/apple-speech.test.js` 只讀程式，看檢查的先後和兩份檔案一不一樣），只靠 App 自我測試：模擬器 `ios/test.sh`、真機 `ios/device-test.sh`（#1785；歷史上兩次 iPhone 當掉 #1404、#1504 都在這裡，所以改到這部分的 App 版一定要跑真機自測）。iPhone：`ios/test.sh` 在模擬器跑自我測試；`.ipa` 只能裝在登記過的手機上。各 App 的建置和測試指令見 [BUILD-TEST.md](BUILD-TEST.md)。

## 單元測試對照（`tests/`）

| 範圍 | 測試檔 |
|---|---|
| 教練、動作、場景 | `character-asset`、`rig`、`motion`、`mouth`、`lip-loop`（嘴唇一圈的長度不變）、`practice-scene`、`practice-stage`、`practice-layout`、`stage-lighting`、`auto-framing`、`coach-glb`、`glb-upload` |
| 身體模擬器、受力點和肌肉 | `body-simulator`、`pose-details`（撐 10 秒腳不滑、受力左右對稱、手掌手肘不跳）、`effort-text`、`body-marks`、`warning-marks`（會受傷的提醒畫在她身上） |
| 該著地的部位都著地、動作中不會瞬間跳、下到墊子和起來時身體不會跳一格（身體和頭一格的移動，不比前後兩格多出 3 公分以上）、腳踩在墊子上 | `floor-contacts` |
| 課程 | `course`、`course2`、`courses`、`course-pack`、`pack-in-use`（課程包用在課裡：左右、名稱）、`lesson-after-pause`（暫停結束後課要不要繼續，真的模組照 `app.js` 接起來跑） |
| 相機與姿勢 | `camera-session`、`camera-settings`、`camera-preview-layout`、`pose-core`、`pose-rules`、`pose-evaluation`、`pose-score`、`pose-panel-evaluation`、`pose-debug`、`pose-worker`、`skeleton`、`coach-context` |
| 語音 | `voice-controls`、`voice-intents`、`voice-session`、`voice-guidance-panel`、`hint-speech`、`hint-display`、`hint-manager`、`guidance`、`default-media`、`mouth-activity`、`show-hears-mouth`（表演時也聽得到人說話） |
| 本機 AI | `local-ai`、`native-llm`、`litert-web`、`llm-choice`、`ai-context-settings`、`ai-for-yoga` |
| App 的原生程式（只讀程式，不執行） | `app-bridges`（網頁會叫 App 的 AI 做的事，四個 App 都接得住；頁面沒了會再出現）、`apple-speech`、`ios-mic-tap`、`app-shims`（這個會執行）；要在裝置上試的見 [BUILD-TEST.md](BUILD-TEST.md)「改了原生程式，要在真的裝置上試的」 |
| 效能與診斷 | `context-lost`（3D 被系統收走）、`workload-scheduler`、`workload-budget`、`performance-policy`、`task-performance`、`task-performance-panel`、`gpu-completion`、`gpu-memory-tracker`、`webgl-memory`、`memory-diagnostics`、`runtime-log`、`activity-log` |
| 小鎮、關卡、表演 | `levels`、`clothes`（換衣服、換褲子）、`play-levels-state`、`level-gates`、`level-venue`、`level-prefetch`、`level-panel`、`level-game`、`leaving-a-show`、`way-out-to-map`（回地圖按兩次、說兩次）、`show-to-mat`（離開表演、從表演到墊子）、`sent-elsewhere`（人叫她去別的地方，Tour 就結束）、`level-flow`（整個關卡流程照人的走法跑，替身在 `tests/helpers/level-flow.js`）、`shows`、`show-*`、`buildings`、`building-api`、`play-*`、`taxi-ride`、`car-cameras`、`kitten`、`kitten-look`、`overlook`、`photo`、`town-look`、`name`、`wardrobe`、`tour`、`way-out` |
| 玩家自己的東西和主機 | `my-outfit`、`my-buildings`、`pets`、`host-custom-flows`（主機和網頁對得上：重做、關著、第一個回答不見了）；主機自己的是 `npm run test:report-server` |
| 鏡頭、手指、畫面 | `round-eyes`、`stage-gestures`、`camera-gestures`、`taps`、`second-tap`、`sight`、`way-back`、`front`、`bars`、`picture`、`layers` |
| 跳舞（[DANCE.md](DANCE.md)） | `dance`（拍子、重心、頭尾、音樂）、`dance-luna`、`dance-man`、`dance-orange`（真的模型：腳不滑、不穿地、手合得上） |
| 聲音 | `sound-out`、`sound-unlock`、`sound-wish`、`cheer-music`、`lines`、`story-sound`、`story-voice`、`mic-rules` |
| 下載與程式檔 | `net`、`net-file`、`code-files`、`file-versions`、`versioned-imports`、`killed-load`、`own-storage`（瀏覽器封鎖網站儲存） |
| 回報與更新 | `report`、`report-panel`、`update`、`update-entry`、`fullscreen`、`fullscreen-tools` |

還沒有直接測試：`coach/watch/pose-worker.js`（背景執行緒的接線）。

## 基本檢查

鏡頭、外型、動作、聲音四項，每位教練、每首歌、每堂課、每場表演都要過；哪一支測試查哪一項、誰負責，在 [RULES.md](RULES.md)「基本檢查」。清單是 `scripts/basic-checks.mjs`：

```sh
npm run test:basic                      # 四項全部；鏡頭要開瀏覽器，每位教練看完每場表演，最久
npm run test:basic -- --only 外型,動作   # 只跑這兩項，不到一分鐘
CHROMIUM_BIN=… node scripts/screen-pictures.mjs --in-the-way --levels 4 --coach orange   # 只看一關、一位教練的鏡頭
```

合併和網頁發版只測改到的；送商店的那一版，完整測試（`npm run test:release`）要整個過，這四項接在它的最後面，在裡面。

## 測試不出聲

測試不出聲，一定要出聲的只在白天跑，規則在 [RULES.md](RULES.md)「工作方式」第 9 條。腳本開的 Chrome 都帶 `--mute-audio`；教練念字是系統在說，這個參數不一定管得到，所以在 Mac、App 和手機瀏覽器裡，頁面載入前 `scripts/silent-page.mjs` 都先把頁面的音樂、音效和教練的聲音設成音量 0（還是照常播放，時間照走，所以「聲音有沒有在播」照樣測得到），手機的媒體音量也設成 0，結束放回。`tests/silent-tests.test.js` 會擋住沒靜音的新腳本。

開整個網頁的測試，Chrome 都帶 `--js-flags=--stack-size=500`：iPhone 給程式的堆疊比電腦小，一次把幾萬個數字展開給一個函式（`Math.min(...ys)`）在電腦過得了，在 iPhone 會讓教練出不來（#2112）。用 500 KB 開，電腦也會當場失敗。`tests/small-stack-tests.test.js` 會擋住拿掉的。這不能代替在 iPhone 模擬器上看。

## 表演聲音：手機麥克風錄音比對（2026-12-14）

人：「要確保 show 都有完整聲音…麥克風應該要開啟，把全部只錄製，就有完整聲音可以比對」。

- `scripts/android-voice-test.mjs`（不出聲，晚上也可以跑；只有開發版收錄音）：把 Mac 錄成檔案的句子當成麥克風的聲音送進手機的辨識，鏡頭前放一張嘴會動的臉，看課程有沒有照做：「慢一點」真的慢一半、嘴沒動和別的句子不會慢、「暫停」「繼續」、一輪聆聽快結束時開口也聽到整句（只在用 App 內建辨識的手機上看；Google 的辨識沒人說話時不會結束一輪）。`--voices "Meijia,Reed (中文（台灣）)"` 換聲音。測不到的：真的麥克風、房間、回音、真人的聲音。
- `scripts/android-commands-test.mjs`（不出聲，晚上也可以跑；開發版；每支 Android 都可以跑，有 Google 辨識的也可以）：把 9 種台灣電腦聲音說的短口令和平常的話，直接交給 App 內建的辨識，數聽對幾句、有沒有平常的話變成口令（#2110）。改了 `android/speech-commands.mjs` 就要跑。結果見 VOICE.md「App 內建辨識的短口令」。
- `scripts/android-remote-test.mjs`（不出聲，晚上也可以跑；開發版）：「讓 AI 操作」（[REMOTE.md](REMOTE.md)）。在手機上按開關和同意，再由這台 Mac 當 AI，走 Wi-Fi 連進去：誰會被拒絕、REST、MCP、換頁、切到背景、換 key、重開 App。Mac 和手機要在同一個 Wi-Fi。鏡頭前是一張圖，不拍房間；key 不會印出來；最後把開關關掉。
- `scripts/android-look.mjs`（不出聲，晚上也可以跑；開發版）：手機自己截每一個畫面的圖，直拿和橫拿：大廳、小鎮、每一關的表演、課程、結果、沒有課程的房間。只截圖，不判斷對錯：每一張都要自己看（RULES 第 19 條）。`--levels beach-1` 只截某幾關，`--at 0.5,0.95` 選表演的哪一刻。要用它，是因為完整測試在 Android 存的圖沒有 3D。橫拿時開發版 App 自己要求轉橫（`Yoga2TestTurn`，商店版沒有），螢幕真的會轉，手機設定不動；用手轉手機還是沒看到。
- `scripts/android-store-shots.mjs`（不出聲；開發版，1080 寬的手機）：拍 Google Play 的 5 張截圖，1080×1920。`--at 0.2,0.5` 一次拍幾個時刻來挑；用哪一張由拍的人看過決定：上課那張她正在說話，嘴形每次不同，多拍幾個時刻挑閉嘴的。
- `scripts/android-sound-check.sh`（會出聲：只在台灣時間 9:00–24:00 跑，其他時間不跑、結束碼 3；測開發版；`--levels=3` 只測某幾關）：手機的麥克風錄下
  喇叭真的放出來的聲音，每一關的表演錄一段，在 Mac 上跟 `public/shows/<id>/audio.mp3` 比對。程式：`scripts/sound-check.mjs`。
- 錄音是原始的：不消除回音、不抑制雜訊、不自動調音量（那些會把手機自己的聲音濾掉）。測試時聆聽關掉，
  頁面的「聲音」打開，媒體音量設成最大的 15%（`SOUND_VOLUME`，RULES 第 9 條），結束後放回（#1781：怎麼結束都放回，見下面 BUILD-TEST）。
- 先放一聲 1 kHz 校正音；錄不到就是音量或環境的問題，這次無效（結束碼 2），不算 App 失敗。
- 比對（GCC-PHAT，相位對齊）：先找整首在錄音裡的位置，再每 0.5 秒找一次。清晰度 8 以上算有；5 到 8 之間，
  錄音要比環境高 10 dB 才算。原曲裡比最大聲小 20 dB 以上的柔和段落不判定。任何一段該有聲音卻沒有、或時間漂移
  超過 0.3 秒，就失敗，並列出缺的秒數。
- 自我檢查：`--break=10` 在每支表演第 10 秒把「聲音」關 3 秒，結果必須報出那幾秒缺聲（2026-12-14 在 OnePlus 上：
  報出第 10.5–12.5 秒）。
- 正式版（X.Y.0）的 `scripts/release.sh X.Y.0 --publish` 設了 `YOGA2_ANDROID_PHONE_TEST=1`，才會在 Android 手機自我測試之後跑；平常由 Agent 2 跑，把結果補進 Release。
- 這個比對第一次就找到真的問題：表演開始時音樂才下載解碼，解碼好時表演已經走了 0.1–1.2 秒，音樂就從那裡播，
  開頭沒有聲音（夜市格鬥少 1.2 秒）。現在表演等音樂解碼好才開始（`devices/sound-out/music.js` 的 `prepare()`），剩下 0–0.22 秒，
  是手機喇叭剛開始出聲的延遲。
- **教練語音逐句**（`--only=voice`，`--lesson=1`）：在瑜伽館從頭跑一堂課，頁面記下教練說的每一句（內容、開始、結束），
  每句從錄音切出來。一句算完整要同時符合：自己講完（不是被取消或出錯）、講的時間夠長（每字至少 0.15 秒，被切掉的句子短很多）、
  錄音裡有她的聲音撐過那段時間的六成以上；Mac 的離線辨識（`scripts/speech-file-tool.swift`）只用來確認講的是這一句
  （聽到 20% 以上的字）：它常整段漏掉句子的開頭，不能拿來判斷有沒有講完。排了卻沒開始講的句子也算失敗。
  自我檢查：`--cut=11` 在第 11 秒把正在講的那句取消，結果必須報出那一句。
- 這個比對找到：課程結束時「完成了，放鬆肩膀，休息一下」被同一瞬間的「這一節做完了…」擠掉，沒有說出來。現在第二句等第一句講完。
- **畫面**（同一次表演裡一起量）：每一幀的間隔，超過 0.25 秒算卡頓、超過 1 秒算卡住；教練的頭、腳、髖在畫面上的位置
  每 0.5 秒記一次，表演時間內同一個姿勢停 2 秒以上算凍住（表演本身的停頓較短，健身房最後秀肌肉停 1.6 秒；表演結束後等
  最後一句講完時她停在最後的姿勢，不算）。卡住或凍住任何一次、或卡頓超過 3 次就失敗。
  自我檢查：`--freeze=12` 在第 12 秒讓頁面忙 1.2 秒、把表演定住 3 秒，結果必須報出卡住和凍住。
- 2026-12-14 在 OnePlus 上：6 支表演聲音完整、0 卡頓、0 卡住、0 凍住；第一課教練 17 句全部完整。
- **表演台詞**（issue 420）：表演中教練說的每一句都要正常講完，不能被下一句或換畫面截掉（從換畫面那一刻往回算；
  換畫面前 0.1 秒內才開始的是課程第一句，不算）。2026-12-14 第一次跑就找到：看房前 4 句每句都被下一句蓋掉、夜市格鬥
  「第一回合」被「開打！」蓋掉；表演台詞改成排隊講（`sayInTurn`）後全部講完。換畫面切掉台詞的情況一次都沒有（issue 420 的修正在真機上成立）。
- 還沒做：iPhone（要接上 USB 才能跑）。

發版腳本預設不跑 App 的自我測試（`YOGA2_APPLE_TESTS=1`、`YOGA2_ANDROID_PHONE_TEST=1` 才跑）：[BUILD-TEST.md](BUILD-TEST.md)。
