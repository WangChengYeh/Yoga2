# Luna #2371 下巴與嘴角外側

以 #2377 已合併到 main 的 Luna 為輸入，SHA-256 為 `cdc17c3eb41563b678155ec4e2afefefcd38211f15784b62fc0262a6d686ed12`。沿用 [正面](../luna_chin_2230/ai-front.png)、[45°](../luna_chin_2230/ai-45.png)、[側面](../luna_chin_2230/ai-side.png) 三張 AI 圖。

[正面側光、33°、45°、57°、側面](review/cheeks.jpg) 上排是 #2377，下排是這次。閉嘴時嘴角外的陰影變淡，微笑時臉頰到耳前的亮暗變化較連續。正面下巴兩邊較飽滿，仍比參照窄。[深度圖](review/depth-map.png) · [四條橫切面](review/depth-cuts.png) · [輪廓](review/outline.svg)

## 從上一版重做

在專案根目錄執行。使用 Python 3.12、NumPy 1.26.4、SciPy、Pillow 和 OpenCV。先安裝專案依賴，再按照 [GLB 流程](../../../docs/GLB_CHANGE.md) 檢查、重新產生索引、邊框與教練縮圖。

```sh
set -eu
dir=tools/coach-glb/luna_relief_2371
w=$(mktemp -d)
git show b1581ab245bfdebe46d1836beb48eca36cff08f5:public/models/luna-v2.glb > "$w/Luna.glb"
for v in a b; do python3 "$dir/shape.py" "$w/Luna.glb" "$w/$v.glb"; done
cmp "$w/a.glb" "$w/b.glb"
python3 "$dir/verify_relief.py" "$w/Luna.glb" "$w/a.glb"
python3 tools/coach-glb/face_depth.py "$w/a.glb" --before "$w/Luna.glb" --out "$w/depth"
```

## 修形和檢查

1. 先取下 LipPatch。以 `face_depth.py` 的 x = 2.9 mm 為中線，下巴每邊最多加寬 0.97 mm，下顎另有 0.47 mm 的支撐。下巴中央最多下移 0.37 mm，沿側邊往後收，控制 45° 投影。
2. 兩頰共用一組九個高度、九個半徑的三次樣條曲面。嘴角和耳前漸淡。位移沿深度方向，以雙曲正切限制幅度。閉嘴時檢查每個三角面在原平面上的投影，限制嘴角壓縮時的變形量。法線用跨 12 mm 和 26 mm 的斜率與原法線混合，權重上限 0.58。
3. 把閉嘴時重疊的頂點成組移動，焊回 229 對下顎接點，最後放回原封的 LipPatch。保留全部貼圖、權重、骨架和嘴型位移。
4. `verify_relief.py` 逐項比對資料，檢查八種表情的三角面方向及面積、接縫、唇片遮蓋。用相隔 0.5 mm 的橫切面取樣比較左右，另量下巴前方皮膚的寬度。這個寬度取 z 大於 35 mm 的範圍，和參照圖上用臉部特徵點估出的比例分開報告。

| 模型量測，mm | #2377 | 本版 |
|---|---:|---:|
| 下巴前方寬度，y = 1395 | 43.0 | 45.0 |
| 下顎前方寬度，y = 1426 | 113.0 | 114.0 |
| 左右最大深度差，距中線 30–55，鼻下 | 1.176 | 0.074 |
| 同上，上唇 | 1.299 | 0.087 |
| 同上，嘴巴 | 1.432 | 0.184 |

鼻翼下方往後退仍是 9.3 mm，眼頭 1.8 mm。上唇和嘴巴的往後退量由 12.0、11.8 降為 10.7、10.6 mm。這兩條線在 30–55 mm 內兩側皆持續往後走。耳前逐漸接回原模型，最外側還有差異。

## 目視記錄

[正面](review/front.jpg) · [45°](review/45.jpg) · [側面](review/side.jpg) 都由左至右排列為 AI、這版、紅藍輪廓、#2377。三張圖取自 `compare_views.py` 的完整角度搜尋。[六視圖](review/confirm.jpg) · [小鎮閉嘴和說話](review/phone.jpg)。在 Linux Chromium、MediaPipe 0.10.21 看過。請在 Mac 複核同一份模型。
