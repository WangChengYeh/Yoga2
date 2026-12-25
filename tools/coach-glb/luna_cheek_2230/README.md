# Luna 乙版續修 · #2230

從乙版 #2348 的 `bf15b9e8` 接續。第一步處理頭髮，第二步依深度圖修圓、加寬下半臉並補順雙眼內側，保留第一步的髮色、髮絲和髮際線。

![同一比例的深度圖與眼睛、鼻底、上唇、嘴巴四條截面](review/depth.png)

## #2230 統一深度量測

用 [face_depth.py 的 27d7cfba 版](https://github.com/WangChengYeh/Yoga2/blob/27d7cfba830c2565cfd8ab8ed9f4304a6caba599/tools/coach-glb/face_depth.py) 重跑兩次，兩次的 `--before` 都是線上的 Luna（`ebd6efd2`）。[深度圖](review/face-depth-map.png) 和 [四個高度的曲線](review/face-depth-cuts.png) 是本版對線上。曲線藍色為 MediaPipe，橘色為線上，綠色為本版。[量測紀錄](review/face-depth.json) 含前後檔案的 SHA-256。

| 毫米，左右平均 | 一般人臉 | 線上 | 乙 #2348 | 本版 |
| --- | ---: | ---: | ---: | ---: |
| 鼻子底下，離中線 30 至 50 mm 往後退 | 9.4 | 7.5 | 5.9 | 5.0 |
| 上嘴唇，同上 | 12.3 | 5.9 | 5.2 | 12.5 |
| 嘴巴，同上 | 14.4 | 6.4 | 6.3 | 14.3 |
| 眼頭凹點 | 1.2 | 6.2 | 6.2 | 1.8 |

兩側眼頭原本的深凹已變淺。嘴巴和上嘴唇高度原先在 40 至 50 mm 向前鼓出的地方已往後收，鼻底高度仍比較平，比乙少後退 0.9 mm。這個量法在 y = 1502 mm 取離中線 14 至 26 mm 的最低點與 24 至 44 mm 的最高點。下方固定取樣在 y = 1500 mm 比較 20 與 30 mm 兩個位置，所以眼頭數字會不同。

## 固定位置的三維截面

用 depth.py 在微笑原位切三角面。取 Body、Head、口周皮膚、眼球及角膜中最靠前的一層，略過睫毛、髮片、牙齒與服裝。每隔 0.5 mm 取樣，臉部中線為 x = 2.946 mm。下表深度差是左右兩側平均，寬度取該高度的兩端。前三列最後一欄沿用收到的約略參考值。

| 微笑，單位 mm | 乙版 | 本版 | 參考 |
| --- | ---: | ---: | ---: |
| 嘴巴 y = 1433，從 30 到 50 mm 後退 | 6.34 | 14.30 | 約 14.4 |
| 上唇 y = 1450，從 30 到 50 mm 後退 | 5.21 | 12.54 | 約 12.3 |
| 眼睛 y = 1500，20 mm 處比 30 mm 處深 | 6.06 | 1.16 | 約 1.2 |
| 嘴巴高度的寬度 | 116.51 | 121.97 | — |
| 上唇高度的寬度 | 128.55 | 130.97 | — |

眼頭在負 x 側和正 x 側分別深 1.40、0.92 mm。兩邊臉頰從 30 到 50 mm，每 0.5 mm 都往後退。50 mm 以外右側仍有不足 0.5 mm 的起伏。這些是模型座標的量測，和相機成像後比輪廓的毫米數分開看。

圖中藍線由 [MediaPipe canonical_face_model.obj](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) 另算。用乙版兩個角膜的頂點中心距離 68.239 mm 縮放。標準臉用第 33、133 和 263、362 號點的兩組中點，對齊 y = 1500 mm，保留原始俯仰角。每個模型各自以眼睛高度離中線 27 至 37 mm 的最前點為零。原圖沒有附配準參數，所以藍線的絕對位置及取樣值會有差別。此圖以乙版與本版的同座標差異為主。

## 同鏡位比較

[三版同鏡位的髮絲近照](review/hair.jpg) 由左至右是甲 #2346、乙 #2348 和本版。三列分別是正面、45°、側面。

![甲、乙和本版的額前髮絲、耳上弧線和鬢髮](review/hair.jpg)

[同一個小鎮鏡位的前後對照](review/town-before-after.jpg) 左方是乙版 #2348，右方是本版。[正面、45° 和側面](review/town.jpg) 用遊戲的場景、燈光、站姿和鏡頭，在 Chromium 以 710 × 1400 繪製。不含操作介面，實機顯示仍要另外檢查。

近照每張由左到右為 AI 參照、乙版 #2348、本版。參照只有微笑一種表情。兩個模型的燈光、相機和嘴型權重相同，45° 和側面一起翻到參照的方向。

| 表情 | 正面 | 45° | 側面 |
| --- | --- | --- | --- |
| 閉嘴 | [正面](review/close-idle-front.jpg) | [斜側](review/close-idle-45.jpg) | [側面](review/close-idle-side.jpg) |
| 微笑 | [正面](review/close-front.jpg) | [斜側](review/close-45.jpg) | [側面](review/close-side.jpg) |
| 張嘴 | [正面](review/close-open-front.jpg) | [斜側](review/close-open-45.jpg) | [側面](review/close-open-side.jpg) |
| 全頭 | [正面](review/compare-front.jpg) | [斜側](review/compare-45.jpg) | [側面](review/compare-side.jpg) |

紅線為 AI 參照，藍線為本版。可放大[正面輪廓](review/match-front.jpg)、[45° 輪廓](review/match-45.jpg)和[側面輪廓](review/match-side.jpg)。

另見[背面](review/compare-back.jpg)和[六張確認照](review/confirm.jpg)。沿用專案的 [AI 正面](../luna_chin_2230/ai-front.png)、[AI 45°](../luna_chin_2230/ai-45.png)、[AI 側面](../luna_chin_2230/ai-side.png)。近照沿用上一版的 45° 單色背景副本，正式量測使用原圖。

## 第一步 · 乙版頭髮

1. groom.py 以 #2348 的 GLB 為唯一輸入，先核對 SHA-256，暫取下最後的 LipPatch。沿用乙的臉型、頭髮底色、眉毛和耳前髮際線。只移動 Head 兩側髮量的橫向座標，範圍是高度 1498 至 1578 mm、深度 −54 至 38 mm、距中線 76 mm 以外。把乙沿斜線堆高的髮量分散到較寬的弧面，縱向和深度的高斯尺度分別為 29 和 41 mm。兩側用不同樣條銜接耳上曲線，法線以局部逆轉置矩陣換算。
2. 沿用甲的瀏海控制點、細度和分束方式，鬢髮沿乙的髮根往下梳。保留 23 片雙面髮片和索引，把共用的三區透明度改為各自的 22 × 361 像素小圖。每片用固定種子 223000 加片號，分成 3 至 6 根，根部寬 0.55 至 0.97 像素，沿長度漸細、錯開收尾。額前從深棕漸變至 RGB (53, 27, 17)，鬢髮末段用 (83, 35, 19)，提高末段頂點不透明度至原來的 1.18 倍。保留共用貼圖上方的眉毛。最後放回原本的嘴唇片。
3. 耳朵上方用頭部的三維座標梳出細髮，避開耳朵、頭皮和原來的髮根。髮絲在耳上微微下降，往後再向髮髻收起。疊加三種細度和傾角的紋理，使用固定種子 223046。只改整塊亮度都低於 100 的深髮區，在原 JPEG 裡改寫 8 × 8 區塊的亮度交流係數。保留每塊的平均亮度、兩個色度平面和量化表，避免整張臉重新壓縮。
4. verify_groom.py 核對修改範圍以外的頂點和法線、其他貼圖、骨架、表情、髮片繞序、229 對頸部接點和八種表情，另核對 JPEG 係數和變更區域。雙面髮片重梳後方向可以改變，另外以每一面的法線和自身頂點法線的內積檢查有無翻面。未改動原有驗收條件。

### 耳上外緣

ear-curve.mjs 使用 #2207 的正面相機，嘴型權重 0.21。從眼睛上方 49 至 15 mm 每 0.5 mm 取樣，比較每一點上下各 6 mm 的弦，取兩弦方向差的最大絕對值。這個數值只用於比較三版，不是下巴轉角或新的驗收門檻。

| 版本 | 畫面左側 | 畫面右側 |
| --- | ---: | ---: |
| 甲 #2346 | 9.5° | 7.8° |
| 乙 #2348 | 13.8° | 14.8° |
| 本版 | 10.0° | 8.1° |

## 第二步 · 臉頰、下巴和眼頭

1. round_face.py 先核對上一步的輸出並暫取下 LipPatch。用閉嘴時的座標定義同一組位移場，套到原始頂點，保留兩組表情位移。DEPTH 的每列是不同高度，每欄是距中線的距離，正值向前。用雙三次樣條接合嘴角外側和顴骨。WIDTH 在嘴角下方每側加寬約 2.7 mm，往上和下巴兩端漸減。下巴底部兩側局部抬高至多 0.48 mm。
2. 口周皮膚和笑容外側同步向前，離中線 13 至 18 mm 間逐漸增加到 2 mm，避免笑起來遮住牙齒。微笑時皮膚和口周薄片在閉嘴座標有幾毫米的差距。按微笑原位在 1410 到 1429 mm 高度，把嘴角下方的皮膚向後調整至多 2.5 mm，保留原本的重疊，避免兩側出現淡邊。閉嘴時距離在 1 微米內的口周頂點按連通群組套用同一個位移，保留薄片邊緣。眼頭以距中線 19.8 mm、高度 1499.5 mm 為中心，前推量上限 5 mm，水平和垂直高斯尺度為 6.9、8.6 mm。眼球、角膜、睫毛和皮膚使用同一個眼頭位移場。
3. 依局部位移的反轉置矩陣修正法線，在眼周和下臉做 20 次局部鄰點平滑，嘴角混回原有光照方向。重焊下顎與身體的 229 對接點，最後放回原來的嘴唇片。所有貼圖與第一步逐位元相同。
4. verify_face.py 比較兩步之間的拓撲、骨架、權重、表情、貼圖和配件，檢查八組表情中有無新增翻面、塌陷和下顎開縫，逐側檢查眼頭及臉頰截面。仍需目視閉嘴、微笑、張嘴的接合與光影。

## 乙版原有的製作步驟（#2273 到 #2348）

1. 只接受 #2273 上線後的來源指紋。先移除 LipPatch，依閉嘴座標同時調整臉和頸部交界的表面。沿臉頰加寬時向後補償深度，再以三次樣條調整下臉的曲率。調整在高度 1420 至 1410 mm 逐漸歸零，避免在脖子前方形成轉折。用位移場的反轉置矩陣搬移法線。疊圖後，45° 與側面的模型下巴底面都稍低於參照輪廓。只把 Body 上的下巴底部向上收至多 1.30 mm，遠離下巴正中、移向頸部或高度達 1397 mm 前平滑歸零。
2. 把耳上髮塊的台階收進頭部曲面，從新髮際線前後 21、23 mm 開始漸變。在太陽穴局部做 8 次鄰點平均，平滑位移上限 1 mm。髮頂正中用橫向 31 mm、縱深 34 mm 的高斯曲線上提至多 2.8 mm。髮髻網格不變。完成貼圖後補回髮際線後方的圓弧，沿耳後到頭頂的髮流在 1498 至 1580 mm 之間用三次樣條調整髮量，1530 mm 附近補回最多 5.41 mm，縱深用 24 mm 的高斯權重平滑過渡，右耳上緣做平滑過渡。用橢球形的平滑權重把右邊嘴角外側的 37 個點往外移最多 0.242 mm，保留閉嘴時的斜側轉折。
3. 原有 23 片透明髮片保留索引和 UV。外側 8 片保留原幾何並減淡髮尾，其餘 15 片用不同長度和方向的曲線梳理。靠臉的一撮提早收尾，較長的一撮從髮束長度的 53% 處開始減淡，至 83% 處比髮根淡 46%。三區細髮貼圖使用固定種子 2230，控制各撮透明度、偏轉與末端漸淡。頭皮局部展開後，沿髮流重排髮根，取三張 AI 圖的髮色與細節。耳前過渡區按原皮膚校色，頭頂、額角亮度隨原有表面法線調整。
4. 只補這次改到的 Head 貼圖島邊緣。使用 seam_paint 的島遮罩，內側 2 像素從同一島取色，外側補至 12 像素。沿用 head_blocks.cpp，保留其他 JPEG 區塊的係數。重焊 229 對下顎接點，再把原來的 LipPatch 放回最後。骨架、表情位移、服裝、腿和配件不變。

## 臉頰怎麼量

arc.py 每隔 1 mm 取正面 Head 和 Body 的實際輪廓。每側在 1448 mm 和 1420 mm 兩端連成直線，量 1434 mm 處的水平偏移。正值表示中間向外鼓，負值表示內凹。這個局部檢查補充專案的整體輪廓比較，沒有取代原本的門檻。

| 正面微笑 | 左側 mm | 右側 mm | 平均 mm |
| --- | ---: | ---: | ---: |
| AI 參照 | +1.257 | +1.058 | +1.158 |
| #2273 | −0.276 | −0.608 | −0.442 |
| 乙版 | +1.430 | +1.043 | +1.237 |
| 本版 | +2.220 | +1.842 | +2.031 |

## 重建與檢查

從專案根目錄執行。乙版以前的步驟需要 C++17 和 libjpeg-turbo。本版從乙的檔案開始，使用 NumPy 1.26.4、SciPy 1.17.0、Pillow 13.0.0、jpeglib 1.0.2（預設 6b）、OpenCV 4.11 和 MediaPipe 0.10.21。先按 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 準備專案依賴及 Chromium。

```sh
d=tools/coach-glb/luna_cheek_2230
h=tools/coach-glb/luna_chin_2230
tmp=$(mktemp -d)
git show bf15b9e8359fa46141a36f7aebd0e492197b748c:public/models/luna-v2.glb > "$tmp/b.glb"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
for i in 1 2; do
  python3 "$d/groom.py" "$tmp/b.glb" "$tmp/hair$i.glb"
  python3 "$d/round_face.py" "$tmp/hair$i.glb" "$tmp/out$i.glb"
done
cmp "$tmp/out1.glb" "$tmp/out2.glb"
cmp "$tmp/out1.glb" public/models/luna-v2.glb
python3 "$d/verify_groom.py" "$tmp/b.glb" "$tmp/hair1.glb"
python3 "$d/verify_face.py" "$tmp/hair1.glb" "$tmp/out1.glb"
python3 "$d/arc.py" "$tmp/b.glb" "$tmp/out1.glb"
node --test tests/luna-eye-contour.test.js
```

重畫深度圖需 Matplotlib、Noto Sans CJK。把上面連結的標準臉放在 `$tmp/canonical_face_model.obj`，檔案 SHA-256 為 `8bac80443397e113f41a8b565ea72c59390bc031d9defab289dba7bc0c54e618`。只列數字時可直接把一或兩個 GLB 路徑傳給 depth.py。

```sh
git show fb53412e61093e3cb1602899677d51d32a3b8d98:public/models/luna-v2.glb > "$tmp/main.glb"
python3 "$d/depth.py" "$tmp/main.glb" "$tmp/b.glb" "$tmp/out1.glb" "$tmp/canonical_face_model.obj" "$tmp/depth.png"
```

甲版只用於並排和量測。在同一個 shell 內繼續執行以下指令。製圖需 Noto Sans CJK TC。

```sh
git show 769b956a4261fe41c6d1dcaab89d1631933af336:public/models/luna-v2.glb > "$tmp/a.glb"
node "$d/ear-curve.mjs" "$tmp/a.glb" "$tmp/b.glb" "$tmp/out1.glb"
npm run build
node "$d/town-phone.mjs" "$tmp/b.glb" "$tmp/old-town"
node "$d/town-phone.mjs" "$tmp/out1.glb" "$tmp/town"
node "$h/full-head.mjs" "$tmp/a.glb" "$tmp/a"
node "$h/full-head.mjs" "$tmp/b.glb" "$tmp/b"
node "$h/full-head.mjs" "$tmp/out1.glb" "$tmp/after"
sed -e 's/#2249/#2348/g' -e 's/修正前/乙版 #2348/g' -e 's/修正後/本版/g' "$h/compare.cjs" > "$tmp/compare.cjs"
npm install --prefix "$tmp" sharp@0.35.6
node "$tmp/compare.cjs" "$h" "$tmp/b" "$tmp/after" "$tmp/review" --close
NODE_PATH="$tmp/node_modules" node "$d/hair-review.cjs" "$tmp/a" "$tmp/b" "$tmp/after" "$tmp/old-town" "$tmp/town" "$tmp/review"
node tools/coach-glb/render_views.mjs public/models/luna-v2.glb "$tmp/views" --smile
python3 "$h/check_turns.py" "$tmp/views"
python3 tools/coach-glb/compare_views.py "$tmp/views" --pic-front "$h/ai-front.png" --pic45 "$h/ai-45.png" --pic90 "$h/ai-side.png" --out "$tmp/match"
NODE_PATH="$tmp/node_modules" node - "$tmp" <<'JS'
const sharp = require('sharp')
const dir = process.argv[2]
for (const view of ['front', '45', 'side']) {
  sharp(dir + '/match-' + view + '.png').resize(2300)
    .jpeg({ quality: 93, chromaSubsampling: '4:4:4' })
    .toFile(dir + '/review/match-' + view + '.jpg')
}
JS
```

若需重建乙版，依 [#2348 的原始說明](https://github.com/WangChengYeh/Yoga2/blob/bf15b9e8359fa46141a36f7aebd0e492197b748c/tools/coach-glb/luna_cheek_2230/README.md) 用 finish.py 從 #2273 開始，再用 verify.py 核對。髮絲的自然度、髮尾顏色和耳前有無露出頭皮，仍須在相同光線下並排看圖。
