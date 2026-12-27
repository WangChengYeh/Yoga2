# Luna V6 校正存檔

這兩個檔案供三視圖、說話動畫及網格檢查重現使用。網站讀取 public/models/luna-v2.glb，沒有指向這個目錄。

| 檔案 | 用途 | 產生方式 |
|---|---|---|
| [Luna-arc-v6.glb](Luna-arc-v6.glb) | 已預覽說話動畫的模型 | v6/build.py |
| [candidate.glb](candidate.glb) | 修正舌頭、唇齒間距和平滑法線，待外觀及獨立複核 | v6/release-check/finish.py |

在本目錄執行 `shasum -a 256 -c SHA256SUMS` 可驗證兩個存檔。[校正流程](../../README.md)會在另一個目錄重建模型。正式換模依 [GLB_CHANGE.md](../../../../../docs/GLB_CHANGE.md) 驗收。

## glb-ok 沒過的規則

兩個檔案都還不能換進 App，要修的寫在 [#2924](https://github.com/WangChengYeh/Yoga2/issues/2924)。每條規則的意思看 [COACH_GLB_OK.md](../../../../../docs/COACH_GLB_OK.md)。`tests/coach-samples.test.js` 會重量，這張表和量到的不一樣就不過。

| 檔案 | 沒過的規則 |
|---|---|
| `Luna-arc-v6.glb` | `face-light`、`chin-light`、`bust`、`crotch`、`calf` |
| `candidate.glb` | `face-light`、`chin-light`、`bust`、`crotch`、`calf` |
