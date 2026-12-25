# Luna 的臉頰、太陽穴與髮束 · #2230

[同一個小鎮鏡位的前後對照](review/town-before-after.jpg) 左方是 #2273，右方是本版。[正面、45° 和側面](review/town.jpg) 用遊戲的場景、燈光、站姿和鏡頭，在 Chromium 以 710 × 1400 繪製。不含操作介面，實機顯示仍要另外檢查。

近照每張由左到右為 AI 參照、#2273、本版。參照只有微笑一種表情。兩個模型的燈光、相機和嘴型權重相同，45° 和側面一起翻到參照的方向。

| 表情 | 正面 | 45° | 側面 |
| --- | --- | --- | --- |
| 閉嘴 | [正面](review/close-idle-front.jpg) | [斜側](review/close-idle-45.jpg) | [側面](review/close-idle-side.jpg) |
| 微笑 | [正面](review/close-front.jpg) | [斜側](review/close-45.jpg) | [側面](review/close-side.jpg) |
| 張嘴 | [正面](review/close-open-front.jpg) | [斜側](review/close-open-45.jpg) | [側面](review/close-open-side.jpg) |
| 全頭 | [正面](review/compare-front.jpg) | [斜側](review/compare-45.jpg) | [側面](review/compare-side.jpg) |

紅線為 AI 參照，藍線為本版。可放大[正面輪廓](review/match-front.jpg)、[45° 輪廓](review/match-45.jpg)和[側面輪廓](review/match-side.jpg)。

另見[背面](review/compare-back.jpg)和[六張確認照](review/confirm.jpg)。沿用專案的 [AI 正面](../luna_chin_2230/ai-front.png)、[AI 45°](../luna_chin_2230/ai-45.png)、[AI 側面](../luna_chin_2230/ai-side.png)。近照沿用上一版的 45° 單色背景副本，正式量測使用原圖。

## 修改範圍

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
| 本版 | +1.430 | +1.043 | +1.237 |

## 重建與檢查

從專案根目錄執行。使用 C++17、libjpeg-turbo、NumPy 1.26.4、SciPy 1.17.0、Pillow 13.0.0、OpenCV 4.11 和 MediaPipe 0.10.21。先按 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 準備專案依賴及 Chromium。

```sh
d=tools/coach-glb/luna_cheek_2230
h=tools/coach-glb/luna_chin_2230
tmp=$(mktemp -d)
git show af62ef8e465c1cac3d250bab83ee05bfb5dcf106:public/models/luna-v2.glb > "$tmp/base.glb"
c++ -O2 -std=c++17 "$h/head_blocks.cpp" -ljpeg -o "$tmp/head_blocks"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
for i in 1 2; do
  python3 "$d/finish.py" "$tmp/base.glb" "$tmp/out$i.glb" "$tmp/head_blocks"
done
cmp "$tmp/out1.glb" "$tmp/out2.glb"
cmp "$tmp/out1.glb" public/models/luna-v2.glb
python3 "$d/verify.py" "$tmp/base.glb" "$tmp/out1.glb"
python3 "$d/arc.py" "$tmp/base.glb" "$tmp/out1.glb"
node --test tests/luna-eye-contour.test.js
npm run build
node "$d/town-phone.mjs" "$tmp/base.glb" "$tmp/old-town"
node "$d/town-phone.mjs" "$tmp/out1.glb" "$tmp/town"
node "$h/full-head.mjs" "$tmp/base.glb" "$tmp/before"
node "$h/full-head.mjs" "$tmp/out1.glb" "$tmp/after"
sed 's/#2249/#2273/g' "$h/compare.cjs" > "$tmp/compare.cjs"
npm install --prefix "$tmp" sharp@0.35.6
node "$tmp/compare.cjs" "$h" "$tmp/before" "$tmp/after" "$tmp/review" --close
node tools/coach-glb/render_views.mjs public/models/luna-v2.glb "$tmp/views" --smile
python3 "$h/check_turns.py" "$tmp/views"
python3 tools/coach-glb/compare_views.py "$tmp/views" --pic-front "$h/ai-front.png" --pic45 "$h/ai-45.png" --pic90 "$h/ai-side.png" --out "$tmp/match"
```

製圖使用 Noto Sans CJK TC。verify.py 檢查八種表情的表面方向和退化三角面、兩個表情位移、接點、嘴唇遮蓋、骨架與貼圖保護區。髮絲是否自然、眼睛和嘴角是否接近參照，仍須並排看圖。

## 說話時的嘴型

[小鎮同一音節的前後對照](review/speech.jpg) 使用本輪耳上外緣與瀏海的試作模型，左右兩張只切換語音控制器。上方「張嘴」近照則保留原始 GLB 測試權重 0.8 和 0，作為極限表情的檢查。

在「好好，」第二個「好」的中點，量嘴唇內圈 101 對點之間的垂直距離。最大開口從 12.04 降為 8.17 mm，唇縫大於 0.5 mm 的左右跨度從 65.13 降為 58.19 mm。只在內建 Luna 說話時，按音節讓 mouthClosed 在 0.60 和 0.40 之間變化。保留原音節速度、下顎動作、閉嘴和完整微笑。可用以下指令在目前模型重拍。

```sh
npm run build
node tools/coach-glb/luna_cheek_2230/town-phone.mjs public/models/luna-v2.glb /tmp/luna-speech dist --speech
node --test tests/mouth.test.js tests/character-asset.test.js tests/luna-lip-patch.test.js tests/voice-session.test.js
```
