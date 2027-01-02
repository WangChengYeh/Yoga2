# Luna #3088 局部修正

![左側為 Sport 01，右側為修正後的同鏡位畫面](details.png)

以 96a307b1e 的 Sport 01 為底，保留預設運動服。六張局部圖取自 Three.js 使用實際教練載入器和姿勢程式的畫面。左右兩欄的鏡頭、時間、裁切和倍率相同。

- 左下巴在 45 度仍可從去貼圖渲染看到淺色三角。射線穿過嘴部外層及下巴，兩者的法線方向不連續。修正第 15 個索引的表面法線，臉部座標和七組嘴型保持原樣。另查兩側 25、45、60 度。
- 站姿短褲調整胯下弧頂、兩側褲口及側面前緣。UV、材質和顏色未改，褲口放大仍可見貼圖邊緣。相同位置的分離頂點一併移動。
- 樹式在屈膝 100 至 155 度間逐步修正抬腿側褲口。前彎在髖屈 50 至 90 度間柔化折線陰影，仍保留摺痕。動作修正在 luna-bend.js，Body Lab 離線比對在 c5/standing.mjs。以新版身型指紋啟用，切換姿勢時從基準值重算。
- verify.py 檢查 152 筆短褲頂點及 83 筆下巴法線的範圍，還原這些欄位後逐位元比較整份 GLB。沿用 Body Lab 胸、腰、臀截面高度 1152、1020、830 mm，前後周長均為 898.89、625.12、900.00 mm。另以 real-body.mjs 確認各部位量測表未變。
- 頭部與 AI 參考圖仍有六項差異，見 luna-match.json。沿用 GLB_TESTS.md 第四節判定，保留 ok=false。

## 重建與檢查

在儲存庫根目錄執行，使用 Body Lab 的 Python 環境、Node 和 Chrome。

```sh
set -e
d=tools/coach-glb/body-lab/local3088
out=$(mktemp -d)
git show 96a307b1e:public/models/luna-v2.glb > "$out/old.glb"
python3 "$d/build.py" "$out/old.glb" "$out/new.glb"
cmp "$out/new.glb" public/models/luna-v2.glb
python3 "$d/verify.py" "$out/old.glb" "$out/new.glb"
npm run build
node "$d/views.cjs" "$out/old.glb" "$out/before"
node "$d/views.cjs" "$out/new.glb" "$out/after"
node "$d/report.mjs" "$out" "$out/details.png"
node --test tests/luna-bend.test.js tests/petal.test.js tests/coach-picture.test.js
node scripts/luna-check.mjs --again "$out/new.glb" --may 'below the chin'
```
