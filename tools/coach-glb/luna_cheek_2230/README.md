# #2230 後續試作（尚未合格，不是 PR）
基於 main 的 Luna（#2273 已合併，輸入 SHA-256: ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7）。僅保存可重做的試作程式；沒有替換 public/models/luna-v2.glb，沒有改量測門檻，也沒有變更 issue 交接狀態。

## 重做
從專案根目錄，Python 3.12，numpy 1.26.4、scipy、Pillow，C++17、libjpeg-turbo（實測 3.1.2）：
```sh
c++ -O2 -std=c++17 tools/coach-glb/luna_chin_2230/head_blocks.cpp -ljpeg -o /tmp/luna-head-blocks
python tools/coach-glb/luna_cheek_2230/refine.py public/models/luna-v2.glb /tmp/luna-cheek.glb /tmp/luna-head-blocks
node scripts/glb-ok.mjs /tmp/luna-cheek.glb
node scripts/coach-outline.mjs /tmp/luna-cheek.glb
npm run build
node tools/coach-glb/luna_chin_2230/full-head.mjs /tmp/luna-cheek.glb /tmp/luna-cheek-views
```
兩次在同一環境重建檔案位元相同：SHA-256 5a215a15a4ff89e74f9092aa502c564ca843019de21fdb41db52b40bc39ff991，12292144 bytes；glb-ok、coach-outline 通過。未做完其餘 1–8 項。這不是正式候選版。

## 目視結果與下一步
- 臉頰局部最大外移 1.8 mm，中央唇形與下巴基本保留；但是正面下頰仍不夠飽滿，離 AI 參照圖還有差距。
- 耳上前緣原本 S 形硬邊包含網格與頭皮貼圖兩部分。只移網格無法去除硬邊。改用同一頭皮附近的深棕髮流重採樣後變柔，但縫合處仍可看見人工紋路，不夠自然。
- 瀏海及鬢髮變深、數量減少並分組，仍有過直、部分髮絲被表面遮蔽而中斷的問題。
- 先前一次（非本檔）Linux 全圖比較，正面折角在 -3/0/+3° 分別為 15.8/16.5/17.2°，但 45° 下巴底下 P90 3.22 mm 超出 3.0 mm；不得當成最新試作已過。
- 保留本分支原始上線 GLB 和測試規則；繼續修正、完整重跑 docs/GLB_CHANGE.md、三視圖看過都合格才另開 PR，不合併。
