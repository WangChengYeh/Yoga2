# Luna 的腿部輪廓（#2232）

在 #2230 的模型上調整雙腿。三張全身參照圖都是 AI 生圖，包含髮髻和足底。站姿圖由左至右是 AI 參照、原模型與修改後模型。疊圖以紅色虛線標示 AI 輪廓，藍色和綠色分別是原模型和修改後模型。

| 視角 | AI 參照 | 全身對照 | 輪廓疊圖 |
| --- | --- | --- | --- |
| 正面 | [參照圖](ai-front.png) | [三者並排](standing-front.jpg) | [腿寬](legs-front.jpg) |
| 側面 | [參照圖](ai-side.png) | [三者並排](standing-side.jpg) | [前後厚度](legs-side.jpg) |
| 背面 | [參照圖](ai-back.png) | [三者並排](standing-back.jpg) | [腿寬](legs-back.jpg) |

[深蹲](pose-squat.jpg)、[戰士二式](pose-warrior.jpg)、[弓步](pose-lunge.jpg)、[樹式](pose-tree.jpg)、[前彎](pose-fold.jpg)各有左右膝兩列。每列依序為修改後全身、修改前膝部、修改後膝部。左右依 Luna 自己的方向。各列註明課程與定格時間。

## 重建

從專案根目錄執行，淺層 checkout 要先取得下列來源 commit。依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 安裝專案依賴。建模用 Python 3、NumPy、SciPy 和 Pillow。下列指令用同一份輸入重建兩次，逐位元比對結果，並驗證修改範圍與每個定格的三角面。

```bash
set -eu
dir=tools/coach-glb/luna_legs_2232
work=$(mktemp -d)
git show 4d49fe0acdc982d588c89c28848dd06774322f45:public/models/luna-v2.glb > "$work/before.glb"
for name in after repeat; do
  python3 "$dir/build_legs.py" "$work/before.glb" "$work/$name.glb"
done
cmp "$work/after.glb" "$work/repeat.glb"
cmp "$work/after.glb" public/models/luna-v2.glb
node "$dir/validate_legs.mjs" "$work/before.glb" "$work/after.glb" > "$work/validation.json"
cat "$work/validation.json"
```

來源 SHA-256 為 `8234ed3944c0f9641866102291e7e46d8c98d46216ac11d9e51857df62d3b2b4`。程式預設核對這個值。[來源紀錄](../../../public/models/luna-source.json) 的 `luna_legs_2232_finish` 接續 `luna_head_2230_finish`。直接更新成品的兩個緩衝區，沿用原本的貼圖、接縫、頭身焊接與最後一片 LipPatch。

## 修改與保護範圍

- 在靜止模型離地 147 至 650 mm 之間，以左右腿共同的中心與截面樣條控制寬度、前後厚度。只改 Body 頂點的 X、Z 和法線。雙側使用同一套鏡像位移，保留來源網格既有的微小差異。
- 大腿上段增加股四頭肌的弧度，膝蓋上方保留內側肌肉的起伏。髕骨以離地 454 mm 為中心，配合下方髕腱和兩側淺凹。膝蓋後內側降低位移，避免屈膝時擠壓。
- 原模型的小腿最寬處已在上段，這次增加小腿肚的後側弧度、收進膝下，往踝部漸縮。按變形梯度的逆轉置矩陣轉動原始平滑法線。源碼的 `centre` 和 `profile` 數值以毫米為單位。
- [逐面檢查](validation.json) 比對兩個 GLB，只有指定區間的頂點位置 X、Z 和法線可有不同。所有高度、腳掌、褲管邊緣、頭部、骨架、權重、表情、頂點顏色和貼圖都要保持原值。每個受影響的三角面須完整位於腳掌權重上界 122 mm 與褲管下界 685 mm 之間。相同位置的 UV 接縫頂點修改後仍要重合。
- 靜止時與每個動作定格時，逐面比較新舊模型的法線方向與面積。若方向點積不大於零就停止。這個檢查只能發現相對原模型的翻面或退化。衣物穿透及屈膝時的外觀另看動作圖。

## 重做對照圖

沿用上面的 `dir` 和 `work`。使用 Chrome 或 Chromium，可設定 `CHROMIUM_BIN`。圖表需要 Noto Sans CJK TC 的 Regular、Bold 字型集合。若未安裝 sharp，可將它裝在臨時目錄。

```bash
npm run build
npm install --prefix "$work/boards" --no-package-lock --no-save sharp@0.35.6
NODE_PATH="$work/boards/node_modules" bash "$dir/render-boards.sh" \
  "$work/before.glb" "$work/after.glb" "$work/run"
```

`legs.mjs` 的 `standing` 模式只放低雙臂，確認髖、膝、踝與趾根的位置維持原值。`holds` 模式用遊戲的動作函式，在課程定格時段中點拍攝。兩個版本使用同一組鏡頭參數。原始圖與關節投影分別寫入 `$work/before` 和 `$work/after`。`boards.cjs` 製作全身與五組動作並排圖。`leg_profile.py` 產生三張疊圖和 [量測數值](legs.json)。

## 站姿腿部輪廓

先用同一份 `legs.mjs` 產生修改前後的站姿圖。下列指令讀取三張 `ai-*.png` 及兩組 900 × 1740 的 `front.png`、`side.png`、`back.png`，輸出三張疊圖和 `legs.json`。需要 NumPy、SciPy、Pillow 和 Noto Sans CJK TC。僅量測時加 `--numbers-only` 可省略字型。

```sh
python3 "$dir/leg_profile.py" "$dir" "$work/run/before" "$work/run/after" "$work/run/result"
```

每張 AI 圖從髮頂到足底等比例換算為 #2230 的 1646.417 mm。正交渲染每像素對應 1 mm。兩者對齊地面，水平方向用離地 125 至 150 mm 處所有輪廓邊線的平均位置對齊 AI 與舊模型。新模型直接沿用舊模型的位置。只有側面的模型左右翻轉，兩腿的間距和角度都維持原樣。

每列像素任一色頻與背景相差大於 24 階就視為前景。正背面取最寬的兩段，側面取最寬的一段量雙腿重疊後的厚度。每隔 1 mm 取樣，以標準差 4 mm 的高斯濾波降低像素鋸齒。正背面的寬度曲線為左右腿均值。寬度誤差先分腿取絕對差再平均，輪廓水平距離則按每條邊計算。兩項誤差都取離地 140 至未滿 650 mm 的平均。AI 的視角和站距會影響結果，這些數值是投影估計值，無法直接代表三維尺寸。小於一個像素的差異不宜過度解讀。

小腿最寬點在離地 200 至 389 mm 搜尋，膝下最窄點在 390 至 470 mm 搜尋。峰高百分比以模型的踝關節 68.15 mm 為起點，膝關節 453.7 mm 為終點。小腿收束量取峰值減去離地 150 mm 的寬度，另記往下變寬的累計值。大腿收束量取離地 650 和 500 mm 的寬度差。側面膝蓋凸度以離地 400 和 500 mm 的膝前輪廓連線為基準，量離地 454 mm 處向前的水平距離，並記錄區段內最大凸度和高度。

## 專案檢查與頭部交接

依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 完成專案檢查。第 7 項沿用 #2230 的 [斜側](../luna_chin_2230/ai-45.png) 和 [側面](../luna_chin_2230/ai-side.png) 頭部參考圖。第 8 項另加 [正面](../luna_chin_2230/ai-front.png)，由 Agent 1 在 Mac 上重新量測、查看並排圖與手機畫面，分別記錄到 `luna-match.json` 和 `luna-looked.json`。

```bash
headref=tools/coach-glb/luna_chin_2230
node scripts/coach-outline.mjs --record --pictures "$headref/ai-45.png,$headref/ai-side.png"
```

Agent 1 量測整個頭的指令如下。

```bash
node tools/coach-glb/render_views.mjs public/models/luna-v2.glb "$work/head" --smile
python3 tools/coach-glb/compare_views.py "$work/head" \
  --pic-front "$headref/ai-front.png" --pic45 "$headref/ai-45.png" \
  --pic90 "$headref/ai-side.png" --record
```

本次的[檢查紀錄](checks.md)、[量測方法](METHODS.md)、[定格取樣與關節差距](boards.json)、[六視圖](confirm.jpg)與[手機尺寸 App](phone.png)可供複查。#2230 的正面髮頂和下顎仍超限，需等頭部修正及 Agent 1 複核後才能合併。若輸入模型換版，須重新確認來源指紋、重建並重新量測。
