# Luna 的臉、下顎與耳上髮線 · #2230

本輪從 [#2249](https://github.com/WangChengYeh/Yoga2/pull/2249) 接續。重建時以 [#2235](https://github.com/WangChengYeh/Yoga2/pull/2235) 的上衣版作為原始輸入，避免每輪重複套用位移。請先看[九張近照](#三種表情的近照)與[檢查紀錄](checks.md)。

## 三種表情的近照

左欄是 AI 參照，中欄是 #2249，右欄是這次送審的模型。兩版共用遊戲鏡頭和燈光。AI 只有微笑照片，閉嘴與張嘴兩列沿用同一張照片，方便看皮膚、頭髮及下顎在動作中的連續性。斜側照固定 45°，側面為 89.8°，兩版都翻轉成與 AI 同方向。

| 表情 | 正面 | 45° | 側面 |
| --- | --- | --- | --- |
| 閉嘴 | [正面](review/close-idle-front.jpg) | [斜側](review/close-idle-45.jpg) | [側面](review/close-idle-side.jpg) |
| 微笑 | [正面](review/close-front.jpg) | [斜側](review/close-45.jpg) | [側面](review/close-side.jpg) |
| 張嘴 | [正面](review/close-open-front.jpg) | [斜側](review/close-open-45.jpg) | [側面](review/close-open-side.jpg) |

![斜側微笑，AI 與兩版實際渲染](review/close-45.jpg)

整顆頭的並排圖有[正面](review/compare-front.jpg)、[45°](review/compare-45.jpg)、[側面](review/compare-side.jpg)與[背面](review/compare-back.jpg)。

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
3. `lower.py` 和 `angle.py` 調整下顎與頸部。耳下角往內、往上收，下巴兩側與臉頰沿弧線過渡。`jaw_normals.py` 沿網格鄰接計算法線，頭身交界的兩份頂點共用同一個方向。`lip_rims.py` 把嘴角外的覆面邊緣退進臉頰。
4. `cheek.py` 將唇片外側與露出的皮膚對色。`complexion.py` 以同一組三維座標處理臉、耳前、下顎和脖子的底色，保留原本的皮膚紋理。另以張嘴座標把舊貼圖殘留的粉紅帶定位回 Head 圖集。衣服與身體共用的圖集沒有改動。
   `flex.py` 讓張嘴時下顎兩旁平順移動。只調整 Body 和 Head 已會跟著張嘴動的外側頂點，中央嘴形、深度、牙齒和舌頭的張嘴位移不變。驗證程式逐點重算這兩組位移，並檢查八種表情是否增加反面或塌陷。
5. `crown.py` 調整耳輪上方和前額髮型。`strands.py` 讓額前和臉側的細髮逐漸變細、降低不透明度，保留往上收的後頸髮尾。`head_blocks.cpp` 只替換選中的 JPEG 區塊。
6. `verify_head.py` 比對八種嘴型和 229 組頭身接點。`verify_complexion.py` 由上衣版的原始頂點色逐點重算本次應有的 RGBA，在頭身共用的接點同步 RGB，保留原透明度。另檢查所有與服裝相接的三角面。`lip_cover.py` 檢查五個閉嘴程度。`check_turns.py` 先核對 GLB 指紋，再用專案的深度檢查分別量正面和左右各 3°，任一點超出原上限就結束並回報錯誤。

## 重建

依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 安裝工具。另需 C++17、libjpeg 開發檔，製圖需要 sharp 0.35.6、Noto Sans CJK TC 的 Regular / Bold 字型、Chromium 及 MediaPipe。重建環境使用 NumPy 2.3.5。量測時請切換到 MediaPipe 0.10.21 與 NumPy 1.26.4 的環境。以下從專案根目錄執行。上一版須能從 Git 讀取，也可由 #2222 的程式重建再核對指紋。

```sh
set -eu
d=tools/coach-glb/luna_chin_2230
tmp=$(mktemp -d)
git fetch origin 2ff2afa42965ec896eb4219e36d992e39d9b356e   # on a pull request's branch, not on main
git show 2ff2afa42965ec896eb4219e36d992e39d9b356e:public/models/luna-v2.glb > "$tmp/before.glb"
c++ -O2 -std=c++17 "$d/head_blocks.cpp" -ljpeg -o "$tmp/head_blocks"
for i in 1 2; do
  python3 "$d/build_head.py" "$tmp/before.glb" "$tmp/out$i.glb" "$tmp/head_blocks"
done
cmp "$tmp/out1.glb" "$tmp/out2.glb"
echo "6bc962033849de668844cd07dc61ad27ad1d35bccdbc02c772fc736db6886958  $tmp/out1.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python3 "$d/verify_head.py" "$tmp/before.glb" "$tmp/out1.glb"
python3 "$d/lip_cover.py" "$tmp/out1.glb"
node scripts/glb-ok.mjs "$tmp/out1.glb"
npm run build
node "$d/full-head.mjs" "$tmp/before.glb" "$tmp/before"
node "$d/full-head.mjs" "$tmp/out1.glb" "$tmp/after"
git fetch origin 4d49fe0acdc982d588c89c28848dd06774322f45   # on a pull request's branch, not on main
git show 4d49fe0acdc982d588c89c28848dd06774322f45:public/models/luna-v2.glb > "$tmp/2249.glb"
node "$d/full-head.mjs" "$tmp/2249.glb" "$tmp/from2249"
node "$d/compare.cjs" "$d" "$tmp/from2249" "$tmp/after" "$tmp/review" --close
python3 "$d/measure.py" "$tmp/before" "$tmp/after" --out "$tmp/plates"
node "$d/compare.cjs" "$d" "$tmp/before" "$tmp/after" "$tmp/plates"
node tools/coach-glb/render_views.mjs "$tmp/out1.glb" "$tmp/views" --smile
python3 "$d/check_turns.py" "$tmp/views"
python3 tools/coach-glb/compare_views.py "$tmp/views" --pic-front "$d/ai-front.png" --pic45 "$d/ai-45.png" --pic90 "$d/ai-side.png" --glb "$tmp/out1.glb" --out "$tmp/match"
```

`python3 "$d/crown_gap.py" "$tmp/views"` 可重測下面的髮頂高度。

## 怎麼讀圖

- [固定鏡位紀錄](contours.json)以原版五官定位，固定同一個縮放、位置及角度，原版與新版均使用每毫米 3 像素、1200 × 1440 的取景。並排微笑圖的 mouthClosed 為 0.21。輪廓沿髮頂到頸部連續取樣，正面另外追蹤皮膚與頸部的明暗交界。五官小圖以原版局部紋理找新版相對位移。
- [專案第 8 項](../luna-match.json)由 MediaPipe 和外緣選擇參照最接近的角度，使用全笑。正面模型下巴取自立體深度，AI 下顎則取 MediaPipe 標記點的樣條曲線，側面依外緣計算。兩套角度、尺度與表情不同，毫米數分開列。PNG 轉成 JPEG 僅供 PR 閱讀，量測均直接讀渲染 PNG。

### 正面 AI 參照與髮髻高度

[第一次的正面圖](ai-front-v1.png)與[本次正面圖](ai-front.png)均為 1254 × 1254。只把新生成的髮髻與周圍背景合回原圖上方。解碼成 RGB 後，所有不同像素都在 x = 400–853、y = 0–159 內。臉、下顎和下巴逐像素相同，45° 和側面參照沿用原檔。

沿用 compare_views 的投影和每毫米 3 像素的尺度，把配準後的髮頂換算到模型座標。首次量測正面 1669.84 mm、側面 1652.35 mm，相差 17.49 mm。改變頭形會改變配準和選角，所以下表又用同一個新版 GLB 重算兩張正面圖。固定正面 0°、側面 83°，各自以原流程配準，側面髮頂是 1649.57 mm。

| 圖片 | 正面髮頂 | 與側面相差 |
| --- | ---: | ---: |
| 舊正面圖 | 1662.50 mm | 12.93 mm |
| 新正面圖 | 1650.91 mm | 1.34 mm |

目標為相差不超過 3 mm。這些數字表示影像對齊後的投影高度，GLB 的實際身高維持 1646.417 mm。
