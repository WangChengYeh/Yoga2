# 閉環檢查（avatar → 相機畫面 → MediaPipe → 判斷）

> 2026-12-10（v0.12.3）：學員 avatar 已移除，閉環檢查現在只量教練（MediaPipe 判斷、提示、點位誤差）。下方表格是之前的紀錄，所以還有學員欄位與 `--student`。

不需要真人與相機。avatar 跑完三段課程（站姿上舉、左右側伸、展臂開胸），每 0.5 秒畫一張畫面，交給真的 MediaPipe Pose Landmarker，再用正式的 `evaluatePose` 判斷、`createStudentRetarget` 帶動學員 avatar。avatar 就是教練，所以理想結果是：停留姿勢全部判成「接近目標」、學員和教練骨頭方向一樣。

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

## 結果（Tasks Vision 1.3.0，2026-12-09）

每個 case 139 個時間點。欄位：
- **停留姿勢判對**：教練停留時被判「接近目標」的次數／停留的次數。
- **教練被糾正**：教練自己被說的毛病（應該沒有）。
- **avatar 點 vs MediaPipe 點**：avatar 骨頭算出的 17 點和 MediaPipe 找到的點，平均差多少（佔畫面高度 %）。
- **學員 vs 教練**：學員 avatar 跟著 MediaPipe 動以後，手臂、腿、脊椎骨頭方向和教練差幾度。

| case | group | held poses matched (reach · side · open) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) | student arms vs coach | student legs vs coach | student spine vs coach |
|---|---|---|---|---|---|---|---|---|
| luna | avatar | 8/8 · 8/16 · 16/16 | side: arm-asymmetry | 0/139 | 1.3% (worst L heel 2.1%) | 27.6° | 10° | 5.7° |
| student-v1 | avatar | 8/8 · 8/16 · 16/16 | side: left-arm-elevation | 0/139 | 1.3% (worst nose 2.6%) | 24.6° | 11.7° | 6.9° |
| chatgpt-avatar-001 | avatar | 8/8 · 8/16 · 16/16 | side: arm-asymmetry | 0/139 | 1% (worst R ankle 1.7%) | 21.8° | 13.5° | 4.8° |
| gemini-avatar-001 | avatar | 8/8 · 16/16 · 16/16 | — | 0/139 | 0.9% (worst R ankle 1.9%) | 25.1° | 12.3° | 3.3° |
| luna-full | model | 8/8 · 8/16 · 16/16 | side: arm-asymmetry | 0/139 | 1.1% (worst L toe 1.9%) | 25.8° | 9.9° | 9.2° |
| luna-heavy | model | 8/8 · 8/16 · 16/16 | side: arm-asymmetry | 0/139 | 1% (worst R heel 1.6%) | 21.6° | 11.2° | 5.3° |
| luna-yaw15 | camera | 8/8 · 8/16 · 16/16 | side: arm-asymmetry, torso-direction | 0/139 | 1.3% (worst R shoulder 2.2%) | 26.4° | 9.6° | 5° |
| luna-yaw30 | camera | 8/8 · 8/16 · 0/16 | side: arm-asymmetry, torso-direction; open: right-arm-elevation, arm-asymmetry | 0/139 | 1.3% (worst R shoulder 2.4%) | 23.8° | 9.7° | 4.5° |
| luna-floor | camera | 8/8 · 8/16 · 16/16 | side: right-arm-elevation, arm-asymmetry | 0/139 | 1.2% (worst L heel 2.4%) | 31.7° | 7.2° | 3.7° |
| luna-far | camera | 8/8 · 16/16 · 16/16 | — | 0/139 | 0.7% (worst L heel 1.4%) | 28.9° | 8.8° | 5.5° |
| luna-landscape | camera | 8/8 · 8/16 · 16/16 | side: arm-asymmetry | 0/139 | 1.2% (worst L heel 2.1%) | 30.4° | 9.5° | 4.9° |

## 慢動作（1×、慢 2×、慢 4×，2026-12-09）

課程照真的時間播放，手機相機每秒 15 張，學員 avatar 每秒更新 30 次，用 app 裡的 `PoseEvaluationEngine` 判斷（要連續 3 張、0.45 秒一樣才算數）。

| case | group | held poses matched (reach · side · open) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) | student arms vs coach | student legs vs coach | student spine vs coach |
|---|---|---|---|---|---|---|---|---|
| luna-realtime-1x | speed | 53/60 · 53/120 · 113/120 | side: arm-asymmetry | 0/1023 | 1.3% (worst R shoulder 2.1%) | 28° | 10° | 5.7° |
| luna-realtime-slow2x | speed | 113/120 · 113/240 · 233/240 | side: arm-asymmetry | 0/2043 | 1.3% (worst R shoulder 2.1%) | 28° | 10° | 5.7° |
| luna-realtime-slow4x | speed | 233/240 · 233/480 · 473/480 | side: arm-asymmetry | 0/4083 | 1.3% (worst R shoulder 2.1%) | 28° | 10° | 5.7° |
| chatgpt-avatar-001-realtime-1x | speed | 53/60 · 53/120 · 113/120 | side: arm-asymmetry | 0/1023 | 1% (worst R ankle 1.8%) | 21.9° | 13.5° | 4.8° |
| chatgpt-avatar-001-realtime-slow2x | speed | 113/120 · 113/240 · 233/240 | side: arm-asymmetry | 0/2043 | 1% (worst R ankle 1.8%) | 21.9° | 13.5° | 4.7° |
| chatgpt-avatar-001-realtime-slow4x | speed | 233/240 · 233/480 · 473/480 | side: arm-asymmetry | 0/4083 | 1% (worst R ankle 1.8%) | 21.9° | 13.5° | 4.8° |

- 速度只改變停留時「確認中」佔的比例：每次停留開頭固定約 7 張（0.45 秒）還在確認，1× 佔上舉停留的 12%，慢 2× 佔 6%，慢 4× 佔 3%。
- 側伸停留教練自己被糾正（兩手高度差），三種速度都一樣，跟速度無關。
- 學員跟教練的骨頭差（手臂約 22°～28°）三種速度一樣：差在 MediaPipe 推估的前後深度，不是跟不上。放慢不會讓學員 avatar 更像教練。
- 這個測試直接設定課程時間；畫面上的「慢 2×、慢 4×」按鈕和語音「慢一點」由單元測試檢查。

## 基本課程二（仙人掌手臂、左右單手上舉、星星式，v0.11.1）

`?course=basic2`。三個動作都是站姿、正面、手腳離開身體，用小模型（lite）。停留時間：仙人掌 8 秒、單手上舉左右各 5 秒、星星式 10 秒。

| case | group | held poses matched (each lesson in order) | hints on the coach | frames without one person | avatar point vs MediaPipe (% of height) | student arms vs coach | student legs vs coach | student spine vs coach |
|---|---|---|---|---|---|---|---|---|
| luna-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 2%) | 20.1° | 10.8° | 4.8° |
| student-v1-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.5% (worst nose 2.5%) | 22.1° | 12.3° | 8.1° |
| chatgpt-avatar-001-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.9% (worst R ankle 1.6%) | 18.4° | 12.7° | 5.2° |
| gemini-avatar-001-course2 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.8% (worst R ankle 1.8%) | 18.3° | 12.1° | 2.4° |
| luna-course2-realtime-1x | course2 | 113/120 · 136/150 · 143/150 | — | 0/963 | 1.1% (worst L heel 2%) | 20.4° | 10.8° | 4.7° |
| luna-course2-yaw15 | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 2.3%) | 19.8° | 10° | 3.8° |
| luna-course2-far | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 0.7% (worst L heel 1.3%) | 19.6° | 10.3° | 4.8° |
| luna-course2-landscape | course2 | 16/16 · 20/20 · 20/20 | — | 0/131 | 1.1% (worst L heel 1.9%) | 19.7° | 10.7° | 3.9° |
| luna-course2-oldphone | course2 | 60/64 · 72/80 · 76/80 | — | 0/515 | 1.1% (worst L heel 2.2%) | 19.6° | 10.8° | 4.6° |

- 四個 avatar（兩個 CC0、兩個本機私人 avatar）、鏡頭斜 15°、拉遠、橫拍：停留時全部判對，教練沒有被糾正。
- 照真的時間 1× 播放：少掉的都是每次停留開頭約 0.45 秒的「確認中」。
- 舊手機（luna-course2-oldphone）：相機每秒只有 8 張、畫面 360×480，一樣全部判對，少掉的也只是「確認中」。
- 判斷：仙人掌看兩邊手肘接近直角（差 30° 內）；單手上舉看舉起的手夠高（目標 166°，高於約 126° 就算）、另一手放下；星星式看兩腳踝距離至少是肩寬的 1.3 倍（教練約 2 倍，雙腳併攏約 0.8 倍）。

綠線：MediaPipe 找到的點；橘點：從 avatar 骨頭算出的同一套點。由左到右：仙人掌、舉左手、舉右手、星星式。

Luna（CC0）

![Luna 基本課程二](images/loop-qa/luna-course2.jpg)

student-v1（CC0）

![student-v1 基本課程二](images/loop-qa/student-v1-course2.jpg)

## 看到的

1. **兩套點對得上。** avatar 骨頭算出的 17 點和 MediaPipe 的點平均差 0.7%～1.3% 的畫面高度，最差的是腳跟、腳踝、鼻子（約 2%）。用 MediaPipe 的點當兩邊共同的骨架可行。
2. **側伸停留，教練自己被糾正**（大部分 case 16 次有 8 次）：判斷用手寫的固定目標（身體斜 16°、兩手一樣高），但教練做出來身體只斜 7～8°，側伸時兩手本來就不一樣高。只有 Gemini avatar 和「鏡頭拉遠」兩組沒被糾正，是剛好落在門檻內。
3. **鏡頭斜 30° 時，展臂全部判錯**（0/16）：判斷只看畫面平面，人沒正對手機就量不準。
4. **學員跟著動差很多**：手臂平均 22°～32°、腿 7°～14°，連站著不動也有。換 full／heavy 模型只改善一點（手臂 27.6° → 25.8° → 21.6°），MediaPipe 推估的前後深度不準是主因之一。

## 圖

綠線：MediaPipe 找到的點；橘點：從 avatar 骨頭算出的同一套點。由左到右：站姿、上舉停留、右側伸、左側伸、展臂。

Luna（CC0）

![Luna](images/loop-qa/luna.jpg)

student-v1（CC0）

![student-v1](images/loop-qa/student-v1.jpg)
