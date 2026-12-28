# Luna V6 校正存檔

這些檔案供三視圖、說話動畫及網格檢查重現使用。網站讀取 public/models/luna-v2.glb，沒有指向這個目錄。

| 檔案 | 用途 | 產生方式 |
|---|---|---|
| [Luna-arc-v6.glb](Luna-arc-v6.glb) | 已預覽說話動畫的模型 | v6/build.py |
| [candidate.glb](candidate.glb) | 修正舌頭、唇齒間距和平滑法線，待外觀及獨立複核 | v6/release-check/finish.py |

在本目錄執行 `shasum -a 256 -c SHA256SUMS` 可驗證存檔。[校正流程](../../README.md)會在另一個目錄重建模型。正式換模依 [GLB_CHANGE.md](../../../../../docs/GLB_CHANGE.md) 驗收。

## glb-ok 沒過的規則

前兩個檔案都還不能換進 App，要修的寫在 [#2924](https://github.com/WangChengYeh/Yoga2/issues/2924)。每條規則的意思看 [COACH_GLB_OK.md](../../../../../docs/COACH_GLB_OK.md)。`tests/coach-samples.test.js` 會重量，這張表和量到的不一樣就不過。

| 檔案 | 沒過的規則 |
|---|---|
| `Luna-arc-v6.glb` | `face-light`、`chin-light`、`bust`、`crotch`、`calf` |
| `candidate.glb` | `face-light`、`chin-light`、`bust`、`crotch`、`calf` |
| `Luna-2924.glb` | 無 |

## #2924 下巴與頭頂修正

[Luna-2924.glb](Luna-2924.glb) 由 candidate.glb 重建。這是校正樣本，尚未通過正式換模驗收。左欄是 candidate，右欄為本次改動。

![同鏡頭側光](chin.png)
![三視角](head.png)

在專案根目錄執行，Python 環境沿用 [face-lab](../../README.md)。

```sh
d=tools/coach-glb/face-lab/baseline/v6
w=$(mktemp -d)
python3 "$d/repair.py" "$w/out.glb"
cmp "$d/Luna-2924.glb" "$w/out.glb"
node scripts/glb-ok.mjs "$w/out.glb"
node scripts/coach-outline.mjs "$w/out.glb"
node tools/coach-glb/render_views.mjs "$w/out.glb" "$w/views"
```

- 下巴表面沿局部平均法線平滑三次，跨 Body、Head 共用法線場，再焊接接縫，最後放回原唇片。Body 最低改動高度 1372 mm，最大位移 0.96 mm。九種嘴形 249 個接縫點的最大間隙增量為零。
- 眉上 1540 到 1660 mm 漸降，最高處下降 23.57 mm。下巴異常邊 38 → 0，臉部法線夾角 3.19° → 2.29°。身材三項分別為 0.7022、0.452、0.0512。輪廓檢查通過。
- 與線上 4c93d371 的[深度圖](depth-map.png)和[剖面](depth-cuts.png)使用閉嘴狀態。原有 AI 參照為[正面](../../../luna_chin_2230/ai-front.png)、[45°](../../../luna_chin_2230/ai-45.png)、[側面](../../../luna_chin_2230/ai-side.png)。
- 獨立工作目錄中分別換入兩個模型，跑 tests/luna-eye-contour.test.js、tests/luna-jaw-weld.test.js 和 tests/mouth.test.js。46 項中原候選檔 19 項未過，修後 18 項未過。剩下的是 12 項舊輪廓位置、4 項口側轉折、1 項固定高度帶接縫數和 1 項開口尺寸。三張舊 AI 圖另有 8 項超出界限。未改測試或門檻。
