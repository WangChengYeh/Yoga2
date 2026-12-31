# 大肥魚的嘴型和裙襬（#3016）

以 #3015 的大肥魚為輸入。建模座標沿用正面原圖，每 1.72 公尺對應 1,222 像素。輸入檔的 SHA-256 固定在建模程式中，避免在不同拓撲上套用同一組頂點編號。

## 重建與檢查

在專案根目錄執行以下指令，使用 Node 22 和專案的 npm 依賴。

```sh
dir=tools/coach-glb/da-fei-yu-voice
tmp=$(mktemp -d)
git show c834c65e14fe2b04a1710ec1db8f2b640b4d749a:public/coaches/da-fei-yu.glb > "$tmp/base.glb"
node "$dir/build.mjs" "$tmp/base.glb" "$tmp/model.glb"
cmp "$tmp/model.glb" public/coaches/da-fei-yu.glb
node "$dir/check.mjs" "$tmp/base.glb" "$tmp/model.glb"
node "$dir/hem.mjs" "$tmp/base.glb" "$tmp/model.glb"
npm run coach -- public/coaches/da-fei-yu.glb
npm run check
```

更新模型時用 `node scripts/coach/reference.mjs` 重拍換裝參考圖，再用 `npm run build && node scripts/coach-picture.mjs da-fei-yu` 重拍選單圖。只保留大肥魚的輸出，核對教練清單的 SHA-256 前 12 碼、位元組數和快照測試的前 16 碼。

## 說話與唱歌

保留原始畫在臉上的口腔與舌頭，讓嘴部網格跟著不同母音伸縮。依新位置在原臉曲面內插深度與法線，保持鼻樑和下巴外緣不動。原臉範圍為中心左右各 69 像素、縱向 417 至 485 像素內。嘴部以外的形變位移為零。

| 通道 | 用途 | App 驅動上限 |
| --- | --- | ---: |
| mouthOpen | 張口 | 0.80 |
| mouthClosed | 閉合，預設為 1 | 1 |
| viseme_ee | 咿 | 0.55 |
| viseme_oh | 喔 | 0.85 |
| viseme_ou | 嗚 | 0.85 |
| mouthSmile | 休息時微笑 | 0.48 |

以原圖開口高度的 31% 作為說話基底，閉合時壓成一條微笑線。閉嘴時兩個網格測量點相距約 2 原圖像素，避免把三角形壓到零面積。沿用一般教練的控制方式，沒有加入 Luna 專用的 mouthNarrow。

`check.mjs` 載入 App 的說話及唱歌控制器，模擬音節、母音、休息及張閉重疊。以原始三角形法線和正面投影檢查 4,134 個受影響的面，並在左右 45° 檢查嘴部中央的 615 個面。1,246 組不同權重都通過。

![正面及左前 45 度嘴型](mouth.webp)

## 夜總會裙襬

原本裙布和蕾絲都直接跟隨左右大腿。App 為膝蓋增設半關節時會把部分裙襬權重重新分配到膝蓋和小腿，鄰近頂點的變形突然不連續。在原有 30 個關節之外，新增 Skirt.L 與 Skirt.R，分別繼承左右大腿的變換和原始反綁定矩陣。只有裙布與蕾絲改用這兩個輔助關節。從中間向兩側，依離中心 65 至 240 像素的距離，將原大腿權重的 7% 至 27% 平滑移回骨盆，減少側邊翹起。

`hem.mjs` 依〈甜心眨眼〉的 happy 舞段計時，從 26.2 到 28.5 秒以每秒 60 幀取樣，共 139 幀。每幀測量蕾絲外圈 124 條邊。拉伸倍率用每條邊目前長度除以該邊綁定姿勢的長度，毫米數以模型座標換算。

| 指標 | #3015 | 本版 |
| --- | ---: | ---: |
| 26.8 秒最長邊 | 95.19 mm | 32.10 mm |
| 26.8 秒最大拉伸 | 4.42 倍 | 1.28 倍 |
| 片段內最大拉伸 | 7.68 倍 | 1.54 倍 |

![同一段舞步的裙襬比較](skirt.webp)

[六個角度的確認圖](confirm.jpg)
