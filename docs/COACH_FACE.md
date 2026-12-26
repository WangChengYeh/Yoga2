# 教練的臉型：照參考圖調輪廓

Luna 的下巴、下顎線和脖子怎麼照人給的參考圖（正面、45°、側面）調。工具都在 [`tools/coach-glb/`](../tools/coach-glb/README.md)。

調整眼角、眼白與角膜時，參考 [Luna 的眼球、角膜與三視角檢查](LUNA_OPAL.md)。

## 需要什麼

- 三張同一個人、同一個姿勢、背景乾淨、看得到整個頭和肩膀的圖：正面、45°、側面。三張都要有，少一個角度就會在那個角度出問題。AI 生的 45° 和側面圖要和新模型放在同一個 PR（[GLB_CHANGE.md](GLB_CHANGE.md) 第 5 節）；真人的照片不放進 repo。
- 改之前的 GLB。擬合一定從「改之前」的模型開始；從已經改過的開始，只會算出剩下的一點點。
- [GLB_CHANGE.md](GLB_CHANGE.md) 第 0 節的套件，再加 `python3 -m pip install -r scripts/coach/requirements-face.txt`（讀臉部特徵點），和 Chrome。這份的步驟不用 avatar_001 的 `body3d`。
- 差得夠多才用這個方法。擬合只看兩條輪廓，本身就有大約 1 毫米的出入。拿它去改已經很接近的 Luna（`5b4f7b09`，2026-12-26 試過，沒有採用），側面嘴巴到下巴從 0.97 變 0.84 毫米，45° 臉頰到下巴卻從 0.72 變 1.08、正面下巴轉角從 16.4° 變 22.7°，兩項都超過上限。差 1 毫米以內的，照 [`luna_contour_2371.py`](../tools/coach-glb/luna_contour_2371.py) 那樣針對那一塊改。

## 步驟

```bash
npm run build
node tools/coach-glb/render_views.mjs before.glb views-before --smile
python3 tools/coach-glb/fit_outlines.py before.glb views-before --smile --pic45 45.png --pic90 side.png --out face.json
python3 tools/coach-glb/glb_edit.py before.glb new.glb --shape-field face.json
python3 tools/coach-glb/same_but.py before.glb new.glb --may "below the chin" --may hair      # 只有臉和脖子變了
node tools/coach-glb/render_views.mjs new.glb views-new --smile
python3 tools/coach-glb/compare_views.py views-new --glb new.glb --before views-before --pic-front front.png --pic45 45.png --pic90 side.png --out compare
node scripts/glb-ok.mjs new.glb
node scripts/coach-outline.mjs new.glb        # 凹點在不在眼睛、下巴有沒有折角，比上一版移了幾毫米
```

`--smile` 三個地方要一致：參考圖有笑就都加，沒有笑就都不加。嘴唇片（`LipPatch`）要先拿掉、最後再補回來，順序見 [GLB_CHANGE.md](GLB_CHANGE.md) 第 2 節。脖子有摺痕或色斑時，`glb_edit.py` 再加 `--neck-even`；現在的 Luna 已經做過，不要再做。

看 `compare-*.png`（由上到下：參考圖、新版、改之前）和 `views-new/lit-*.png`，沒問題才換進 `public/models/luna-v2.glb`，並更新 `public/models/luna-source.json` 的指紋、`build` 和 `modifications`。送 PR 前照 [GLB_CHANGE.md](GLB_CHANGE.md) 第 5 節全部跑過。

## 怎麼運作

```mermaid
flowchart TD
  A[參考圖 45° 和側面] --> B[對齊：compare_views 的方法<br/>找最接近的角度，左右相反也可以]
  C[改之前的 GLB] --> D[render_views：三個角度]
  D --> B
  B --> E[fit_outlines：一個平滑的變形<br/>同時讓兩條輪廓都對上]
  E --> F[glb_edit --shape-field]
  F --> G[same_but：別的地方沒動]
  G --> H[compare_views：差幾毫米<br/>側光、低頭、抬頭、轉頭]
  H -->|有凹影、缺角或變方| E
  H -->|過| I[換進 app]
```

- **變形**：下巴和脖子附近一格一格（每 1 公分）的控制點，每點影響周圍約 1.6 公分，只往上下和前後移，不往左右，所以正面的臉寬不會被推開。左右對稱。
- **動到哪些面**：頭、身體，和跟著嘴巴張開的那幾塊臉皮（嘴巴到下巴是分開的一塊），擬合和變形都用同一份名單（`glb_edit.py` 的 `jaw_surfaces`），嘴形和參考圖一樣（笑或閉嘴）。
- **只擬合有量的範圍**：嘴巴以下到下巴底下，和 `compare_views.py` 同一個範圍。脖子不算，頭抬高或低下就會變。
- **固定的地方**：嘴唇、1.44 公尺以上的臉、領口以下。
- **不准折**（`--bend`）：鄰近皮膚的移動量要接近，臉頰才不會凹一塊。

## 要注意的

| 發生過的事 | 原因 | 現在的做法 |
|---|---|---|
| 45° 對上了，側面的下巴變方、有缺口 | 一個高度一個高度分開移，只看一個角度 | 一個平滑的變形，兩個角度一起解 |
| 平光看很好，側光下嘴角旁有一塊凹影 | 變形把臉頰折了一下 | `--bend`，而且一定看 `lit-*.png` |
| 45° 收過頭約 2 毫米，數字卻說只差 0.3 | 參考圖是全身，臉很小，特徵點一次讀數能讓臉轉 2 度，下巴就差 3 毫米 | 用頭和肩膀的圖；讀九次取中間值，再和額頭到下巴的輪廓一起定位（`compare_views.py` 的 `lay`） |
| 下巴往左右推，正面變寬變方 | 往 45° 的側向推，有一半是往左右 | 只往上下、前後移 |
| 脖子有橫的摺痕和黃斑 | 身體網格粗細交接的地方；照片的光留在貼圖裡 | `--neck-even`：脖子的表面和法線攤平，顏色統一，下顎的陰影留七成 |

對齊好不好，看 `fit_outlines.py` 先印出來的兩行：從幾度看、放大幾倍、轉了幾度。角度離 45 或 90 度超過 9 度，就換一張圖。

## 年齡微調（貼圖和小幅的形狀）

```bash
python3 tools/coach-glb/look20.py before.glb after.glb --report report.json
python3 tools/coach-glb/same_but.py before.glb after.glb
node tools/coach-glb/render_views.mjs after.glb views-after --spin 120
```

- `look20.py`：眼下暗影、法令紋、眼妝淡一點，臉頰紅一點，嘴唇淡一點；上臉頰、眼下、太陽穴飽滿一點，下顎圓一點，下巴短一點。每一項的量都是設定值（`SET`，或 `--set 檔案`）。
- `same_but.py`：骨架、權重、UV、身體、頭髮、鼻子、眼睛、嘴有沒有被動到，一項一項比。下巴底面的點存在身體的網格裡，會列成 Warn。
- 眼下填補要寬而緩：窄的在側光下看起來像眼袋，反而顯老。

## 目前的結果

現在的 Luna 和三張參考圖差多少，看 [`luna-match.json`](../tools/coach-glb/luna-match.json)；上限和怎麼量見 [GLB_CHANGE.md](GLB_CHANGE.md) 第 5 節第 8 項。這裡不抄數字，抄了會過期。
