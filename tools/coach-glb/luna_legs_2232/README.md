# Luna 的腿部輪廓（#2232）

在 [#2272](https://github.com/WangChengYeh/Yoga2/pull/2272) 的頭部模型上調整雙腿。三張全身參照圖都是 AI 生圖，包含髮髻和足底。站姿圖由左至右是 AI 參照、原模型與修改後模型。疊圖以紅色虛線標示 AI 輪廓，藍色和綠色分別是原模型和修改後模型。

| 視角 | AI 參照 | 全身對照 | 輪廓疊圖 |
| --- | --- | --- | --- |
| 正面 | [參照圖](ai-front.png) | [三者並排](standing-front.jpg) | [腿寬](legs-front.jpg) |
| 側面 | [參照圖](ai-side.png) | [三者並排](standing-side.jpg) | [前後厚度](legs-side.jpg) |
| 背面 | [參照圖](ai-back.png) | [三者並排](standing-back.jpg) | [腿寬](legs-back.jpg) |

[深蹲](pose-squat.jpg)、[戰士二式](pose-warrior.jpg)、[弓步](pose-lunge.jpg)、[樹式](pose-tree.jpg)、[前彎](pose-fold.jpg)各有左右膝兩列。每列依序為修改後全身、修改前膝部、修改後膝部。左右依 Luna 自己的方向。各列註明課程與定格時間。

[檢查紀錄](checks.md) · [遊戲六視圖](confirm.jpg) · [手機尺寸](phone.png) · [拍照與輪廓量測](METHODS.md)

## 範圍

這次直接讀取新頭部 PR 的模型，沒有套用 #2250 的腿。原本三張全身 AI 圖保留作為身形參照。頭部取自 [#2230 的三張人像與檢查](../luna_chin_2230/README.md)。

- 以左右腿共用的樣條曲線調整離地 147–650 mm 的裸腿。大腿向前與內側增加厚度，保留樹式足部貼靠的內側。膝下略收，增加上段小腿肚的弧度，到足踝前回到原來的位置。使用變形梯度的逆轉置移動原本的平滑法線。
- 膝蓋骨中心在離地約 454 mm。先對未變形的三角面取樣，在 Body 圖集上沿髕骨、兩側凹處、下緣和肌腱畫出淺色差。僅替換指定的 JPEG 區塊。幾何位移和貼圖使用同一個膝部座標系。
- [驗證程式](validate_legs.mjs)比對所有資料區段、綁定和三角面。除 Body 的位置、法線和貼圖以外，各區段內容必須相同。位置只允許改變指定範圍的 X 與 Z。另用 [leg_atlas.py](leg_atlas.py) 重建整張 Body JPEG 並核對未授權的像素與其他圖集。每個動作的三角面方向和面積另見[逐面檢查](validation.json)。

## 從頭部模型重建

在專案根目錄執行。需要 Python 3、NumPy、SciPy、Pillow、C++17、libjpeg 開發檔及 Node.js。來源 GLB 的 SHA-256 為 `6bc962033849de668844cd07dc61ad27ad1d35bccdbc02c772fc736db6886958`。重建時會驗證來源指紋。

```sh
set -eu
dir=tools/coach-glb/luna_legs_2232
work=$(mktemp -d)
git fetch origin 073f70428e996990d4a73b551d97a7ffaa65634d   # on a pull request's branch, not on main
git show 073f70428e996990d4a73b551d97a7ffaa65634d:public/models/luna-v2.glb > "$work/before.glb"
c++ -O2 -std=c++17 tools/coach-glb/luna_mei_2179/blocks.cpp -ljpeg -o "$work/blocks"
for name in after repeat; do
  python3 "$dir/build_legs.py" "$work/before.glb" "$work/$name.glb" "$work/blocks"
done
cmp "$work/after.glb" "$work/repeat.glb"
echo "ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7  $work/after.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
python3 "$dir/leg_atlas.py" "$work/before.glb" "$work/after.glb" "$work/blocks"
node "$dir/validate_legs.mjs" "$work/before.glb" "$work/after.glb"
node "$dir/check-tree.mjs" "$work/before.glb" "$work/after.glb"
```
