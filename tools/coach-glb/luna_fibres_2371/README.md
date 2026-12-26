# Luna #2371 第三版

從 #2377 合併後的 `cdc17c3e` 連續重建。包括 [#2416 下顎與兩頰](../luna_relief_2371/README.md) 的變更。參考圖沿用 [正面](../luna_chin_2230/ai-front.png)、[45°](../luna_chin_2230/ai-45.png)、[側面](../luna_chin_2230/ai-side.png)。

## 在專案根目錄重建

Python 3.12、NumPy 1.26.4、SciPy、OpenCV、Pillow 和 jpeglib 1.0.2。所有輸入都在這個版本庫，無額外貼圖。每一步取下唇片並在最後放回原位置。檔案指紋記在 [luna-source.json](../../../public/models/luna-source.json)。

```sh
set -eu
r=tools/coach-glb/luna_relief_2371
d=tools/coach-glb/luna_fibres_2371
w=$(mktemp -d)
git show 971e1714aeb9736c92099a34803e258d5ff438ba:public/models/luna-v2.glb > "$w/Main.glb"
python3 "$r/shape.py" "$w/Main.glb" "$w/Relief.glb"
python3 "$d/ease.py" "$w/Relief.glb" "$w/Ease.glb"
python3 "$r/verify_relief.py" "$w/Main.glb" "$w/Ease.glb"
python3 "$d/finish_luna.py" "$w/Ease.glb" "$w/Fibres.glb"
python3 "$d/lift.py" "$w/Fibres.glb" "$w/Luna.glb"
echo "f3fdd0ddfc44342b07f100d7d9666731de0c6da5df85d7079e06478f0635c51d  $w/Luna.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python3 "$d/verify_finish.py" "$w/Ease.glb" "$w/Fibres.glb"
python3 "$d/verify_hems.py" "$w/Main.glb" "$w/Luna.glb"
node --test tests/luna-eye-contour.test.js tests/coach-outline.test.js tests/coach-picture.test.js tests/face-match.test.js
```

## 接續 #2446

#2446 的 45° 下巴底部第 90 百分位是 3.01 mm。紅藍疊圖裡，下巴下緣偏低。保留左右寬度位移和深度，沿高度往上調整。中線附近最多上移 0.20 mm，兩側最多 0.44 mm，在離中線 34 mm 之前漸淡。最後焊回下巴接縫。固定高度的皮膚截面會因高度改變而改變。離地 1400 mm 的寬度由 #2377 的 61.0 變成 62.0 mm，1426 mm 處由 113.0 變成 114.0 mm。左右臉頰、髮絲、小腿和褲腳沿用 #2446 的調整。

## 如何量

- [下顎輪廓](review/outline.svg)。#2416 在閉嘴的 45° 臉頰到下顎間轉折太早，離眼高 70.5 mm。兩邊在高 1419–1434 mm、距中線 47–66 mm 的區域內漸進往後調整，最大 0.339 mm。現在轉折在 71.0 mm，允許 71–77 mm。下巴前緣寬度、嘴型位移和眼睛不變。驗證八種表情、229 對接縫及唇片。
- 在頭皮三維座標取樣，順髮髻方向混合四種尺度的髮絲，用固定亂數種子 2371。只對暗髮區改 JPEG 亮度係數，兩組色差係數逐一核對。貼圖中權重大於 0.8 的區域，相鄰兩列亮度絕對差平均，頭頂 2.70 → 3.57，耳上 6.76 → 8.45。這是紋理的局部對比，清晰度另用渲染圖檢查。
- [小腿](review/calves.jpg) 左圖是 main，右圖是這版。選離地 110 和 450 mm 兩個橫切面，取左右各腿最內和最外的中點連線。330 mm 處的中點向外偏離量從 10.00／9.81 降至 4.26／4.07 mm。整圈平移，最大 6.03 mm。只移動 120–445 mm 之間的 521 個頂點，並對法線作反轉置變換。
- [短褲](review/cuffs.jpg) 上排是 main，下排是這版。從八塊 UV 區域的皮膚覆蓋率估計邊緣位置，用平滑曲線重畫。固定紅色通道 132，線性內插每列交點，量相鄰三點的二階差絕對值。平均／第 90 百分位 0.075／0.253 → 0.027／0.071 像素。此數字只描述貼圖。兩腿內側拼接處放大仍有些微高低差。
- 舊版 #2179 的射線檢查在基準及新版都曾報找不到交點。這裡保留原有取樣和判定，用雙精度頂點與水平面相交，兩版原色及換色各 1,360 條射線都只有一次衣料與皮膚的交界。原檢查腳本和專案門檻不變。

## 看圖

- [正面側光、33°、45° 和 57° 微笑](review/side-light.jpg) 以及 [頭頂和耳上](review/hair.jpg) 都是上排 main、下排這版。
- [六視圖](review/confirm.jpg) · [深度圖](review/depth-map.png) · [橫切面](review/depth-cuts.png)。
- [正面](review/front.jpg) 、[45°](review/45.jpg) 及 [側面](review/side.jpg) 由左至右為 AI、這版、疊線、main。另看 [手機尺寸下閉嘴與說話](review/phone.jpg)。量測於 Linux Chromium、MediaPipe 0.10.21。Mac 的數字須在 Mac 上獨立複核。
