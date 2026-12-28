# Luna V6 下巴與髮髻修正 #2924

App 現在的 Luna。保留 V6 的臉型與嘴形，外觀由 ChatGPT 在 #2924 定案。來源是 [candidate.glb](../face-lab/baseline/v6/candidate.glb)，SHA-256 以 build.py 為準。從 Yoga2 根目錄執行，使用 [face-lab](../face-lab/README.md) 的 Python 環境。

```sh
w=$(mktemp -d)
python3 tools/coach-glb/luna_2924/build.py "$w/out.glb"
shasum -a 256 "$w/out.glb"
node scripts/glb-ok.mjs "$w/out.glb"
node scripts/coach-outline.mjs "$w/out.glb"
node --test tests/luna-eye-contour.test.js tests/luna-jaw-weld.test.js tests/mouth.test.js
```

輸出 1a2aed0e35843acc9b782d20350db73a1d049fee0c5ca34184f75d1a361df560。程式暫時移開 LipPatch。眉上 1540–1660 mm 用平滑曲線降到原高度，頭頂降 23.57 mm。下巴以 3.8 mm 尺度估計法線，沿法線以 2.2 mm 尺度、0.55 權重平滑三次。微調頸後輪廓與顴頰過渡。跨 Body、Head 使用 4.4 mm 法線場，最後焊接、放回 LipPatch。保留所有紋理。

前後圖與驗證記錄在 #2926。

換上時改用這一版當基準的測試（容許誤差都不變）：輪廓轉折的位置與下巴終點、50 度和 52 度嘴角旁的轉折、說話時的開口、下巴接縫的高度帶。輪廓改掃到眼睛以下 140 毫米，因為這一版的下巴超過原來的 126 毫米。

已知的差別：三張 AI 參考圖是上一個臉型的，`luna-match.json` 有 8 項超過上限；50 度和 52 度閉嘴時，嘴角旁的輪廓比上一版多一個小轉折（1.0 到 2.5 毫米）。
