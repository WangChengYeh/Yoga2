# 改 GLB 的流程（改完照這份跑完，全部過才進 Yoga2）

先讀 [GLB Release Flow](GLB_RELEASE_FLOW.md)，對照上一次發布的測試紀錄，再驗證本次修改。

給改教練模型的人或 AI（例如 ChatGPT）照著做。改的是 `public/models/luna-v2.glb`（Luna），也適用 `public/coaches/` 裡的其他教練。
怎樣算合格的規則在 [COACH_GLB_OK.md](COACH_GLB_OK.md)；這份只寫**步驟**。每一步都要做，順序不能換。

眼部建模案例見 [Luna 的眼球、角膜與三視角檢查](LUNA_OPAL.md)。原型與正式製作順序的差異列在該文末尾。

## 0. 準備

```bash
git clone https://github.com/WangChengYeh/Yoga2 && cd Yoga2
git fetch origin main
git switch -c <claude 或 codex>/<這次改什麼> origin/main
npm ci                                       # 會裝 jpeg-js：慢的檢查要用它解貼圖
python3 -m pip install numpy scipy Pillow opencv-python matplotlib jpeglib
```

要有 Chrome（出圖檢查用）。找不到時設 `CHROMIUM_BIN=<Chrome 的路徑>`。

## 1. 用程式改，能重做

- 改模型的程式放在 `tools/coach-glb/<這次的資料夾>/`。附一份 `README.md`，寫每一步做什麼、用什麼參數。
- 從**上一版的檔案**開始做：上一版的指紋是 `public/models/luna-source.json` 裡的 `output_sha256`。
- **跑兩次，兩次的 SHA-256 要一樣**（`shasum -a 256 out.glb`）。不一樣就是程式裡有亂數或時間，要先修好。
- 不能動的部分：骨架、morph target（`mouthOpen`、`mouthClosed`）、材質數量。要改這些，先問人。

## 2. 製作順序：嘴唇片一定是最後一步

`luna-source.json` 的 `build` 欄位，就是從原始檔做出 App 裡這份檔案的完整步驟，用 ` && ` 串起來。規則（#1534）：

1. 會畫皮膚或衣服的步驟（`glb_edit.py`、`recolour.py`、你新加的步驟）都放在 `seam_paint.py` **之前**。
2. 接著是 `seam_paint.py`（補貼圖接縫）→ `weld_seam.py`（頭和身體在下巴接起來）→ `lip_patch.py`（嘴唇片）**最後**。
3. 從已經上線的檔案改，要先拿掉舊的嘴唇片，再照上面的順序補回來。順序：拿掉舊的嘴唇片 → 改身體或臉 → 補接縫 → 接下巴 → 嘴唇片。只調顏色、不動形狀的不用拿掉嘴唇片，例子是 `tools/coach-glb/luna_light_2371/README.md`；動到輪廓的例子是 `tools/coach-glb/luna_arc_2371/README.md`。

`seam_paint.py` 遇到已經有嘴唇片的檔案會拒絕；`lip_patch.py` 不能重跑兩次。所以順序錯了沒辦法事後補救，只能重做。

## 3. 寫紀錄

改 `public/models/luna-source.json`：

- `output_sha256`、`output_bytes`：新檔的指紋和大小。
- `build`：把你的步驟插進第 2 步說的位置。
- `modifications` 最後加一條：日期、人說的原話、改了什麼（附改前改後的數字）、用哪支程式做的。

已上線的 Luna 如有分段製作，保留原有的 `build` 和每段的來源指紋。依序在 `mira_finish`、`aurora_finish`、`petal_finish`、`willow_finish` 後接上新步驟，記下輸入指紋和能重做的指令。不要把需要上一版特定網格的步驟拿到原始模型上執行。

`tools/coach-glb/README.md` 的「哪個資料夾是現在的」加一列，原來那一列改成「歷史」。

接著跑：

```bash
node scripts/sync-pages.mjs     # 網頁用檔案指紋載入 Luna；不跑，手機會留著舊的 Luna（#761）
node scripts/luna-frame.mjs     # 重新取得構圖用的外框頂點
node scripts/luna-bend.mjs      # 彎腿的形狀（#2949）。臀和腿的頂點改了，src/coach/lesson/luna-bend.js 的 PRINT 也要換，不然彎腿的形狀不會套上
npm run build && node scripts/coach-picture.mjs luna
node scripts/coach/reference.mjs      # Cosplay 館「存參考圖」的那張（#2436）；不跑，玩家拿到舊的 Luna，tests/my-outfit.test.js 也不會過
```

用 `shasum -a 256 public/models/luna-v2.glb public/coaches/luna.webp` 核對新模型和縮圖，更新 `tests/coach-picture.test.js` 的 Luna 指紋（各取前 16 碼）。

## 4. 衣服顏色有改的話

- **作者標示**：上衣是 punkduck 的作品（CC BY 3.0），改了顏色要照實寫。要改兩個地方：`src/index.html` 的「關於與授權」，和 `THIRD_PARTY_ASSETS.md`。測試 `tests/credits.test.js` 會比對這兩處。
- **表演裡的第二個人**換衣服顏色，是靠顏色認出上衣、短褲和頭髮。在新貼圖上量出上衣的色相、飽和度和亮度範圍，確認在 `src/show-kit/twin.js` 的 `LIMITS` 和 `scripts/pose-sheet.mjs` 的布料範圍裡面；不在就補進去，並在 `tests/twin-colours.test.js` 加一行新顏色。

## 5. 跑檢查（全部要過）

**Luna 照 [GLB_TESTS.md](GLB_TESTS.md) 跑一個指令就好**：`node scripts/luna-check.mjs`。它會跑下面第 1 到 4 項、第 7、8、10、11 項，出第 5、6 項的圖，再加嘴唇、牙齒、站姿和改前改後的比對，標準都寫在那一頁。

**所有內建教練的 GLB 都由 ChatGPT 自行驗證並直接合併，無須 Claude 或人工審查**（ChengYeh 2026-12-31：「Checker 你寫，ChatGPT 跑過就merge」）：即使只換貼圖也要跑完整模型檢查。模型、紀錄、檢查和看圖都由 ChatGPT 做，全部過了就按自動合併，Claude 不再重跑。環境跑不了的那一項，由 Agent 3 補跑。GitHub 的必要檢查照樣要過。第 8 項沒過、但比線上好的，照下面「比線上好就合併」。

下表說明每一項在查什麼。大肥魚、阿中、阿橘等其他教練照表逐項跑適用的檢查，並完成 issue 指定的驗收。使用該教練的 GLB、參考圖和量測程式，列明 Luna 專用項目及不適用原因。

| # | 指令 | 查什麼 | 過的條件 |
|---|---|---|---|
| 1 | `node scripts/glb-ok.mjs public/models/luna-v2.glb` | [COACH_GLB_OK.md](COACH_GLB_OK.md) 的每條規則：檔案大小、三角面數、身材、手臂、腿、頭、衣服 | 最後一行是 `the coach's GLB is OK`（沒過會寫幾條沒過） |
| 2 | `npm run check` | 單元測試：紀錄和指紋、嘴唇片最後、接縫、手臂、骨架、每個姿勢、作者標示、換色 | `# fail 0` |
| 3 | `npm run test:slow` | 要解貼圖的檢查：上衣背後是挖背、上衣下緣、身體不穿進地墊 | `# fail 0`；`# skipped` 最多 1，而且只能是 `outfit-reader`（要 Mac 和 Blender，Agent 3 會補跑）。跳過別的就是沒裝好 jpeg-js，回第 0 步 |
| 4 | `npm run build && npm run test:pose-sheet` | 58 個姿勢；第二個人的上衣、短褲、頭髮有沒有換對顏色 | 最後每一行都是 `ok` |
| 5 | `npm run coach -- public/models/luna-v2.glb` | 產生六張確認照 `test-results/coach/luna-v2/confirm.jpg` | 正面全身、背面全身、特寫正面、側面、45 度、背面都看過 |
| 6 | `npm run build && npm run test:pose-review` | 每個動作從手機、正面、斜前、側面、背面拍，對照參考姿勢 | 看過 `test-results/pose-sheet/all-*.png`：沒有破面、摺痕、穿模（肩膀、腋下、舉手、膝蓋特別看） |
| 7 | `node scripts/coach-outline.mjs --record --pictures <45°.png>,<側面.png>` | 臉的輪廓：正面、35°、45°、側面，左右兩邊，閉嘴和微笑。眉毛到臉頰的凹點要在眼睛的高度、只有一個、平滑（45°）；下唇到下巴沒有折角；每個角度比上一版移了幾毫米 | 最後兩行是 `the outline is OK` 和 `recorded in …`；看過 `test-results/coach-outline/outline.svg`（灰線是上一版，藍線是新版，紅圈是折角） |
| 8 | `node tools/coach-glb/render_views.mjs public/models/luna-v2.glb views --smile`，再跑 `python3 tools/coach-glb/compare_views.py views --pic-front <正面.png> --pic45 <45°.png> --pic90 <側面.png> --record`（圖裡沒有笑就不加 `--smile`） | **跟三張 AI 參考圖比整個頭，每一次都做，沒有例外**：下巴、頭頂和髮髻、後腦、正面的臉頰和下顎，差幾毫米 | 沒有 `FAIL`；看過 `compare-front.png`、`compare-45.png`、`compare-side.png`（紅線是參考圖，藍線是模型）；**用眼睛看過整個頭**，寫進 `luna-looked.json` |
| 9 | `python3 tools/coach-glb/face_depth.py public/models/luna-v2.glb --before <上一版.glb> --out face-depth`（目前只有 Luna） | **臉的深度，每次換模型都量**：正面的深度圖，和眼睛、鼻子底下、上嘴唇、嘴巴四個高度從頭頂往下看的曲線；一般人臉、上一版、這一版放在一起 | 圖沒有及格的數字（及格的數字在第 1 項的「臉的深度」）；看過 `face-depth-map.png` 和 `face-depth-cuts.png`，把印出來的表和看到的寫進 PR |
| 10 | `node scripts/real-body.mjs public/models/luna-v2.glb --write` | **每個部位跟真人比**（[REAL_BODY.md](REAL_BODY.md)）：脖子、肩膀、手臂、背、手肘、手腕、手、腰、臀、大腿、膝蓋、小腿、腳踝、腳跟、腳長，各列量到的、真人建議值和差多少 | 「沒過 0」。程式說哪一項修好了，就把 `WAITING` 的那一行拿掉；`docs/REAL_BODY.md` 的新表格放進同一個 PR。第 1、2 項也會擋沒過的 |
| 11 | `node scripts/bent-body.mjs public/models/luna-v2.glb --write` | **腿和臀部的外形跟真人比**，站著和每個動作停留的時候（[REAL_BODY.md](REAL_BODY.md)）：小腿肚、膝蓋骨下緣、膝蓋和臀部彎起來最尖的地方、大腿根內側的鼓、外側的凹、膝蓋內側。超出範圍的會寫是模型還是程式造成的 | 「沒過 0」。**新的 GLB 沒有「等修」這回事**：`BENT_WAITING` 只給現在這個檔案用，剩下的項目要一起修好才能換。修好的把那一行拿掉；新表格放進同一個 PR。**也不能比現在的 Luna 明顯變差**，就算還在真人的範圍裡（第 1 項也會擋）；`tests/helpers/luna-now.json` 跟著 `--write` 更新，放進同一個 PR |

第 9 項看的是輪廓看不到的地方（ChengYeh 2026-12-25：「我觉得这个分析很好，把它做成标准的方法」）：三個角度的輪廓都對，臉頰還是可能太平，到兩側才突然折過去，像方盒子。

- 表裡的「往後退」：離中線 3 公分到 5 公分，臉頰往後幾毫米，左右平均。越小越平。「眼頭凹點」：眼頭比眼睛前面深幾毫米。
- 曲線以離中線 3 公分的地方對齊，所以比的是彎法，不是整張臉前後的位置。
- 一般人臉是 MediaPipe 的 `canonical_face_model.obj`，照兩眼的距離縮放。它只有 468 點，眼睛附近更少：用來看方向，不是要照著做。
- 兩版都用 App 靜止時的閉嘴表情（`mouthOpen=0`、`mouthClosed=1`），包括分開的下半臉與唇片。直接拿原始頂點會量到露齒笑。#2421 重新量測了兩版 Luna。從 #2348（`6ae2cfa8`）到 `cdc17c3e`，嘴巴高度的後退量由 9.3 增至 15.6 毫米。見[深度圖](images/face-depth-map.png)、[四個高度的曲線](images/face-depth-cuts.png)、[指紋、嘴形和數值](images/face-depth.json)。
- 高度、中線和網格編號是照 Luna 定的。阿中和阿橘要先定他們自己的，現在會直接拒絕。

換 Luna 前也檢查嘴巴和下巴（#2421）。第 1 項的側光檢查包含嘴唇到下巴的網格。下巴底下屬於身體的皮由 `chin-light` 量（#2924）。下列兩支程式和側光檢查都量閉嘴及說話時的五個嘴形（張嘴權重 0 到 0.8，閉嘴權重隨之從 0.8 到 0.6）。唇片突出臉部 **0.3 毫米以上**、牙齒缺失、閉嘴露齒或說話時完全看不到牙齒都不過。

```bash
python3 tools/coach-glb/luna_chin_2230/lip_cover.py public/models/luna-v2.glb
python3 tools/coach-glb/teeth_rays.py public/models/luna-v2.glb
```

**改前、改後一定要比**（每一版都用同一支，不用為這一版另寫 `verify`）：

```bash
git show origin/main:public/models/luna-v2.glb > before.glb
python3 tools/coach-glb/same_but.py before.glb public/models/luna-v2.glb                      # 只改臉
python3 tools/coach-glb/same_but.py before.glb public/models/luna-v2.glb --may 'mouthClosed POSITION' --may 'COLOR_0'   # 改別的：把打算改的寫出來
```

沒寫出來的改變就不過。皮膚有沒有翻面、脖子的接縫有沒有變大，在九種嘴形都看（靜止、閉嘴、說話）。骨架、權重、三角面、翻面和脖子的接縫不能用 `--may` 放行。寫了卻沒有改到，也不過。各資料夾裡的 `verify_*.py` 是那一步當時用的，綁著當時的 Luna。

**站姿的圖只用這一支畫，ChatGPT 和 Claude 都一樣**，兩張圖才只差在 GLB：

```bash
node scripts/coach/stand.mjs before.glb public/models/luna-v2.glb stand      # 正面、45°、右側、左側、背面；stand/sheet.png 是並排的對照圖；加 --plain 不畫檢查線
```

它用 App 自己的站姿（`src/coach/lesson/rig.js`）：人站直，手臂垂下時沿著後背（`ARM_HANG`），改前和改後都一樣。不要在 GLB 或別的程式裡自己轉手臂。

**側面圖一定帶檢查線**：紅線從腳踝垂直往上，藍線是後背的邊，旁邊寫兩個數字。超出範圍時圖上寫「超出」，程式以失敗結束，要先修好。

| 量什麼 | 範圍 | 為什麼 |
|---|---|---|
| 前傾：腳踝到肩膀的線往前幾度 | 1 到 3 度 | 真人女性站著 2.5 ± 1.3 度，男性 2.6 ± 1.1（[POSE_REVIEW.md](POSE_REVIEW.md)「站姿的重心」） |
| 手臂離後背：手肘上方，手臂後緣在後背前面幾公分（負的是在後面） | −1 到 1 公分，左右都要；阿中和阿橘只列出來 | 從側面看，手臂後緣和後背貼齊 |

用 `refit.py` 收唇片時，把這一步前後的兩個檔案交給同目錄的 `verify_refit.py`。改檢查程式後跑 `node --test tests/face-light.test.js` 和 `npm run test:luna-tools`，會用暫存副本故意破壞各部位，確認能擋下來。

第 7 項會把量到的輪廓寫進 `tools/coach-glb/luna-outline.json`，和模型放在同一個 PR。`npm run check` 會重新量 PR 裡的模型：沒有紀錄、紀錄是別的檔案、量到的不一樣、凹點不在眼睛、有折角，或臉改了卻沒附參考圖，就不過。

**參考圖和模型放在同一個 PR**：照著做的三張 AI 生圖（正面、45°、側面）放在 `tools/coach-glb/<這次的資料夾>/`，第 8 項就用這三張圖算。repo 是公開的，只放 AI 生的圖，不放真人的照片。**臉沒有改也要附**，用上一次那三張就可以。圖要看得到整個頭（含髮髻）和肩膀，背景單色，而且和衣服、皮膚的顏色差得夠多。
第 1–4 項和第 7 項的凹點、折角、參考圖有沒有附，由程式判定。第 7 項「移了幾毫米」和側面（90°）的凹點只列出來，不判定；側面的凹點是鼻樑，在眼睛上面約 11 毫米。第 8 項要用讀臉的程式，GitHub 不會算；ChatGPT 算好，把 `tools/coach-glb/luna-match.json` 放進同一個 PR。`npm run check`（`tests/face-match.test.js`）會看這份紀錄是不是這個模型的、有沒有過：**沒有數字、或沒過，就不能合併**。

**數字過了還要用眼睛看**（ChengYeh 2026-12-25：「我们不是有讲要 AI 去直接看影像吗？」）：ChatGPT 看正面、45° 和側面的並排圖（參考圖、模型、兩條輪廓），再看 App 在手機尺寸的實際畫面，把下巴、臉型、眼睛、鼻子、嘴巴、頭髮、手機畫面各看到什麼寫進 `tools/coach-glb/luna-looked.json`，像不像寫在 `ok`。沒看就寫「沒看過」，那就不算過，`npm run check` 會擋。

第 8 項的上限（`tools/coach-glb/match-limits.json`），平均／十分之九的點。現在線上的 Luna 量到多少，看 `tools/coach-glb/luna-match.json`（這裡不抄，抄了會過期）：

| 量哪裡 | 上限（毫米） | 程式自己的誤差 |
|---|---|---|
| 45°：嘴巴以下到下巴 | 1.0／2.0 | 0.3／0.5 |
| 側面：嘴巴以下到下巴 | 1.0／2.0 | 0.4／0.6 |
| 45°：下巴底下 | 1.8／3.0 | 0.4／0.5 |
| 側面：下巴底下 | 1.8／3.0 | 0.8／1.2 |
| 側面：頭頂和髮髻 | 3.5／6.0 | 2.4／4.0 |
| 側面：後腦 | 3.5／6.0 | 2.5／3.1 |
| 正面：頭頂 | 3.5／6.0 | 0.7／1.0 |
| 正面：臉頰 | 2.0／3.5 | 1.3／2.4 |
| 正面：下顎和下巴 | 2.0／3.5 | 0.2／0.4 |
| 正面：下巴最尖的轉角（8 毫米內轉幾度） | 18° | 參考圖 13° |

- 程式自己的誤差：拿模型自己的圖，縮小、轉 3 到 4 度，再當成參考圖去量。
- **比線上好就合併**（ChengYeh 2026-12-26：「新的GLB有變好, 就要merge」）：跟線上那位並排看正面、45 度、側面，再從胸口高度、離臉不到一公尺往上看，整體比較好就合併，不必每一項都過。只有比線上差，或模型壞掉（glb-ok 不過、破圖、表情或骨架壞掉）才不合。沒過的照實寫成已知問題（PR、issue、`luna-looked.json` 的 `ok` 寫 false），下一版修；不為了讓它過而放寬上限（要改檢查，照 [GLB_TESTS.md](GLB_TESTS.md)「檢查程式歸誰」）。
- `tests/face-match.test.js` 的 `BEFORE` 只放行一個沒過的檔案；新版只有這一項沒全過，但比線上好、也沒有壞掉，ChatGPT 就把這一格換成新的檔案，照樣合併，不用先問，做完跟 ChengYeh 說一聲（ChengYeh 2026-12-26：「以後的新版，只要比線上好、沒有壞掉，直接照這樣做，不用再問，做完說一聲」）。比線上差或壞掉的，不放進這一格。
- 參考圖會放在最有利於模型的位置再量（整條臉的輪廓都拿來對齊），所以量到的差別只會少算，不會多算。
- 量不準的地方：同兩張 AI 圖縮小或轉幾度再量，平均會差到 0.3 毫米。AI 圖沒有標角度，程式自己找最接近的；側面差幾度，輪廓差很少，所以側面的角度只是大概。脖子不量（頭抬高或低下就會變，參考圖的衣服和背景也太接近）。45° 的頭頂和後腦只印出來：近距離的圖後面會變小，現在這張 45° 圖的臉像轉了 42°，後腦卻只像轉了 30°，和同一人的側面圖對不起來。額頭到臉頰、眼、眉、鼻、嘴也只印出來，不判定，要自己看圖。
- 正面的數字是用 #2242 附的正面圖 `ai-front.png` 量的。模型的下巴邊緣從立體深度找：讀臉的程式會把方下巴畫成圓的，不能用它讀模型；參考圖上的點則貼著真的下顎線。轉角的誤差只有同一張圖不同大小和角度的對照，沒有第三個人可以比。下巴和脖子的明暗量不到，要用眼睛看。
- 目前只有 Luna 有這一項；阿中和阿橘沒有 45° 和側面的參考圖。

檢查第 4 項的頭髮、額前碎髮和摔角對手畫面都要有實際取樣。第 5–9 項要自己看圖，在 PR 裡逐項記錄看到的結果。

放大「特寫背面」，再對照 `sheet.jpg` 和側面。完整看見後腦勺、髮髻和後頸後，分三處看：

1. 從左右耳後沿髮絲看到髮髻，檢查中間接縫、木紋結和菱形重複。
2. 看後頸髮際線是否有自然的高低和短髮，留意齊切、方塊與鋸齒。
3. 從髮際線往下看脖子，記下有沒有淡黃邊、斷色或暗線。

再放大額前髮絲，對照摔角對手的金髮，檢查偏灰和漏染的棕色塊。

## 6. 沒過怎麼辦

- **不能改門檻，也不能改測試**讓它過。
- 停下來，在 PR 寫：哪一項、量到多少、門檻多少、差多少，還有你認為的原因。
- 沒過就不合併。照著改好再跑一次；GitHub 的檢查沒過，也在同一個 PR 修。
- 同一項在 main 上也沒過的話，附上在 main 上跑的結果，證明不是這次造成的。

## 7. 開 PR

- 提交後、開 PR 前再跑 `git fetch origin main`，用 `git merge-base --is-ancestor origin/main HEAD` 確認含最新的 main。若落後就更新分支，確認來源模型指紋，依新版重做受影響的輸出和檢查。從本次新分支另開 PR 到 `main`，不要沿用舊 PR；舊的還開著就關掉，同一題只留一個。
- 把 `public/models/luna-v2.glb`、`public/models/luna-source.json`、`index.html`、`public/coaches/luna.webp` 四個檔案直接放在**同一個 PR**，不可用 `.patch` 代替或另送。一起提交有變化的構圖資料、重建程式、相關文件和測試。
- PR 內附上 `confirm.jpg` 六張照片和下列紀錄。
- 以下範本以 Luna 為例，其他教練填寫各自的檔案和驗收數據。模型 PR 通過後依 [GLB Release Flow](GLB_RELEASE_FLOW.md) 直接合併。

```
新檔 SHA-256：… （跑兩次相同）
改了什麼：…（改前 → 改後的數字）
1 glb-ok：檔案位元組、三角面數及各自上限，全部檢查結果
2 npm run check：pass N / fail 0
3 npm run test:slow：pass N / fail 0 / skipped 0（沒有 Mac 和 Blender 是 1：outfit-reader）
4 pose-sheet：姿勢數、髮色抽樣數、漏染比例、畫面結果
5 confirm.jpg：六張都看過。後腦髮流…，後頸髮際線…，膚色邊…，額前髮色…
6 pose-review：已看，肩膀/腋下/舉手/膝蓋 …
7 coach-outline：45° 的凹點離眼睛 … mm，最大折角 …°（哪個角度），比上一版最多移 … mm；outline.svg 已看；參考圖兩張已附
8 和參考圖比：正面 頭頂 …、臉頰 …、下顎 … mm、下巴轉角 …°；45° 嘴下到下巴 …、下巴底下 … mm；側面 嘴下到下巴 …、下巴底下 …、頭頂 …、後腦 … mm；三張參考圖已附；用眼睛看：下巴 …，臉型 …，眼睛 …，鼻子 …，嘴巴 …，頭髮 …，手機畫面 …
9 臉的深度（一般人臉／上一版／這一版）：往後退 鼻子底下 …、上嘴唇 …、嘴巴 … mm；眼頭凹點 … mm；兩張圖已看：…
```

- **不要**放人或貓的真實照片。

第 5 節全部過了就按自動合併，不用等人點頭（做法在 [GLB_TESTS.md](GLB_TESTS.md) 第五節）；合併後把前後對照圖給人看。合併到 `main`，網頁馬上就換成新的；App 跟著下一次發版換。之後由 Agent 1 在 iPhone 模擬器、Agent 2 在 Android 手機上看肩膀、腋下和舉手（分工見 [RULES.md](RULES.md)）。

工作怎麼交接（內文第一行「球在：…」、有問題問誰）見 [RULES.md](RULES.md) 第 20 條。
