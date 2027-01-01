# Luna J4 右肘

在《街頭女王》80.2–81.1 秒每 0.1 秒取樣。使用同一組 J4 頂點，跟著舞步轉向，投影到正面，座標四捨五入至微米。量中點到兩端連線的垂距。10be5a495 原版 4.29–4.45 mm。此視角暫用 2 mm 作回歸門檻，兩端投影相距需超過 15 mm。換模型拓撲或舞步要先重選點。這三個點不代表整條輪廓。

```sh
node --test tests/luna-elbow.test.js
# 可選，用 Lean 4.8.0 核對 JS 的判定及每一幀是否通過
node tools/coach-glb/body-lab/elbow/check.mjs > /tmp/LunaElbow.lean && lean /tmp/LunaElbow.lean
```

Lean 在同一批量化座標上用整數叉積平方驗算。舊例必須被拒絕。此檢查不涵蓋取點、Three.js 蒙皮或光照。下圖由 Chrome 使用同一個 GLB 渲染，正面及斜看 30°。

![右肘修正前後](right.png)
