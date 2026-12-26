# Luna 的背肩與領口（#2222）

從 #2218 合併後的成品重建。唯一要改的資料是 Body 貼圖。兩張 AI 參考圖沿用 #2218，斜側圖供 45° 比較，沒有校正過相機角度。沒有用這兩張圖重畫臉。

- [背肩前後對照](back.jpg) 使用同一鏡頭，依序為放下手臂、平舉、樹式舉高。
- [領口前後對照](neckline.jpg) 固定樹式、鏡頭和光線，分別顯示 Luna、ROXY、NOVA、沙灘隊友。
- [六視圖](confirm.jpg)、[斜側參考](ai-45.png)、[側面參考](ai-side.png)、[檢查紀錄](checks.md)。

## 重建

在專案根目錄執行。先依 [GLB_CHANGE](../../../docs/GLB_CHANGE.md) 安裝依賴，另需 C++17 和 libjpeg 開發檔。重現環境為小端序 Linux、Node 24.24.0、Python 3.12、NumPy 2.3.5、SciPy 1.17.0、Pillow 13.0.0 和 libjpeg-turbo 2.1.5。淺層 checkout 需包含下列來源 commit。

```sh
set -eu
d=tools/coach-glb/luna_top_2222
prev=tools/coach-glb/luna_mei_2179
work=$(mktemp -d)
git show fe9e462ca0cda14d1d7959c264ca808eced833c9:public/models/luna-v2.glb > "$work/source.glb"
c++ -O2 -std=c++17 "$prev/blocks.cpp" -ljpeg -o "$work/blocks"
for i in first second; do
  python3 "$d/build_top.py" "$work/source.glb" "$work/$i.glb" "$work/blocks"
done
cmp "$work/first.glb" "$work/second.glb"
echo "5ab123154695d9107ee82234fadb079c37b7102ee781db2636cea69b7114f6a7  $work/first.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python3 "$d/check_shoulders.py" "$work/source.glb" "$work/first.glb"
node "$d/check-collar.mjs" "$work/source.glb" "$work/first.glb"
node "$prev/check-sleeves.mjs" "$work/source.glb" "$work/first.glb"
node scripts/glb-ok.mjs public/models/luna-v2.glb
node scripts/coach-outline.mjs --record --pictures "$d/ai-45.png,$d/ai-side.png"
node --test tests/luna-eye-contour.test.js tests/coach-outline.test.js
node scripts/luna-contour.mjs "$work/source.glb" "$work/before"
node scripts/luna-contour.mjs "$work/first.glb" "$work/after"
cmp "$work/before/points.json" "$work/after/points.json"
npm run build && npm run test:pose-sheet -- --only y1-tree
```

## 做法與量法

1. 暫時移開最後的 LipPatch。用 Body 三角形和 UV 反算像素中心在原始身體表面的位置，保留其它 UV 島的占用資訊。背面用同一條三次樣條控制兩側袖口。沿肩向前走時同時採用高度和深度，避免在肩頂翻折。沿用附近的膚色與淡紫布色。
2. 在胸前與肩帶相接處描出領口弧線，從相鄰皮膚補回色調，保留原有明暗。只在空白 UV 邊界延伸少量顏色。兩區遮罩相交時重建會直接中止。用 #2218 的工具只替換有變動的 JPEG 區塊，最後放回原來的 LipPatch。輸出前逐一比對 JSON 結構及其餘 buffer view。
3. 背肩檢查從輸出貼圖取布色與皮膚交界，沿雙肩每隔 4 毫米取一組，共 20 組。量各側到中線的距離，報告左右差及寬度的最大二階差分。這是貼圖邊線的取樣，舉手後的外觀另看前後對照。
4. 領口檢查從重新解碼的貼圖取領口線內側 1.5 至 25 毫米的皮膚，交給遊戲原有的 `paintTexel`。統計混入上衣顏色超過一成及五成的取樣點。沒有改換色程式或原專案的測試條件。
