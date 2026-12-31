# Luna 肩寬與胸圍（#2952）

接續 [#2949 的臉部與髖部](../luna_face_2949/README.md)。[同一站姿四視圖](results/body.png)由左至右為 1.86、1.90、1.95，採用中間的 1.90 版。[肩寬比例](results/proportions.csv)和[各截面](results/sections.csv)取自 Body Lab。

在 Yoga2 根目錄，先完成臉部 README 的重建，再用該步驟的 after.glb 執行下列命令。

```sh
python3 tools/coach-glb/luna_body_2952/build2952.py "$r/after.glb" "$r/out.glb"
python3 tools/coach-glb/body-lab/measure.py "$r/out.glb" "$r/measure"
shasum -a 256 "$r/out.glb"   # ee0df64579958eae72cde3e1c9ad7816024de98211fffe58a9de0501df558729
node scripts/glb-ok.mjs "$r/out.glb"
```

- 先重建 1.86 版，再將兩側肩關節和整條手臂各往外平移 3.331 mm，更新肩部局部座標和手臂鏈的逆綁定矩陣。骨骼階層、手臂長度、蒙皮權重和口型位移不變。肩關節間距 316.67 → 309.77 → 316.43 mm，頭部皮膚寬 166.54 mm，比例 1.901 → 1.860 → 1.900。此處量的是關節間距，不能直接和臀部外輪廓相比。
- 在胸點高度 1158 mm 以截面凸包周長為胸圍。以二分區間內的求根法求出橫向內收量，93.06 → 90.00 cm。保留胸點間距 131.31 mm、前後厚度 213.86 mm、胸下圍 74.56 cm，以及腰、臀和腿的截面。胸部前凸量 25.64 mm。頭部網格與身高不因這一步改變。
- 這是本角色的設計目標。若換來源檔，需重新量測胸點、肩關節與頭寬。臉部修正另看[放大圖](../luna_face_2949/results/detail.png)。

站姿雙手避開髖部。綁定姿勢從前臂往手腕逐漸上移至 2.4 mm。這項調整只在建立 1.86 底稿時執行一次，第二次調肩寬沿用原來的手腕位置。
