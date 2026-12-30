# Luna #2949 臉部深度與輪廓

接續 [戰士二式修正版](../luna_hip_2949/README.md)。使用 face_depth.py 的 Python 環境，固定 X，以閉嘴狀態計算 Z 向位移，並在下巴底面局部向上調整最多 1.6 mm。八個目標採 Claude 在 #2949 提出的設計值。圖上未提供精確 Y 座標，依原圖、舊深度與特徵估計高度，數值見 build.py 的 landmarks。中線由 2.9 改為 0.9 mm，和舊版 face_depth.py 預設值相差 2 mm。這是設計對照，不能當成真人統計標準。

在 Yoga2 根目錄執行以下指令。輸出寫進暫存目錄。Chrome 渲染前需 npm run build。

```sh
f=tools/coach-glb/luna_face_2949
r=$(mktemp -d)
git show 08bb1dccd:public/models/luna-v2.glb > "$r/base.glb"
python3 tools/coach-glb/luna_hip_2949/build.py "$r/base.glb" "$r/before.glb"
python3 "$f/build.py" "$r/before.glb" "$r/after.glb"
node scripts/glb-ok.mjs "$r/after.glb"
node scripts/coach-outline.mjs "$r/after.glb" --pictures tools/coach-glb/luna_chin_2230/ai-45.png,tools/coach-glb/luna_chin_2230/ai-side.png
python3 tools/coach-glb/face_depth.py "$r/after.glb" --before "$r/before.glb" --out "$r/full"
node tools/coach-glb/render_views.mjs "$r/before.glb" "$r/before"
node tools/coach-glb/render_views.mjs "$r/after.glb" "$r/after"
python3 tools/coach-glb/luna_chin_2230/lip_cover.py "$r/after.glb"
python3 tools/coach-glb/teeth_rays.py "$r/after.glb"
python3 "$f/compare.py" "$r"
open "$r/compare.html"
```

輸出 SHA-256 為 37b327dbb109fdc4f1a48ece0d884075d0b199bb55331318a1134ab7c5e2fcbd。以新表面的平滑深度梯度重建局部法線，在嘴唇邊緣和下巴底面混合原法線。same_but.py 以 --may 指明鼻部、唇緣、TeethPhoto [0/16] positions 和 LipPatch [0/20] 的 positions、NORMAL 變更。另有下巴下方與身體共用接縫的位移提示。共 6 項提示、0 項失敗。閉嘴遮片整體後移 1.9 mm，維持原來的收折點結構和口型位移。六種嘴形均未測到遮片穿出達 0.3 mm，閉嘴時牙齒可見取樣為零。

## 讀圖

[正面、45°、側面與深度](results/comparison.png)上排為修改前，下排為修改後。[深度圖](results/depth.png)以鼻尖為零，每條等高線相差 5 mm。用 #2956 的固定點與區間量測，和建模時的取樣高度略有不同，以下採驗收工具讀值。

| 距鼻尖往後（mm） | 右／左或中線 |
|---|---|
| 鼻側 | 24.0／23.5 |
| 臉頰 | 27.8／27.9 |
| 眼下 | 28.5／28.4 |
| 顴骨 | 33.8／34.1 |
| 鼻根 | 23.2 |
| 上唇 | 15.5 |
| 下巴 | 23.9 |

唇下凹比下巴後退 0.6 mm，落在 0.5 到 5 mm 內，仍比設計目標 2 mm 淺。法線與表面角度差 7.5°，上限 8°。保留微笑與閉嘴時兩側下巴的連續輪廓。

另看 [舊版三方深度圖](results/after-depth-map.png)和[水平剖面](results/after-depth-cuts.png)。這套比較量的是同一剖面上兩段之間的落差。上唇剖面 11.9 → 11.4 mm，與參考 12.3 mm 的差距增加。眼頭凹點維持 1.7 mm，參考 1.2 mm。

## 28fb7ccc 複核後

[近看眼下和下巴](results/detail.png) · [雙向斜側面](results/portrait.png)。保留中央的唇下凹，讓兩側下巴過渡到原有輪廓，降低眼下到鼻側的深度變化速度。最終模型再經 [肩寬、胸圍步驟](../luna_body_2952/README.md)。
