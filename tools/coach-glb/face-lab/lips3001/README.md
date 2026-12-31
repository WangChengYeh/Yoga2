# Luna J4 嘴型校正（#3001）

從 3029a7801 的 J3b 建立試作。SHA-256 為 3c493b88669f42db706d0bc443ed260073b0c808405bb047324c7dc3636211e4，13,054,516 bytes。模型與播放參數須配套。正式控制器歸 Claude，請勿將 J4 單獨換進使用 J3b 參數的網站。

![J3b 和 J4 正面近拍](Luna-J4.png)

### 調整範圍

沿用 V6 臉型及身體，保留七個通道順序，mouthOpen、mouthClosed、mouthSmile 的位移不變。以閉口位置定義口周局部場，修正嘴角高度，讓喔、嗚向前收圓。咿微調唇高，mouthNarrow 增加收角能力。重音在 open 0.60、closed 0.65 時，narrow 從 0 到 0.96 可縮短約 18.8 mm，舊版約 13.8 mm。調整牙齒影像層隨動與畫面右嘴角的 UV。貼圖檔、眼鼻、髮型、關節和身材不變。

### 播放端

fit.py 依內唇緣曲長擬合。新 LIP_LOOP 見 coefficients.json。除了舊式計算，將各母音的二次項與開嘴交互項加到 others，令 e、h、u 分別為 ee、oh、ou，x 為 mouthOpen。

```js
others += e*(k.ee2*e + k.xee*x) + h*(k.oh2*h + k.xoh*x) + u*(k.ou2*u + k.xou*x);
```

保留 NARROW_MOST 0.96。實測正常峰值 0.45、重音 0.60、mouthClosed 0.65–1、ee 0–0.55、oh 或 ou 0–0.85，單次一個母音。範圍指 poses.mjs 取樣路徑，未驗證任意混合。比較圖以歌唱「啊、我、步、霓」對應四個母音，重音取「好好！」第二字。畫面取自 Three.js 相同正交相機和光源。

### 重跑

在 Yoga2 根目錄備妥依賴、Chrome 和 Python 的 coach-glb 環境，執行下面指令。run.sh 在獨立暫存目錄生成 J3b 與 J4、預覽控制器、測量表及可離線瀏覽的 compare.html。保留正式檔案。

```sh
npm run build
bash tools/coach-glb/face-lab/lips3001/run.sh
```

base_15 第 10、11 列各取第 10–90 點。周長為上下兩條 3D 折線長度之和，寬取端點 X 差，高取最大 Y 間距。嘴角高度用上下緣平均減去中央平均。verify.py 檢查 1,733 幀的周長、左右差、上提量與修改面相對 J3b 同權重的翻面。cover.py 以六組實際權重跑唇片投影與牙齒射線檢查，另跑六種基礎開合。未覆蓋所有可能的 3D 自相交。

### V6 輪廓保護

![閉口三視圖](V6.png)

口周影響區在下顎兩側漸退為零。用 render_views.mjs --smile 另測正面深度，最大折角 17.9°，與 J3b 相同。圖中為閉口三視圖。嘴型比較使用不同的驅動係數，請勿把差異全部歸因於 GLB。

### 重現數值

使用 J4 試算係數的隔離環境通過 mouth、lip-loop、sing-mouth 共 17 項測試。唇周長 106.562–107.990 mm，最大左右高差 0.233 mm，單側上提最多 0.704 mm。喔、嗚、重音與閉口詳見 measurements.csv。這份檢查限於嘴型，正式 GLB 的發版檢查須另跑。
