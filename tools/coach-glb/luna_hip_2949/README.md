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

兩次重建的 SHA-256 都是 `810ff4207518d878b3d3b085cedfe7fcd5af08ac90b463c81b77f7f20f135788`。最後一行刻意檢查未採用的試版，會報兩項失敗。

## 改動與限制

- 從手指、足底的密集區移出 477 條短邊的預算，細分臀、髖前、膝內側和踝後的長邊。接縫兩側一起細分，Body 頂點由 18,561 增至 18,606，全模型仍有 190,259 面。依表面轉向更新法線。
- 重新分配臀部、大腿根和腳踝的骨骼權重。腳趾從關節後 20 mm 到前 15 mm 平滑轉到 ToeBase。腰帶向未佔用的貼圖區延伸最多 10 px，遇相鄰區塊停止，只替換受影響的 796 個 JPEG 區塊。
- 固定拓撲的 same_but.py 會拒絕三角索引、關節索引、權重和頂點數變更。UV、頂點色及兩組嘴型陣列也因細分改變長度。verify.py 另檢查軀幹上部、頭、骨架、邊界、權重和嘴型位移，新增點的嘴型位移都是零。保留原檢查供複核。
- [全身](results/overview.png)的臀寬維持 336 mm，臀厚 213 → 211 mm，臀圍 934 → 930 mm。站姿局部有微調。完整量測見 [REAL_BODY](../../../docs/REAL_BODY.md)。
- [彎髖](results/seat.png)最大折角 32.8° → 17.7°。[腿部](results/hips.png)膝內側右／左 31.7／36.3 → 24.8／24.4 mm。大腿根內側 11.2／11.9 → 12.0／9.6 mm，右側接近上限。髖外凹陷 18.5／18.9 → 19.4／20.0%，仍在範圍內。牛式髖前和[伸腳尖](results/feet.png)踝後仍見小轉折。
- [獨立髖距試驗](results/spacing.png)只移動兩個髖關節中心，補償膝關節的局部座標，保持站姿網格。場景髖距約 233 → 168 mm，但臀部折角 30.5° 超過 20°，右大腿根突出 15.4 mm 超過 12 mm。沒有把這副骨架放進正式模型。
