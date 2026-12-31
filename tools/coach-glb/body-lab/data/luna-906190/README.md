# Luna 90／61／90 · 髖部動作試作

[前後圖](https://drive.google.com/file/d/1GwKFWo7wngHk2BtCaWbiwgRxxup4ikrK/view?usp=drivesdk) · [換邊圖](https://drive.google.com/file/d/1xj0MuOKdobg_LBbJ1jWt5QyNXzvqNDaI/view?usp=drivesdk) · [離線報告](https://drive.google.com/file/d/123zijh0WmxaMEabn9aNseJIE0iNBccBx/view?usp=drivesdk) · [深度圖](https://drive.google.com/file/d/1RBsRZ4tIVjyz-fAAY6spOlZxoT8gkVVY/view?usp=drivesdk) · [Drive 參考檔](https://drive.google.com/drive/folders/1MYe5Ju4WpFCD54FY64jwJkDwxcTOFDCe)。檔案沿用 Drive 權限。此資料集只記錄試作，未替換上線模型。

## 模型量測 LUNA

- [調整前](https://drive.google.com/file/d/1PSnOoP8pGW1Lx_Gh-V5hQ3FTmXyXazb6/view?usp=drivesdk) SHA-256 `f19fcfaa1198621b602864eb5bd65cd850d980e704d8701958b3b93e0926492b`
- [調整後](https://drive.google.com/file/d/1v3sikOUnKDeuYfbF_Ugz9cRkxxEA4lsj/view?usp=drivesdk) SHA-256 `1a09562ef3080693ffe82b93fac52981761d72b1978bc9aacca13b341451f02f`

[前截面](before.csv)、[後截面](after.csv)、[比例](proportions.csv) 來自 [Body Lab](../../measure.py)。T 姿勢的截面凸包周長，原始單位 mm。肩寬為肩關節中心間距。兩版胸腰臀均為 90.00／61.00／90.00 cm，肩頭寬比 1.900，頭部頂點、身體高度及骨架相同。調整外側曲面和蒙皮權重後，臀峰寬 31.99 → 32.80 cm，厚度仍為 20.89 cm。左右大腿中段圍 48.75／48.88 → 48.50／48.64 cm。

[動作明細](motion.csv) 採用 [bent-body](../../../../../tests/helpers/bent-body.js) 與 [leg-sides](../../../../../tests/helpers/leg-sides.js)，沿用 Yoga2 644d0a169 的教學姿勢。左右以 Luna 自身為準。8 次停留 × 2 側 × 3 指標，共 48 筆。圖片各標示該時點兩腿較大值。下表取各動作全部停留點及雙側最大值，非整段動畫逐幀最大值。

| 動作 | 取樣秒數 | 凹陷率前 | 凹陷率後 |
|---|---|---:|---:|
| 樹式 | 12、26、43、57 | 24.7% | 19.5% |
| 戰士二式 | 19.5、54.5 | 21.2% | 16.4% |
| 三角式 | 19.5、52 | 12.8% | 3.0% |

- hip-dent 為正投影中股骨軸到外側輪廓的距離比。沿髖至膝每 5% 取樣，計算 100 × (1 − 5–30% 段最小距離 ÷ 40–55% 段最大距離)，負值記零。
- hip-hump 為大腿上半段相隔 3 個取樣間距的最大外側收縮量，hip-knob 為局部輪廓對前後約 44 mm 兩點連線的最大凸出量。兩者單位 mm。部分時點的凸出值增加，仍通過專案的逐姿勢比較。三者只用於模型動作檢查。

## 選美資料與影像

[對照表](references.csv) 的兩個得獎組別取自 F. Leung、S. Lam、S. Sze（2001），[Cultural Expectations of Thinness in Chinese Women](https://doi.org/10.1080/106402601753454903)，Eating Disorders 9(4), 339–350，[全文](https://www.researchgate.net/publication/6922515_Cultural_Expectations_of_Thinness_in_Chinese_Women) Methods、Results 與表 2。香港小姐主辦方檔案中 1987–2000 共 10 屆有完整三圍的準決賽選手為 192 人。冠軍及最上鏡小姐各組的平均三圍來自 Results，原值依序為 33.7／23.3／34.4 與 33.5／23.5／34.8 英吋。乘以 2.54 換算 cm，腰臀比用平均腰圍除以平均臀圍。未按身高調整。沒有可比的大腿或小腿圍，未採用一般人口數據。

- 2024 環球小姐泳裝初賽，[PhilSTAR Life 圖輯](https://philstarlife.com/news-and-views/782308-gallery-miss-universe-2024-candidates-preliminaries-swimsuit-competition)，圖輯署名 Telemundo Entretenimiento / YouTube。[ref 1](https://drive.google.com/file/d/1u5SXjVxeFZkaaR5JUXNbBrA3d20J-pTa/view?usp=drivesdk)、[ref 31](https://drive.google.com/file/d/1ggM7UO85CcEBpWZstK6Xpk-rhSj9rklu/view?usp=drivesdk)、[ref 61](https://drive.google.com/file/d/1g1nyE5hXXZTHxbtZfcfsgWF5DRw4wZ9Z/view?usp=drivesdk)、[ref 91](https://drive.google.com/file/d/1l7dwab_b6qgYxEl0LASX9yV8K5VcvHGs/view?usp=drivesdk) 是四張影像參考，序號依圖輯不重複截圖順序。拍攝角度及步態不同，未用於推算周長或統計。
- 離線報告的 AI 造型參考取自 Yoga2 的 luna_legs_2232，附 [正面](https://drive.google.com/file/d/1Js2zDJRec_OtVG9PcOzwLykxNX7GMNOe/view?usp=drivesdk)、[側面](https://drive.google.com/file/d/17ijEJBzHrCtD97Ku2RY1NtN9qZa1ks3t/view?usp=drivesdk)、[背面](https://drive.google.com/file/d/1pXCHdY5B3MhZk0G3P0CNbYvot1vGCwv5/view?usp=drivesdk)。不是參賽者量測來源。

## 重跑

依 [Body Lab 環境](../../README.md) 安裝依賴，在專案根目錄下載兩個 GLB 後執行。重建所用的 GLB 製作程式及渲染腳本另存於 Drive。
```sh
d=tools/coach-glb/body-lab
a=$d/data/luna-906190
node "$a/measure-motion.mjs" 01-Luna-before.glb 02-Luna-motion.glb > /tmp/luna-motion.csv
diff "$a/motion.csv" /tmp/luna-motion.csv
python3 "$d/measure.py" 01-Luna-before.glb /tmp/luna-before
python3 "$d/measure.py" 02-Luna-motion.glb /tmp/luna-after
```

## 戰士二式膝窩前輪廓試作

[兩次停留量測](knee.csv) · [19.5 秒](https://drive.google.com/file/d/1cCiMaiJtqWXdpe-D68oRXPbzA3RkUQ-x/view?usp=drivesdk) · [54.5 秒](https://drive.google.com/file/d/10_s3s5Y_tyA2xf6vO4d-Zx51NrWgs3UQ/view?usp=drivesdk) · [試作 GLB](https://drive.google.com/file/d/1SlQFARMI5xXFcciSAFjxwqXSjVblYeHE/view?usp=drivesdk) · [原圖、重跑腳本與檢查紀錄](https://drive.google.com/file/d/1jv_P5EB17NzyBAT2tHCwc3ornQE5NbXF/view?usp=drivesdk)

以前述髖部調整後模型為起點。新模型 SHA-256 `21415e5db85cb7838bd302c30ab52a19ea2ce21b01764566ea00398f84aecf44`。胸腰臀仍為 90／61／90 cm，肩頭寬比 1.90。

Yoga2 644d0a169 的 knee-corner 看彎膝前緣，knee-inside 僅量彎曲小於 30° 的腿。另用正交鏡位量彎腿下緣。原圖 1080 × 840，54.5 秒先水平翻轉。從 y=300 向下找第一個與右下角背景 RGB 各通道差均不超過 24 的像素。取 x=420–574 的最大 y 減去 x=590–664 的最小 y，除以 2.08 px/mm，得到畫面投影落差。試作檢查以上述新版各自加 2 px 作回歸上限，僅適用相同鏡位和時點，沒有真人標準或全動畫驗證。未變更正式 CI。

## 高彎曲檢查

沿用上節兩個 GLB 與 Yoga2 的教學骨架。以下在倉庫根目錄執行，BEFORE 和 TRIAL 分別指定兩個模型路徑。

```sh
lab=tools/coach-glb/body-lab
node "$lab/flexion.mjs" "$TRIAL" --check
node "$lab/whole-motion.mjs" "$BEFORE" > before-motion.csv
node "$lab/whole-motion.mjs" "$TRIAL" > trial-motion.csv
python3 "$lab/review-motion.py" before-motion.csv trial-motion.csv
```

- [膝窩原版](flexion-before.csv) 和 [膝窩試作](flexion-trial.csv) 採用去重停留點，從 30° 起無上限。以髖、膝、踝所在平面投影，沿股骨從距膝 170 到 15 mm 每 1 mm 量大腿朝小腿側的厚度，取最大累積回落。越過角平分線或輪廓中斷即停止，少於 90 點須複核，少於 40 點不報落差。此值與固定鏡位的垂直落差定義不同。--check 比同側同時間試作基準，角度差超過 1° 或遮擋列為待複核，落差增加超過 2 mm 或漏項回傳 1，只有待複核回傳 2。
- [全身原版](motion-before.csv) 和 [全身試作](motion-trial.csv) 用全部課程停留中點，加上每 0.5 秒取樣中各關節相對站姿偏移至少 5° 的最大值時刻，取[兩版聯集](peak-times.json)。所有選中時點均測 Body 網格，不依關節角度排除。角度單位為度，取骨段夾角推算，含側向抬舉，非臨床屈曲角度。
- 三角面按第一頂點的最大權重骨骼分組。fold_deg 為共邊面的最大法向夾角。站姿面積至少 1 mm² 才算折角與面積變化。compressed 和 stretched 各為面積低於站姿 35% 和超過 200% 的面數。cross_pairs 以三角面邊穿過另一面計數，略過共享頂點、共面及距平面 0.05 mm 內的擦邊。跨區各記一次，不能跨區加總。standing_pairs 為站姿對照。
- [需複核清單](review.csv) 按課程、秒數及區域比對。折角增加 10°、壓縮或拉伸多 5 面、相交多 10 對、缺測皆回傳 2。這些是試作警示值，不能排除兩版共有的瑕疵。相交數不等於肉眼可見的穿模數，仍須看圖。只涵蓋 Body 網格與取樣時點，未接入正式 CI。
