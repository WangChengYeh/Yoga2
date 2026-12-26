# Luna #2230 臉頰、額前髮絲與眼角

這份是當時的紀錄：做出來的是 [#2377](https://github.com/WangChengYeh/Yoga2/pull/2377) 那一版，不是現在 App 裡的 Luna，所以比的是那一版的指紋。哪一版是現在的，見[工具說明](../README.md)「哪個資料夾是現在的」。

三段接著做，每一段做什麼寫在 [luna-source.json](../../../public/models/luna-source.json) 的 `luna_cheek_2230_finish`、`luna_groom_2230_finish`、`luna_round_2230_finish`。

## 重建

在專案根目錄執行。套件見 [GLB 流程](../../../docs/GLB_CHANGE.md)第 0 節，另外要 C++17 編譯器和 libjpeg 開發檔。JPEG 編碼器的版本不同，指紋就可能不同。

```sh
set -eu
d=tools/coach-glb/luna_cheek_2230
w=$(mktemp -d)
git show af62ef8e465c1cac3d250bab83ee05bfb5dcf106:public/models/luna-v2.glb > "$w/Luna2273.glb"
c++ -O2 -std=c++17 tools/coach-glb/luna_chin_2230/head_blocks.cpp -ljpeg -o "$w/head_blocks"
python3 "$d/finish.py" "$w/Luna2273.glb" "$w/Luna2348.glb" "$w/head_blocks"
echo "6ae2cfa85f99afeb97cd389970ec87a8a76fe7c1701d5e7e2e79a89ab06db660  $w/Luna2348.glb" | shasum -a 256 -c
python3 "$d/groom.py" "$w/Luna2348.glb" "$w/Groomed.glb"
python3 "$d/round_face.py" "$w/Groomed.glb" "$w/Round.glb"
python3 "$d/refit.py" "$w/Round.glb" "$w/Luna.glb"
python3 "$d/verify_refit.py" "$w/Round.glb" "$w/Luna.glb"
echo "cdc17c3eb41563b678155ec4e2afefefcd38211f15784b62fc0262a6d686ed12  $w/Luna.glb" | shasum -a 256 -c
```
