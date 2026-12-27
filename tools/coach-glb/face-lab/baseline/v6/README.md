# Luna V6 校正存檔

這兩個檔案供三視圖、說話動畫及網格檢查重現使用。網站讀取 public/models/luna-v2.glb，沒有指向這個目錄。

| 檔案 | 用途 | 產生方式 |
|---|---|---|
| [Luna-arc-v6.glb](Luna-arc-v6.glb) | 已預覽說話動畫的模型 | v6/build.py |
| [candidate.glb](candidate.glb) | 修正舌頭、唇齒間距和平滑法線，待外觀及獨立複核 | v6/release-check/finish.py |

在本目錄執行 `shasum -a 256 -c SHA256SUMS` 可驗證兩個存檔。[校正流程](../../README.md)會在另一個目錄重建模型。正式換模依 [GLB_CHANGE.md](../../../../../docs/GLB_CHANGE.md) 驗收。
