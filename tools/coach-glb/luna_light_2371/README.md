# Luna #2371 仰視時的兩頰明暗

以 main 上 #2484 的 `c4e761cb…` 為底。從下方看，兩側嘴角外有一道斜的明暗分界。拿掉光照，只看貼圖乘上頂點顏色，這道分界仍在。這次只調兩頰頂點的 RGB，保留皮膚紋理、光照、法線和臉形。

[仰視近照](review/low.png)上排是 main，下排是這一版，由左至右為 −40°、正面、+40°。鏡頭高 1.12 m，水平距離 0.75 m，朝向 1.46 m 高的臉部。嘴角陰影保留，外側到臉頰的過渡變淡。

## 怎麼調

1. 用 App 閉嘴時的位置（`mouthOpen=0`、`mouthClosed=1`）合看頭部和會隨嘴巴活動的兩塊皮膚。每個三角形取四個內點，從原貼圖和插值後的頂點色估計亮度。
2. 以三維距離和三角形面積加權估計鄰近膚色，半徑 16 mm，高斯標準差 6.4 mm。深色陰影和嘴唇的權重較低。以稀疏最小平方法求各頂點的校正量，RGB 三個通道套同一倍率，限制在 0.875 到 1.125。
3. 只在距中線 29–63 mm、高 1413–1458 mm、深度座標 25–72 mm 的範圍內漸變，靠近唇線、鼻翼和下顎底部逐漸歸零。頭部改 1,089 點，嘴邊皮膚改 350 點。確認 229 對下顎接點後，把原唇片放回最後。
4. `verify_light.py` 核對 GLB 的 JSON、201 個資料區塊和所有屬性。只有兩個 `COLOR_0` 區塊改變，透明度未改。8 張貼圖、位置、法線、UV、骨架、權重、嘴形和唇片皆與 main 相同。8 組嘴形沒有新增翻面或塌面。

## 從畫面量明暗

`band.py` 讀取原始 640×830 PNG。用螢幕 RGB 加權值（0.2126、0.7152、0.0722，範圍 0–255），水平及垂直分別做標準差 2 和 1.8 像素的高斯平滑，減少細紋影響。每個取樣點量上、下各 3 像素的亮度差絕對值。兩版都用相同鏡頭和區域，這項補充量測只描述嘴角旁的局部反差。

| 仰視角度 | 平均值 main → 本版 | P90 main → 本版 | 最大值 main → 本版 |
|---|---:|---:|---:|
| −40° | 2.004 → 1.380 | 4.227 → 2.621 | 8.134 → 5.521 |
| +40° | 1.396 → 0.688 | 2.666 → 1.517 | 5.419 → 3.624 |
| 正面畫面左側 | 1.574 → 0.952 | 3.462 → 2.056 | 7.001 → 4.414 |
| 正面畫面右側 | 1.081 → 0.867 | 2.524 → 1.729 | 4.970 → 3.916 |

斜側取樣窗為 x = 155–224、y = 435–489。正面取樣窗為 x = 140–200、y = 460–516。+40° 和正面畫面右側先左右翻轉。原點在左上角，座標從 0 開始。

## 輪廓和說話

[輪廓疊線](review/outline.svg)的幾何位移為 0 mm。[深度圖](review/depth-map.png)、[四條剖面](review/depth-cuts.png)和[深度數值](review/depth.json)一致。七張正面深度 PNG 逐位元相同。另用 `silhouettes.py` 在 21 個固定鏡頭抽取影像外緣，按每毫米 3 像素計算雙向最近點距離。各張平均差均小於 0.001 mm，最大單點差 0.299 mm。影像外緣依像素明暗判定，AI 比對還要依特徵點重新對齊。

| AI 參照區域 | main 平均／P90（mm） | 本版平均／P90（mm） |
|---|---:|---:|
| 正面下顎和下巴 | 1.69／2.95 | 1.70／2.97 |
| 45° 嘴下到下巴 | 0.73／1.70 | 0.73／1.72 |
| 45° 下巴底部 | 1.32／2.66 | 1.31／2.64 |
| 側面嘴下到下巴 | 0.96／1.63 | 0.96／1.63 |
| 側面下巴底部 | 1.22／1.72 | 1.22／1.72 |

同一台 Linux Chromium 的並排照，依序是 AI、這一版、疊線、main。[正面](review/front.jpg)、[45°](review/45.jpg)、[側面](review/side.jpg)。[側光及斜側](review/side-light.jpg)上排為 main。[六視圖](review/confirm.jpg)及[手機模擬](review/phone.jpg)。

[小鎮說話](review/speech.jpg)和[仰視說話](review/low-speech.jpg)上排皆為 main，下排為這一版。仰視依序是閉嘴、第二個「好」開始張嘴、張到最大、逗號停頓。使用 App 的 `createMouthMotion`。在相同的兩個斜側取樣窗，開始張嘴時 P90 從 3.678／3.033 降至 2.206／1.472，張到最大時從 3.706／2.954 降至 2.332／1.475。三個仰視鏡頭的逗號停頓 PNG 各自與開口前相同。

## 重建及複查

環境見 [GLB 流程](../../../docs/GLB_CHANGE.md)。從專案根目錄執行。兩次重建的 SHA-256 均為 `639516ca843261445a63600d2d903a73c10fc5920e8a5293e231753df188273b`。

```sh
set -eu
d=tools/coach-glb/luna_light_2371
h=tools/coach-glb/luna_chin_2230
w=$(mktemp -d)
git show dec3d94fe1fc53abd9032997367e4f288965286f:public/models/luna-v2.glb > "$w/main.glb"
python3 "$d/light.py" "$w/main.glb" "$w/new.glb"
python3 "$d/light.py" "$w/main.glb" "$w/copy.glb"
cmp "$w/new.glb" "$w/copy.glb"
echo "639516ca843261445a63600d2d903a73c10fc5920e8a5293e231753df188273b  $w/new.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python3 "$d/verify_light.py" "$w/main.glb" "$w/new.glb"
python3 "$h/lip_cover.py" "$w/new.glb"
python3 tools/coach-glb/teeth_rays.py "$w/new.glb"
python3 tools/coach-glb/face_depth.py "$w/new.glb" --before "$w/main.glb" --out "$w/depth"
npm run build
for v in main new; do
  node tools/coach-glb/luna_jaw_2371/low.mjs "$w/$v.glb" "$w/$v-low" --level --speech
  node tools/coach-glb/luna_cheek_2230/town-phone.mjs "$w/$v.glb" "$w/$v-town" dist --speech
  node tools/coach-glb/render_views.mjs "$w/$v.glb" "$w/$v-views" --smile
  python3 tools/coach-glb/compare_views.py "$w/$v-views" --glb "$w/$v.glb" \
    --pic-front "$h/ai-front.png" --pic45 "$h/ai-45.png" --pic90 "$h/ai-side.png" --out "$w/$v-match"
done
python3 "$d/band.py" --speech "$w/main-low" "$w/new-low"
python3 "$d/silhouettes.py" "$w/main-views" "$w/new-views"
```
