# Luna J4 嘴型與下顎修正（#3001、#2954）

使用者於 2027-01-01 授權同時更新 Luna 的播放係數。模型與 src/coach/watch/mouth.js 必須一起發布。臉部沿用 V6，身型沿用 C9，保留 #3009 貼圖與七個嘴型的名稱和順序。原始 mouthOpen、mouthClosed、mouthSmile 的位移均未修改。

## 重建與回歸

在專案根目錄安裝 GLB 工具的 Python 相依套件、npm ci、npm run build 後執行下列命令。需要 Chrome。腳本將輸出放在新的暫存資料夾，並驗證 SHA-256。

```sh
bash tools/coach-glb/face-lab/lips3001/reproduce.sh
node --test tests/mouth.test.js tests/lip-loop.test.js tests/sing-mouth.test.js tests/coach-picture.test.js
```

1. 由 8caf277db 的 #3009 GLB 開始。先以 [cheek2954](../cheek2954/README.md) 修正下顎及眼下法線。
2. build.py 讓嘴角落低、平衡左右高度，調整 viseme_ee、viseme_oh、viseme_ou、mouthNarrow。上、下唇和牙齒影像層一起移動，局部修正唇片及唇緣 UV。light.py 將下半臉相鄰朝向相近的法線按距離混合，尺度 3.2 mm，權重 55%。這一步不改位置或貼圖。
3. fit.py 以 1,176 組嘴型擬合收口量。J4 的圓唇向前突出，使用二次項及母音與張嘴的交互項。原播放參數套在新網格會讓實測周長落在 101.79–108.28 mm。重新擬合的係數見 [coefficients.json](coefficients.json)。
4. poses.mjs 使用實際控制器。平常說話 0.45、重音 0.60、咿 0.55、喔與嗚 0.85、微笑 0.48、收口上限 0.96。這些是各通道的使用範圍，不能把所有最大值同時套上。
5. verify.py 量 1,733 幀內唇周長、嘴角與開口，檢查變動三角面。周長 106.56–107.99 mm，左右嘴角高度差最大 0.233 mm，相對閉口最多上提 0.704 mm，未見新增翻面。cover.py 另測六個代表嘴型的唇片和牙齒投影，均未見穿出。這六幀不能代替所有可能的通道組合。

## 正面同尺度比較

![實測嘴型](Luna-J4.png)

[六種嘴型量測 CSV](measurements.csv) 使用 base_15 的內唇緣上下兩列，各取第 10–90 點。周長沿三維折線累加，寬度取水平跨度，高度取上下對應點的最大垂直差。

## 發布前完整驗收

從專案根目錄執行。將 REPEAT 替換為獨立重建的第二份模型路徑。允許的資料差異限口型、唇緣 UV、唇片法線及牙齒影像層位置。身體、骨架、權重、三角面和基礎張閉嘴通道沒有列入允許清單。

```sh
node scripts/luna-check.mjs --again "$REPEAT" --pictures tools/coach-glb/luna_chin_2230 --smile --may 'viseme_ee POSITION' --may 'viseme_oh POSITION' --may 'viseme_ou POSITION' --may 'mouthNarrow POSITION' --may 'Head [0/15] TEXCOORD_0' --may 'LipPatch [0/20] TEXCOORD_0' --may 'TeethPhoto [0/16] positions' --may 'mouth: outline and corners' --may 'LipPatch [0/20] NORMAL'
```
