# Luna #2371 第二版

從 #2377 合併後的 `cdc17c3e` 連續重建。包括 [#2416 下顎與兩頰](../luna_relief_2371/README.md) 的變更。參考圖沿用 [正面](../luna_chin_2230/ai-front.png)、[45°](../luna_chin_2230/ai-45.png)、[側面](../luna_chin_2230/ai-side.png)。

## 在專案根目錄重建

Python 3.12、NumPy 1.26.4、SciPy、OpenCV、Pillow 和 jpeglib 1.0.2。所有輸入都在這個版本庫，無額外貼圖。每一步取下唇片並在最後放回原位置。檔案指紋記在 [luna-source.json](../../../public/models/luna-source.json)。

```sh
set -eu
r=tools/coach-glb/luna_relief_2371
d=tools/coach-glb/luna_fibres_2371
w=$(mktemp -d)
git show 37e3308afb43f851f44627cc3da8672b013d3017:public/models/luna-v2.glb > "$w/Main.glb"
python3 "$r/shape.py" "$w/Main.glb" "$w/Relief.glb"
python3 "$d/ease.py" "$w/Relief.glb" "$w/Ease.glb"
python3 "$r/verify_relief.py" "$w/Main.glb" "$w/Ease.glb"
python3 "$d/finish_luna.py" "$w/Ease.glb" "$w/Luna.glb"
cmp "$w/Luna.glb" public/models/luna-v2.glb
python3 "$d/verify_finish.py" "$w/Ease.glb" "$w/Luna.glb"
python3 "$d/verify_hems.py" "$w/Main.glb" "$w/Luna.glb"
node --test tests/luna-eye-contour.test.js tests/coach-outline.test.js tests/coach-picture.test.js tests/face-match.test.js
```

## 如何量

- [下顎輪廓](review/outline.svg)。#2416 在閉嘴的 45° 臉頰到下顎間轉折太早，離眼高 70.5 mm。兩邊在高 1419–1434 mm、距中線 47–66 mm 的區域內漸進往後調整，最大 0.339 mm。現在轉折在 71.0 mm，允許 71–77 mm。下巴前緣寬度、嘴型位移和眼睛不變。驗證八種表情、229 對接縫及唇片。
- 在頭皮三維座標取樣，順髮髻方向混合四種尺度的髮絲，用固定亂數種子 2371。只對暗髮區改 JPEG 亮度係數，兩組色差係數逐一核對。貼圖中權重大於 0.8 的區域，相鄰兩列亮度絕對差平均，頭頂 2.70 → 3.57，耳上 6.76 → 8.45。這是紋理的局部對比，清晰度另用渲染圖檢查。
- [小腿](review/calves.jpg) 左圖是 main，右圖是這版。選離地 110 和 450 mm 兩個橫切面，取左右各腿最內和最外的中點連線。330 mm 處的中點向外偏離量從 10.00／9.81 降至 4.26／4.07 mm。整圈平移，最大 6.03 mm。只移動 120–445 mm 之間的 521 個頂點，並對法線作反轉置變換。
- [短褲](review/cuffs.jpg) 上排是 main，下排是這版。從八塊 UV 區域的皮膚覆蓋率估計邊緣位置，用平滑曲線重畫。固定紅色通道 132，線性內插每列交點，量相鄰三點的二階差絕對值。平均／第 90 百分位 0.075／0.253 → 0.027／0.071 像素。此數字只描述貼圖。兩腿內側拼接處放大仍有些微高低差。
- 舊版 #2179 的射線檢查在基準及新版都曾報找不到交點。這裡保留原有取樣和判定，用雙精度頂點與水平面相交，兩版原色及換色各 1,360 條射線都只有一次衣料與皮膚的交界。原檢查腳本和專案門檻不變。
