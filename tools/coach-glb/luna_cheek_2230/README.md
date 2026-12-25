# Luna 的臉頰、額角和鬢髮（#2230）

沿用 [WIP 的 AO 程式](https://github.com/WangChengYeh/Yoga2/blob/7004886e6bb5df9e6be829353ca8d28f8ff5802c/tools/coach-glb/luna_cheek_2230/refine9_ao.py) 的臉頰位移和三個鏡位。基底是 #2273 合併後的 Luna。比對使用同一組 AI 圖，包括[正面](../luna_chin_2230/ai-front.png)、[斜側](../luna_chin_2230/ai-45.png)和[側面](../luna_chin_2230/ai-side.png)。[背面](../luna_chin_2230/ai-back.png)只看髮流。

## 看圖

三欄依序是 AI 參考圖、#2273 和本版。兩版取自同一鏡位、光線和表情。45° 參照用已有的去背圖排版，數字用原圖計算。

| 角度 | 全頭 | 放大微笑 | 原圖與模型疊線 |
| --- | --- | --- | --- |
| 正面 | [全頭](review/compare-front.jpg) | [瀏海與臉頰](review/close-front.jpg) | [正面](review/match-front.jpg) |
| 45° | [全頭](review/compare-45.jpg) | [額角與耳前](review/close-45.jpg) | [45°](review/match-45.jpg) |
| 側面 | [全頭](review/compare-side.jpg) | [耳上髮流](review/close-side.jpg) | [側面](review/match-side.jpg) |

另有[正面閉嘴](review/close-idle-front.jpg)、[背面](review/compare-back.jpg)、[六張確認照](review/confirm.jpg)和直式手機尺寸的[瑜伽館](review/hall.jpg)、[小鎮](review/town.jpg)。手機圖左為 #2273，右為本版，均在 Linux Chromium 以 390 × 844、像素比 2 截圖。

[四種髮色近照](review/color.jpg)以同一版 App 各載入一次 #2273 和本版，執行 `node scripts/pose-sheet.mjs --at reach@0 --focus Head` 放大比較。Luna 和沙灘隊友的額角髮根漸細。NOVA 和金髮對手的髮際線在兩版都有明顯的換色邊界，本版放大後額角的短髮邊緣較明顯。保留既有換色規則。

## 重建

在專案根目錄執行。使用 Python 3.12、NumPy 1.26.4、SciPy 1.17.0、Pillow 13.0.0、OpenCV 4.11.0、C++17 和 libjpeg-turbo。量測另用 MediaPipe 0.10.21。先取得舊模型，避免把已經改過的模型再做一次。

```sh
d=tools/coach-glb/luna_cheek_2230
c=tools/coach-glb/luna_chin_2230
tmp=$(mktemp -d)
git show 9403d583091239a3d99f219b5f68d9da814383a0:public/models/luna-v2.glb > "$tmp/base.glb"
c++ -O2 -std=c++17 "$c/head_blocks.cpp" -ljpeg -o "$tmp/head_blocks"
for pass in 1 2; do
  OPENBLAS_NUM_THREADS=1 python3 "$d/refine.py" "$tmp/base.glb" "$tmp/new$pass.glb" "$tmp/head_blocks"
done
cmp "$tmp/new1.glb" "$tmp/new2.glb"
python3 "$d/verify.py" "$tmp/base.glb" "$tmp/new1.glb"
```

## 做法和保留範圍

1. 先卸下折疊的嘴唇片。閉嘴座標以毫米計，將兩層平滑位移分別放在高度 1430、1477 的臉頰，向外支撐耳垂下方，深度補償係數為 −0.70。下顎接脖子處使用較小的位移。身體和頭部的接點套用同一個函數。另將下巴底部接近喉嚨的曲面平滑上收，中央 1.04 mm、兩側最多 1.60 mm，位移在高度 1406 mm 前歸零。
2. 額角以頭內部的垂直軸為中心，在 9 個高度、8 個方向之間內插半徑。沿半徑移動頂點，減少耳上堆起的一層，保留額前向外的弧度。在移動區依變形的反轉置矩陣修正法線，再輕微平滑。在耳上高度 1529.5 mm 附近用寬 32 mm 的平滑曲線補回兩側髮量，保持人像鏡頭的最寬點。髮髻上層中央提高最多 2.85 mm，兩側和底部維持原位，後頸不動。
3. 額角、髮根和頭頂按三個鏡位投影回 4096 的頭部貼圖。依頭皮角度在三組髮流之間漸變，明亮部分沿用鄰近膚色。原本髮髻與左側頭髮共用一塊紋理，將原紋理平移到未使用的區域，髮髻的 UV 同步移動，保持比例。沿用原專案的 JPEG 係數工具，先對齊 16 × 16 的色度區塊並加一圈邊界，避免紅色細邊。遮罩以外不重新壓縮。
4. 保持 23 片透明髮片的頂點數和三角面索引，用立體樣條梳出不同長度的瀏海和鬢髮。每片有獨立的 22 × 361 透明度圖，種子為 223000 加髮片編號。各束的起點、彎度、分叉和透明度見 `LOCKS`。上方睫毛、眉毛圖層不動。
5. 保留已焊接的 229 對接點，將法線對齊，最後裝回原嘴唇片。`verify.py` 核對骨架、全部嘴型、索引、材質、衣服貼圖、接點、髮髻 UV 和八組表情。透明髮片可轉向，檢查各四邊形的兩個三角面有無反折。

閉嘴時以水平面和頭、身體的三角面相交，在 z ≥ 16 mm 的範圍取最左和最右點。高度 1450、1430、1410 mm 的正面寬度分別從 124.70、104.16、71.69 mm 增至 131.53、112.36、75.87 mm。這三個截面只用來說明改動，原本的輪廓上限和程式維持不變。

## 重新出圖

用 `npm ci`、`npm run build` 建好 App，設定 `CHROMIUM_BIN`。沿用上面設定的目錄，並在暫存目錄安裝 sharp 供並排圖使用。三張圖的輪廓分數用原始渲染 PNG 算。45° 只判定臉頰到下巴和下巴下緣。

```sh
node "$c/full-head.mjs" "$tmp/base.glb" "$tmp/before"
node "$c/full-head.mjs" "$tmp/new1.glb" "$tmp/after"
npm install --prefix "$tmp" sharp
sed 's/#2249/#2273/g' "$c/compare.cjs" > "$tmp/plates.cjs"
node "$tmp/plates.cjs" "$c" "$tmp/before" "$tmp/after" "$tmp/review" --close
node tools/coach-glb/render_views.mjs "$tmp/new1.glb" "$tmp/views" --smile
python3 "$c/check_turns.py" "$tmp/views" --glb "$tmp/new1.glb"
python3 tools/coach-glb/compare_views.py "$tmp/views" --glb "$tmp/new1.glb" --pic-front "$c/ai-front.png" --pic45 "$c/ai-45.png" --pic90 "$c/ai-side.png" --out "$tmp/match"
```
