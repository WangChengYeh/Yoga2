# C9 左腿彎曲實驗 · #2949

此處只提供可重建的候選模型、測試和比對圖。正式版仍以 public/models/luna-v2.glb 為準。

![膝蓋放大](zoom.png)
![同斜度疊圖與 116 個截面](left.png)

[搜狐舞台照](https://www.sohu.com/a/246135840_100162938) 採用 640×438 版本，SHA-256 為 77364a7bb63530f244f8dc063e62c1af812478466c36023db9577bac723f58da。只存量測資料 reference.json。髖點有遮擋，角度取二維估計。將 Luna 等比換算到 158 cm、固定相機與舞姿，依左腿膝心平移對齊。大腿向右 22.34°，小腿向右 4.88°。高跟鞋與赤足有差異。沒有從單張照片推算圍度。

左腿髖、膝、踝為 0、100、200。量測 60 至 175 沿腿軸法線的投影寬度，膝心前後 8% 平滑旋轉截線。C8 到 C9 的平均寬度誤差從 0.41 到 0.47 原圖像素，換來較平順的輪廓。依固定渲染裁切取 alpha 過半的兩側外緣，以原圖一像素標準差去鋸齒，再量前後各四像素割線的轉角。內側最大值從 14.55° 降為 8.33°，外側從 13.88° 降為 6.46°。回歸測試只適用這個固定左腿站位，不替代其他角度、深彎或正式驗收。

## 重建與驗證

從 Yoga2 根目錄執行。需要 Python 3、NumPy、SciPy、Pillow、Node、npm ci 和 Chrome。非 macOS 請設定 CHROMIUM_BIN。

```sh
p=tools/coach-glb/body-lab/c9
d=$(mktemp -d)
git show e7649d209:public/models/luna-v2.glb > "$d/C5S.glb"
bash "$p/build.sh" "$d/C5S.glb" "$d/C9.glb"
shasum -a 256 "$d/C9.glb"
bash "$p/report.sh"
```

C9 SHA-256 為 9039e9c601471effcdd63e89fc55fca29616bd72aaa4ea357df955377981592d。standing.py 從 C5S 建 C7。correct.py 依 C8 固定投影與座標微分，將平滑目標轉回網格位移並鏡射到另一腿，保留 C7 站姿。C8 與 C9 共用 lunaC8 欄位，單開 GLB 看不到動態變化。runtime.patch 僅供隔離試驗，基於 02bd82e88。15° 起開始套用，22–25° 全量，45° 歸零。未變更正式檢查。

在獨立測試工作樹內可重拍兩版。保留原始 C8 校準輸入，重拍輸出寫入暫存目錄。

```sh
export PYTHONPATH=tools/coach-glb:tools/coach-glb/body-lab
python3 "$p/standing.py" "$d/C5S.glb" "$d/C7.glb"
python3 "$p/c8.py" "$d/C7.glb" "$d/C8.glb"
git apply "$p/runtime.patch"
node "$p/render.mjs" "$d/C8.glb" "$d/C8"
node "$p/render.mjs" "$d/C9.glb" "$d/C9"
git apply -R "$p/runtime.patch"
cp "$p/"{test_c9.py,measure.py,reference.json,quality.py} "$d/"
(cd "$d" && python3 measure.py && python3 test_c9.py)
```
