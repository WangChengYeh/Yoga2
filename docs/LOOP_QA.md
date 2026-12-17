# 閉環檢查（avatar → 相機畫面 → MediaPipe → 判斷）

> 2026-12-10（v0.12.3）：學員 avatar 已移除，閉環檢查只量教練（MediaPipe 判斷、提示、點位誤差）。下方表格是 2026-12-09 的紀錄，已拿掉學員那幾列和欄位。

不需要真人與相機。avatar 跑完三段課程（站姿上舉、左右側伸、展臂開胸），每 0.5 秒畫一張畫面，交給真的 MediaPipe Pose Landmarker，再用正式的 `evaluatePose` 判斷。avatar 就是教練，所以理想結果是：停留姿勢全部判成「接近目標」、教練不被糾正。

## 怎麼跑

```bash
npm run build
node scripts/prepare-loop-qa.mjs
node scripts/prepare-pose-models.mjs   # full、heavy 兩組才需要
node scripts/run-loop-qa.mjs --cases tests/loop-qa/cases.json
```

- case 在 [`tests/loop-qa/cases.json`](../tests/loop-qa/cases.json)：avatar、姿勢模型（lite／full／heavy）、鏡頭角度、高度、距離、橫拍。
- 結果在 `test-results/loop-qa/`：每個 case 的 `result.json`（每個時間點的判斷、量到的角度、點距、骨頭差）和停留姿勢的圖，總表 `SUMMARY.md`。
- `local:NAME` 的 case 用本機的 GLB（環境變數 `YOGA_LOOP_<NAME>`），不在 repo 裡；沒設就跳過。這些 avatar 的貼圖來自真人照片，不上傳 GLB 和圖，只記數字。
- 只跑一個：`--only luna`；自己的 GLB：`--coach path.glb`。

## 結果（v0.18.5 加修正，2026-12-17）

這個檢查從 2026-12-10 拿掉學員後自己壞了（頁面讀不起來），2026-12-17 才發現並修好；現在 `tests/script-pages.test.js` 每個 PR 都看它讀不讀得起來，頁面一出錯就停。修好後第一次跑就找到：左右側伸時教練自己 0/16 被判對（issue 831：要求 28.6 度，她看起來是 16 度）。

- **停留姿勢判對**：教練停留時被判「接近目標」的次數／停留的次數。即時（realtime）那幾列少的幾次，是剛停下來、還在確認動作的半秒。
- **教練被糾正**：教練自己被說的毛病（應該沒有）。
- **avatar 點 vs MediaPipe 點**：avatar 骨頭算出的點和 MediaPipe 找到的點，平均差多少（佔畫面高度 %）。
- 用顯示卡跑快很多：`YOGA2_GPU=1`，一個 case 約 7 秒（不用的話 10 分鐘以上）。

| case | group | held poses matched (each lesson in order) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) |
|---|---|---|---|---|---|
| luna | avatar | 8/8 · 16/16 · 16/16 | — | 0/139 | 1.1% (worst R ankle 1.8%) |
| luna-yaw15 | camera | 8/8 · 16/16 · 16/16 | — | 0/139 | 1.1% (worst L hip 1.9%) |
| luna-yaw30 | camera | 8/8 · 15/16 · 16/16 | side: right-arm-elevation | 0/139 | 1% (worst L hip 1.8%) |
| luna-floor | camera | 8/8 · 16/16 · 16/16 | — | 0/139 | 1.3% (worst L heel 2.8%) |
| luna-far | camera | 8/8 · 16/16 · 16/16 | — | 0/139 | 0.7% (worst L heel 1.3%) |
| luna-landscape | camera | 8/8 · 16/16 · 16/16 | — | 0/139 | 1.1% (worst R shoulder 1.8%) |
| luna-realtime-1x | speed | 53/60 · 106/120 · 113/120 | — | 0/1023 | 1.1% (worst R ankle 1.8%) |
| luna-realtime-slow2x | speed | 113/120 · 226/240 · 233/240 | — | 0/2043 | 1.1% (worst R ankle 1.8%) |
| luna-realtime-slow4x | speed | 233/240 · 466/480 · 473/480 | — | 0/4083 | 1.1% (worst R ankle 1.8%) |
| luna-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst R ankle 1.9%) |
| luna-course2-realtime-1x | course2 | 113/120 · 136/150 · 143/150 | — | 0/963 | 1.1% (worst R ankle 1.9%) |
| luna-course2-yaw15 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1% (worst L hip 1.8%) |
| luna-course2-far | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.7% (worst R ankle 1.2%) |
| luna-course2-landscape | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1% (worst L hip 1.6%) |
| luna-course2-oldphone | course2 | 60/64 · 72/80 · 76/80 | — | 0/515 | 1% (worst R ankle 1.9%) |

## 慢動作

`luna-realtime-*`：課程照真的時間播放，手機相機每秒 15 張，用 app 裡的 `PoseEvaluationEngine` 判斷（要連續 3 張、0.45 秒一樣才算數）。

- 速度只改變停留時「確認中」佔的比例：每次停留開頭固定約 7 張（0.45 秒）還在確認，1× 佔上舉停留的 12%，慢 2× 佔 6%，慢 4× 佔 3%。
- 這個測試直接設定課程時間；畫面上的「慢 2×、慢 4×」按鈕和語音「慢一點」由單元測試檢查。

## 基本課程二（仙人掌手臂、左右單手上舉、星星式，v0.11.1）

`?course=basic2`。三個動作都是站姿、正面、手腳離開身體，用小模型（lite）。停留時間：仙人掌 8 秒、單手上舉左右各 5 秒、星星式 10 秒。

| case | group | held poses matched (each lesson in order) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) |
|---|---|---|---|---|---|
| luna-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 2%) |
| chatgpt-avatar-001-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.9% (worst R ankle 1.6%) |
| gemini-avatar-001-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.8% (worst R ankle 1.8%) |
| luna-course2-realtime-1x | course2 | 113/120 · 136/150 · 143/150 | — | 0/963 | 1.1% (worst L heel 2%) |
| luna-course2-yaw15 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 2.3%) |
| luna-course2-far | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.7% (worst L heel 1.3%) |
| luna-course2-landscape | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 1.9%) |
| luna-course2-oldphone | course2 | 60/64 · 72/80 · 76/80 | — | 0/515 | 1.1% (worst L heel 2.2%) |

- 四個 avatar（兩個 CC0、兩個本機私人 avatar）、鏡頭斜 15°、拉遠、橫拍：停留時全部判對，教練沒有被糾正。
- 照真的時間 1× 播放：少掉的都是每次停留開頭約 0.45 秒的「確認中」。
- 舊手機（luna-course2-oldphone）：相機每秒只有 8 張、畫面 360×480，一樣全部判對，少掉的也只是「確認中」。
- 判斷：仙人掌看兩邊手肘接近直角（差 30° 內）；單手上舉看舉起的手夠高（目標 166°，高於約 126° 就算）、另一手放下；星星式看兩腳踝距離至少是肩寬的 1.3 倍（教練約 2 倍，雙腳併攏約 0.8 倍）。

綠線：MediaPipe 找到的點；橘點：從 avatar 骨頭算出的同一套點。由左到右：仙人掌、舉左手、舉右手、星星式。

Luna（CC0）

![Luna 基本課程二](images/loop-qa/luna-course2.jpg)

## 分數和實際的差異（v0.18.22，issue 903）

`YOGA2_GPU=1 node scripts/score-check.mjs`（先 `npm run build`）：教練的模型當學員，每個停留的姿勢都照做、做到四分之三、一半、四分之一、完全不做、左右相反，真的 MediaPipe 看畫面、真的 `poseScores` 給分；旁邊列出骨架上差最多的部位差幾度。`--yaw`、`--camh` 換手機位置，`--coach ./coaches/man.glb` 換身材。改分數的算法前後都要跑一次。

「像教練」0～9，修正前 → 修正後：

| 動作 | 照做 | 做到 3/4 | 一半 | 1/4 | 站著不動 | 左右相反 |
|---|---|---|---|---|---|---|
| 站姿上舉 | 9 → **9** | 6 → **6** | 5 → **3** | 5 → **1** | 5 → **1** | 9 → **9** |
| 左右側伸（右） | 8 → **9** | 6 → **6** | 5 → **3** | 5 → **1** | 4 → **0** | 6 → **4** |
| 展臂 | 9 → **9** | 8 → **7** | 7 → **5** | 5 → **3** | 5 → **1** | 9 → **9** |
| 單手上舉（左） | 9 → **9** | 7 → **7** | 7 → **4** | 7 → **2** | 7 → **2** | 5 → **1** |
| 向前馬步（右） | 9 → **9** | 9 → **9** | 8 → **7** | 8 → **4** | 8 → **3** | 9 → **2** |
| 手後背接觸（右） | 5 → **8** | 4 → **7** | 3 → **5** | 3 → **2** | 3 → **1** | 2 → **3** |
| 深度前彎 | 9 → **9** | 6 → **6** | 3 → **4** | 0 → **2** | 0 → **0** | 9 → **9** |
| 站姿扭轉 | 6 → **9** | 5 → **9** | 6 → **7** | 6 → **3** | 6 → **1** | 5 → **1** |
| 深蹲 | 8 → **9** | 0 → **7** | 0 → **5** | 0 → **3** | 0 → **0** | 8 → **9** |
| 戰士一式 | 8 → **8** | 6 → **6** | 5 → **3** | 5 → **1** | 5 → **1** | 8 → **5** |

左右對稱的動作（上舉、展臂、前彎、深蹲）左右相反就是同一個動作，所以一樣高分。學員慢半拍跟著做，平均 8.7，和修正前一樣。

還不準的：手機很低或偏 20 度時，戰士一式照做只有 5～6 分，手後背接觸其中一邊 5 分。真人在真的手機上還沒量過。

## 看到的

1. **兩套點對得上。** avatar 骨頭算出的 17 點和 MediaPipe 的點平均差 0.7%～1.3% 的畫面高度，最差的是腳跟、腳踝、髖（約 2%）。
2. **側伸的目標是她看起來的角度。** 她整條脊椎一起彎，胸口斜 28.6 度，肩膀對骨盆看起來是 16 度；16 到 28.6 度都算對（`pose-evaluation.js` 的 `TRUNK_SHOWN`）。
3. **鏡頭斜 30 度**：側伸 16 次有 1 次手臂高度被提醒，其他都對。

## 圖

綠線：MediaPipe 找到的點；橘點：從 avatar 骨頭算出的同一套點。由左到右：站姿、上舉停留、右側伸、左側伸、展臂。

Luna（CC0）

![Luna](images/loop-qa/luna.jpg)
