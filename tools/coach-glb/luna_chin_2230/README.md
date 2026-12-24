# Luna 全頭與頸部調整 · #2230

這份候選模型以 [#2235 的上衣版](https://github.com/WangChengYeh/Yoga2/pull/2235) 為輸入。本輪從 [#2242](https://github.com/WangChengYeh/Yoga2/pull/2242) 接續，採用 #2247 的深度量測。詳見[檢查紀錄](checks.md)。尚待 Agent 1 在 Mac 複核。

### 從第一次審查到這次

下列四張圖的中欄是 #2242，右欄是本次送審的 GLB。兩版採用相同鏡位、燈光和嘴型。下方表格的中欄則從 #2222 開始，方便檢視頭部整體變化。

[正面](review/compare-front.jpg) · [45°](review/compare-45.jpg) · [側面](review/compare-side.jpg) · [背面](review/compare-back.jpg)

![正面 AI 參照、首輪與本輪模型](review/compare-front.jpg)

### 相對於上衣版的完整變化

| 方向 | AI 原圖 | 同鏡位前後 | 固定鏡位輪廓與五官 | 專案自動選角 |
| --- | --- | --- | --- | --- |
| 正面 | [正面](ai-front.png) | [正面並排](compare-front.jpg) | [輪廓](outline-front.jpg) · [五官](features-front.jpg) | [疊圖](match-front.jpg) |
| 斜側 | [指定圖](ai-45.png) · [單色背景](ai-45-flat.png) | [45° 並排](compare-45.jpg) | [輪廓](outline-deg45.jpg) · [五官](features-deg45.jpg) | [疊圖](match-45.jpg) |
| 側面 | [指定圖](ai-side.png) | [側面並排](compare-side.jpg) | [輪廓](outline-side.jpg) · [五官](features-side.jpg) | [疊圖](match-side.jpg) |
| 背面 | [髮型補圖](ai-back.png) | [背面並排](compare-back.jpg) | 僅供觀察髮流和後頸 | 不列入三視圖計分 |

先以原有兩張 AI 圖生出平視正面圖，再用三張圖修整模型。正面圖與斜側單色版使用青綠背景以區分上衣及膚色。單色版沿用原始斜側人物像素、取景和透視，只更換背景，因此保留了臉和後腦轉角不一致的問題。#7、#8 用專案指定的原始 45° 與側面圖，第 8 項另加新正面圖。45° 的後腦不作造型目標，依 issue 只採計臉頰到下巴、下巴下緣。圖中人物均為 AI 圖或實際 GLB 渲染。

## 模型來源與做法

1. 讀取已完成貼圖及接縫處理的 #2222 成品。核對整檔指紋，暫時取下最後一片 LipPatch，沿用原有 UV、接縫與嘴型。
2. `build_head.py` 在閉嘴座標系對下頰、下顎、頸部施加連續位移場，格距 3 mm。顴骨以下往內收，下巴底部向上提，頸部兩側向中線收。嘴角有保護區，唇中部深度最多收 1.18 mm。牙齒與舌根一起補償。眼鼻保留原本定位，沒有為了單一正面的笑容挪動眼球。
3. `lower.py` 把下巴兩側轉折往內、往上帶，用連續曲面銜接下頰。頭身與兩層口周補片一起移動，避開舌面和牙齒。`jaw_normals.py` 平滑下巴到頸部的法線，接縫兩側共同取樣。`crown.py` 依髮際與後腦截面調整頭頂、後頸和髮髻，維持最高點。髮髻加大並往頭部靠，頂部與後腦以指定側面圖為主。
4. `strands.py` 重新分開額前髮絲，將鬢髮往深褐調整，後頸改用由下往上收的細髮流。`head_blocks.cpp` 只移植選取區域的 JPEG 係數，衣服及身體貼圖未重編。最後放回隨新唇線配合的 LipPatch，沿用原始說話與閉嘴控制。
5. 不變條件及八組表情的三角面方向由 `verify_head.py` 驗證。另以 `lip_cover.py` 從正面對嘴角下緣取樣，檢查兩層補片有沒有突出。這些檢查無法排除所有自交，還要看實際畫面。

## 重建

依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 安裝工具。另需 C++17、libjpeg 開發檔，製圖需要 sharp、Noto Sans CJK TC 的 Regular / Bold 字型、Chromium 及 MediaPipe。以下從專案根目錄執行。上一版須能從 Git 讀取，也可由 #2222 的程式重建再核對指紋。

```sh
set -eu
d=tools/coach-glb/luna_chin_2230
tmp=$(mktemp -d)
git show 2ff2afa42965ec896eb4219e36d992e39d9b356e:public/models/luna-v2.glb > "$tmp/before.glb"
c++ -O2 -std=c++17 "$d/head_blocks.cpp" -ljpeg -o "$tmp/head_blocks"
for i in 1 2; do
  python3 "$d/build_head.py" "$tmp/before.glb" "$tmp/out$i.glb" "$tmp/head_blocks"
done
cmp "$tmp/out1.glb" "$tmp/out2.glb"
cmp "$tmp/out1.glb" public/models/luna-v2.glb
python3 "$d/verify_head.py" "$tmp/before.glb" "$tmp/out1.glb"
python3 "$d/lip_cover.py" "$tmp/out1.glb"
node scripts/glb-ok.mjs "$tmp/out1.glb"
node scripts/coach-outline.mjs --record --pictures "$d/ai-45.png,$d/ai-side.png"
npm run build
node "$d/full-head.mjs" "$tmp/before.glb" "$tmp/before"
node "$d/full-head.mjs" "$tmp/out1.glb" "$tmp/after"
python3 "$d/measure.py" "$tmp/before" "$tmp/after" --out "$tmp/plates"
node "$d/compare.cjs" "$d" "$tmp/before" "$tmp/after" "$tmp/plates"
node tools/coach-glb/render_views.mjs public/models/luna-v2.glb "$tmp/views" --smile
python3 tools/coach-glb/compare_views.py "$tmp/views" --pic-front "$d/ai-front.png" --pic45 "$d/ai-45.png" --pic90 "$d/ai-side.png" --out "$tmp/match" --record
```

`python3 "$d/crown_gap.py" "$tmp/views"` 可重測下面的髮頂高度。

## 怎麼讀圖

- [固定鏡位紀錄](contours.json)以原版五官定位，固定同一個縮放、位置及角度，原版與新版均使用每毫米 3 像素、1200 × 1440 的取景。並排微笑圖的 mouthClosed 為 0.21。輪廓沿髮頂到頸部連續取樣，正面另外追蹤皮膚與頸部的明暗交界。五官小圖以原版局部紋理找新版相對位移。
- [專案第 8 項](../luna-match.json)由 MediaPipe 和外緣選擇參照最接近的角度，使用全笑。正面模型下巴取自立體深度，AI 下顎則取 MediaPipe 標記點的樣條曲線，側面依外緣計算。兩套角度、尺度與表情不同，毫米數分開列。PNG 轉成 JPEG 僅供 PR 閱讀，量測均直接讀渲染 PNG。

### 正面 AI 參照與髮髻高度

[第一次的正面圖](ai-front-v1.png)與[本次正面圖](ai-front.png)均為 1254 × 1254。只把新生成的髮髻與周圍背景合回原圖上方。解碼成 RGB 後，所有不同像素都在 x = 400–853、y = 0–159 內。臉、下顎和下巴逐像素相同，45° 和側面參照沿用原檔。

沿用 compare_views 的投影和每毫米 3 像素的尺度，把配準後的髮頂換算到模型座標。首次量測正面 1669.84 mm、側面 1652.35 mm，相差 17.49 mm。改變頭形會改變配準和選角，所以下表又用同一個新版 GLB 重算兩張正面圖。固定正面 0°、側面 83°，各自以原流程配準，側面髮頂是 1648.56 mm。

| 圖片 | 正面髮頂 | 與側面相差 |
| --- | ---: | ---: |
| 舊正面圖 | 1662.59 mm | 14.03 mm |
| 新正面圖 | 1651.03 mm | 2.47 mm |

目標為相差不超過 3 mm。這些數字表示影像對齊後的投影高度，GLB 的實際身高維持 1646.417 mm。
