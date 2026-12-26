# Luna #2371 閉嘴下顎和上睫毛

從 #2480 的 `42e3292a…` 做。輸出是 `c4e761cb27cf9e3670861bbc58498c22871b95c5b4f790dac02b594730eccd09`。同一個模型在露齒笑和閉嘴時，嘴角以下的皮膚會往不同方向移動，所以兩個狀態都量。

## 重建

在專案根目錄執行，`From2480.glb` 用 #2480 的原檔。Chrome、Python 和 npm 套件見 [GLB 流程](../../../docs/GLB_CHANGE.md)。

```sh
set -eu
d=tools/coach-glb/luna_arc_2371
old=tools/coach-glb/luna_jaw_2371
w=$(mktemp -d)
git show 34fad547852fd85f8260d124ce7bfa0e563d5624:public/models/luna-v2.glb > "$w/From2480.glb"
for v in first second; do
  python3 "$d/curve.py" "$w/From2480.glb" "$w/$v.glb"
done
cmp "$w/first.glb" "$w/second.glb"
echo "c4e761cb27cf9e3670861bbc58498c22871b95c5b4f790dac02b594730eccd09  $w/first.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
for script in "$d/rest.py" "$old/measure.py" "$old/cheek_states.py" "$old/verify_curve.py"; do
  python3 "$script" "$w/From2480.glb" "$w/first.glb"
done
python3 tools/coach-glb/luna_chin_2230/lip_cover.py "$w/first.glb"
python3 tools/coach-glb/teeth_rays.py "$w/first.glb"
python3 tools/coach-glb/face_depth.py "$w/first.glb" --before "$w/From2480.glb" --out "$w/depth"
npm run build
node "$old/low.mjs" "$w/From2480.glb" "$w/before" --level
node "$old/low.mjs" "$w/first.glb" "$w/after" --level
```

## 下顎輪廓

[閉嘴平視，左邊 #2480，右邊這一版](review/closed.jpg)。在閉嘴時的頂點上量兩側，以分段三次 Hermite 插值調整橫向寬度。左右沿用相同的高度取樣，各自補償原有口型變化造成的寬度差。橫向每向外 1 mm，深度往回退 0.98 mm，以保留斜側輪廓。靠近嘴唇處淡出。另在原始露齒笑的下巴底部往上收最多 0.25 mm。取下的唇片在 229 對下顎接點焊好後原封放回。

| 高度（mm） | 閉嘴舊寬 | 閉嘴新寬 | 露齒笑舊寬 | 露齒笑新寬 |
|---|---:|---:|---:|---:|
| 1410 | 78.79 | 80.22 | 87 | 89 |
| 1415 | 87.76 | 89.63 | 96.5 | 99 |
| 1420 | 96.75 | 99.01 | 106 | 106.5 |
| 1425 | 107.97 | 107.38 | 115 | 111 |
| 1430 | 120.81 | 114.85 | 122 | 116 |
| 1435 | 123.94 | 120.12 | 123.5 | 119.5 |

- `rest.py` 量閉嘴時的正面外緣，取 z 大於 30 mm 的皮膚三角形和水平面的交點。高 1405–1440 mm 之間，每 0.5 mm 量一次。兩邊離中線 x = 2.9 mm 的距離最大相差 3.02 → 0.80 mm。用上下各 5 mm 的兩段連線量局部轉折，高 1410–1435 mm 之間，畫面左、右最大值從 39.92°、30.50° 變成 11.65°、7.26°。這個補充量測只用來找閉嘴時的小轉角。專案用露齒笑量正面下巴轉角及 AI 輪廓的標準維持不變。
- 露齒笑沿用上一版的 `measure.py`，正面每隔 0.5 mm 取樣，取 z 大於 35 mm 的皮膚。兩欄定義不同，請在同一嘴形下比新舊版。這版在 1410–1420 mm 增寬，1430 mm 附近的凸角往內收，沒有把整個下顎等比例放大。

## 側光和睫毛

- [仰視及法線](review/low.jpg)和[上睫毛](review/lashes.jpg)都是上排 #2480，下排這一版。主鏡頭高 1.12 m，距離臉 0.75 m，正面和左右 40°。額外的平視鏡頭高 1.47 m。閉嘴後合併三塊皮膚的取樣，按面積和距離調整法線，半徑 20 mm，高斯標準差 8.3 mm，避開嘴唇。下顎區域邊兩端法線夾角平均／P90 從 3.18°／6.37° 降至 2.75°／5.31°，整臉側光 2.81° → 2.78°。斜側仰視時嘴角外側仍有輕微明暗差異。
- 第 10 個網格的 42 根上睫毛保留根部、各段中心和長短。由根部向末端，七個截面半徑分別乘以 1、1、1.04、1.12、1.27、1.59、2.35。根部平均半徑保持 0.225 mm，末端 0.040 → 0.094 mm。細線在小畫面仍受取樣影響。
- [深度圖](review/depth-map.png)、[剖面](review/depth-cuts.png)和[深度資料](review/depth.json)。眼頭、鼻下和上唇讀數不變。閉嘴嘴巴高度離中線 30 到 50 mm 的後退量 16.3 → 15.3 mm，離中線 40 到 55 mm 最大左右深度差 0.526 → 0.385 mm。
- 三張 AI 參照圖沿用 [luna_chin_2230](../luna_chin_2230)。[正面](review/front.jpg)、[45°](review/45.jpg)、[側面](review/side.jpg)、[側光](review/side-light.jpg)、[輪廓](review/outline.svg)、[六視圖](review/confirm.jpg)、[小鎮手機尺寸](review/phone.jpg)。
