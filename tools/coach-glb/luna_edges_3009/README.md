# Luna　衣物邊緣 #3009

基準為 #2996 的 J3b（49339a92），候選檔 e6dd4aa8，13,201,200 bytes。只重建 Body 基色貼圖。先在站姿的三維表面找跨越衣物與皮膚的相鄰像素，按袖口高度或軀幹周向擬合曲線，再在邊界做約 1 mm 過渡並補足 UV 邊界。僅替換有改動的 JPEG 8×8 區塊，保留其餘量化係數。

## 同一把尺

使用 issue 原附的 cloth-edge.py。每 0.5 mm 取樣，比對 24 mm 視窗的三次平滑曲線。下表是最大偏差，單位 mm，門檻 ≤ 0.60。左右以 Luna 自身為準。這個指標量局部鋸齒，無法單獨驗證衣物位置、穿模或換裝。

| 邊界 | J3b | 修正後 |
|---|---:|---:|
| 前領口 | 0.21 | 0.21 |
| 右前袖口 | 1.23 | 0.39 |
| 右後袖口 | 0.49 | 0.49 |
| 左前袖口 | 1.18 | 0.29 |
| 左後袖口 | 0.47 | 0.47 |
| 前下襬 | 0.93 | 0.31 |
| 後下襬 | 0.40 | 0.27 |
| 前褲頭 | 1.36 | 0.26 |
| 後褲頭 | 0.66 | 0.27 |

## 重新產生

在專案根目錄使用已裝好 GLB 工具相依套件的 Python 環境，另裝 jpeglib==1.0.2。近拍使用 Chrome、專案 Three.js 和實際換裝程式。可用 CHROMIUM_BIN 指定 Chrome 執行檔。第一個量測預期會列出五條 BAD。

```sh
export PYTHONPATH=tools/coach-glb
K=tools/coach-glb/luna_edges_3009
D=$(mktemp -d)
git show c834c65e1:public/models/luna-v2.glb > "$D/base.glb"
python3 "$K/cloth-edge.py" "$D/base.glb"
python3 "$K/build.py" "$D/base.glb" "$D/one.glb"
python3 "$K/build.py" "$D/base.glb" "$D/repeat.glb"
cmp "$D/one.glb" "$D/repeat.glb"
python3 "$K/cloth-edge.py" "$D/one.glb"
for label in base one; do
  python3 tools/coach-glb/body-lab/texture.py check "$D/$label.glb" "$D/check-$label"
  node tools/coach-glb/render_views.mjs "$D/$label.glb" "$D/$label" --trim
done
python3 "$K/sheet.py" "$D"
```

### 山式 0 秒

![站姿](stand.png)

### 樹式 26 秒

![舉手](up.png)

### 候選檔換裝

![長褲、條紋和星星](wear.png)

## 回歸紀錄

乾淨主線 c834c65e1 和本版的 skin-ease、rig-legs、body-simulator、floor-contacts 各過 30/30。GLB 的 bufferView 只有第 6 個索引的 Body JPEG 不同。腰腹 UV 的色差提示由 11 降至 1，面內由 32 降至 21。胸背 UV 維持 2，面內由 47 降至 41。胸背面內最大色差由 30.41 升至 42.93，位於後下襬的布料與皮膚交界（4.07, 1071.03, −79.65 mm）。兩組近拍均未見原先的碎點。其他分區統計相同。色差提示包含設計上的顏色分界，不是鋸齒數量。

![站姿五視角](standing.png)
