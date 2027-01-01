# Luna 下顎輪廓及眼下光影 #2954

以 #3009 的 e6dd4aa8 為基準。中間版 K 保留 V6 五官和 J3b 七個嘴型。下顎左右的折點不同，從閉嘴位置計算附近法線，沿局部法線移動兩側表面，依原始網格高度分別漸入。右眼下方僅平順法線。唇片和中央唇下凹槽不變。下顎最大位移 0.72 mm，同一位置在頭部和身體使用相同的修正。原貼圖、UV 和唇片可以沿用。另用 same_but 驗證 249 個接點與九組嘴型。

| 量測 | #3009 | K |
|---|---:|---:|
| 閉嘴正面畫面左側最大折角，5 mm | 11.93° | 8.11° |
| 閉嘴正面畫面右側最大折角，5 mm | 13.70° | 8.48° |
| 微笑正面深度輪廓，8 mm | 17.9° | 18.0° |
| 下半臉相鄰法線平均夾角 | 2.90° | 2.88° |
| 下巴深度 | 23.9 mm | 23.9 mm |
| 唇下凹槽 | 0.6 mm | 0.6 mm |

兩種折角取樣不同。微笑逼近上限，沒有比原版更小。手機縮放與鋸齒還會受渲染解析度影響。眼下淡線沒有獨立量測門檻，須看近拍。這裡不把全臉法線平均角當作局部淡線的改善百分比。

![正面與斜側面](selected.png)
![眼下與臉頰](lines.png)

## 從專案根目錄重建

```sh
export PYTHONPATH=tools/coach-glb
J=$PYTHONPATH/face-lab/cheek2954
D=$(mktemp -d)
git show 8caf277db:public/models/luna-v2.glb > "$D/before.glb"
python3 "$J/build.py" "$D/before.glb" "$D/k.glb"
python3 "$J/build.py" "$D/before.glb" "$D/repeat.glb"
cmp "$D/k.glb" "$D/repeat.glb"
python3 "$PYTHONPATH/luna_arc_2371/rest.py" "$D/before.glb" "$D/k.glb"
python3 "$PYTHONPATH/same_but.py" "$D/before.glb" "$D/k.glb"
node scripts/glb-ok.mjs "$D/k.glb"
for label in before k; do
  node "$PYTHONPATH/render_views.mjs" "$D/$label.glb" "$D/$label"
  node "$PYTHONPATH/render_views.mjs" "$D/$label.glb" "$D/$label-smile" --smile
done
```

## 合併嘴型後的正式候選檔

J4 由 K 接續修正嘴角、母音和光影。下半臉相鄰法線平均夾角為 2.85°。用 check.py 逐側檢查閉嘴時的最大折角，另用正式深度圖量微笑。完整重建和圖表請見 [J4](../lips3001/README.md)。

![同角度 J3b 和 J4](face.png)

![眼下、下巴與側臉近看](details.png)
