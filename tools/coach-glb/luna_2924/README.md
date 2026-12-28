# Luna V6 下巴與髮髻修正 #2924

這個分支僅供獨立驗證，保留 V6 的臉型與嘴形。來源是 [candidate.glb](../face-lab/baseline/v6/candidate.glb)，SHA-256 以 build.py 為準。從 Yoga2 根目錄執行，使用 [face-lab](../face-lab/README.md) 的 Python 環境。

```sh
w=$(mktemp -d)
python3 tools/coach-glb/luna_2924/build.py "$w/out.glb"
shasum -a 256 "$w/out.glb"
node scripts/glb-ok.mjs "$w/out.glb"
node scripts/coach-outline.mjs "$w/out.glb"
node --test tests/luna-eye-contour.test.js tests/luna-jaw-weld.test.js tests/mouth.test.js
```

輸出 1a2aed0e35843acc9b782d20350db73a1d049fee0c5ca34184f75d1a361df560。程式暫時移開 LipPatch。眉上 1540–1660 mm 用平滑曲線降到原高度，頭頂降 23.57 mm。下巴以 3.8 mm 尺度估計法線，沿法線以 2.2 mm 尺度、0.55 權重平滑三次。微調頸後輪廓與顴頰過渡。跨 Body、Head 使用 4.4 mm 法線場，最後焊接、放回 LipPatch。保留所有紋理。

詳見 #2926 的圖與驗證記錄。正式換模尚需確認舊輪廓、嘴角轉折、嘴形尺寸、焊點高度帶和 AI 三視圖基準。沒有變更測試上限。
