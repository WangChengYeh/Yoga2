# Luna 髖、膝和腳踝（#2949）

從 #2948 的模型重建。座標用 GLB 原始空間的毫米，姿勢量測用 App 場景。使用 Python 3.14、NumPy 2.5.5、SciPy 1.18.1、Pillow 13.0.0、jpeglib 1.0.2。從儲存庫根目錄跑，保留來源檔。

```sh
d=tools/coach-glb/luna_hip_2949
out=$(mktemp -d)
git show 08bb1dccd:public/models/luna-v2.glb > "$out/base.glb"
python3 "$d/build.py" "$out/base.glb" "$out/new.glb"
python3 "$d/verify.py" "$out/base.glb" "$out/new.glb"
shasum -a 256 "$out/new.glb"
node scripts/bent-body.mjs "$out/new.glb"
node scripts/glb-ok.mjs "$out/new.glb"
npm run build
python3 "$d/views.py" "$out/base.glb" "$out/before"
python3 "$d/views.py" "$out/new.glb" "$out/after"
python3 "$d/preview.py" "$out/new.glb" "$out/narrow.glb"
python3 "$d/views.py" "$out/narrow.glb" "$out/narrow"
node scripts/glb-ok.mjs "$out/narrow.glb"
```

這是臉部修改前的中間檔。兩次重建的 SHA-256 都是 `7a0f53979d18cf6390374e31cdaaab8178127e27f48664048f8b2dc01fce2a41`。最後一行刻意檢查未採用的試版。

## 改動與限制

- 從手指、足底的密集區移出 477 條短邊的預算，細分臀、髖前、膝內側和踝後的長邊。接縫兩側一起細分，Body 頂點由 18,561 增至 18,606，全模型仍有 190,259 面。依表面轉向更新法線。
- 重新分配臀部、大腿根和腳踝的骨骼權重。腳趾從關節後 20 mm 到前 15 mm 平滑轉到 ToeBase。腰帶向未佔用的貼圖區延伸最多 10 px，遇相鄰區塊停止，只替換受影響的 796 個 JPEG 區塊。
- 固定拓撲的 same_but.py 會拒絕三角索引、關節索引、權重和頂點數變更。UV、頂點色及兩組嘴型陣列也因細分改變長度。verify.py 另檢查軀幹上部、頭、骨架、邊界、權重和嘴型位移，新增點的嘴型位移都是零。保留原檢查供複核。
- [全身](results/overview.png)的臀寬維持 336 mm，臀厚 213 → 211 mm，臀圍 934 → 930 mm。站姿局部有微調。完整量測見 [REAL_BODY](../../../docs/REAL_BODY.md)。
- [彎髖](results/seat.png)最大折角 32.8° → 17.7°。[腿部](results/hips.png)膝內側右／左 31.7／36.3 → 24.8／24.4 mm。大腿根內側 11.2／11.9 → 9.7／10.6 mm。髖外凹陷 18.5／18.9 → 17.7／19.1%，仍在範圍內。牛式髖前和[伸腳尖](results/feet.png)踝後仍見小轉折。
- [獨立髖距試驗，使用 4955395d3](results/spacing.png)只移動兩個髖關節中心，補償膝關節的局部座標，保持站姿網格。場景髖距約 233 → 168 mm，但臀部折角 30.5° 超過 20°，右大腿根突出 15.4 mm 超過 12 mm。沒有把這副骨架放進正式模型。

## 戰士二式複核

[原版、前次送審及這一版](results/warriors.png)。沿伸直腿的股骨投影，從髖中心往膝蓋取 0 到 210 mm，每 1 mm 量三角面邊界到軸的垂直距離。比較同一姿勢下的外輪廓。右腿 54.5 秒相對原版的平均／最大絕對差從 1.79／4.87 降至 0.52／1.88 mm，左腿 19.5 秒從 1.68／4.92 降至 0.39／1.16 mm。修正集中在骨盆與大腿的權重過渡和髖外側表面，膝內側、臀部折角維持達標。

```sh
git show 4955395d3:public/models/luna-v2.glb > "$out/review.glb"
node "$d/warrior.mjs" "$out/base.glb" "$out/review.glb" public/models/luna-v2.glb
```

[最後的臉部步驟與深度圖](../luna_face_2949/README.md)使用這一版身體。原有的 depth-map 和 depth-cuts 是只改身體時的紀錄。
