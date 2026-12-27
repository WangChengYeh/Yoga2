from pathlib import Path
import json, numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from compare_face import V, mp, read, detect

d = Path(__file__).resolve().parent
cfg = V.FaceLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(
        model_asset_path="public/models/face_landmarker.task"
    ),
    output_facial_transformation_matrixes=True,
    min_face_detection_confidence=0.4,
)
plt.rcParams.update({"font.family": "Hiragino Sans GB", "text.color": "#143c43"})
fig, axs = plt.subplots(2, 3, figsize=(13, 6.6), facecolor="#faf9f6")
fig.subplots_adjust(
    left=0.02, right=0.98, bottom=0.078, top=0.89, hspace=0.3, wspace=0.04
)
rows = {}
with V.FaceLandmarker.create_from_options(cfg) as m:
    for ax, (name, label) in zip(
        axs.flat,
        [
            ("idle", "閉嘴"),
            ("small", "輕聲  0.30"),
            ("mid", "試調  0.45"),
            ("big", "試調  0.60"),
            ("peak", "說話峰值  0.80"),
            ("test", "極限測試  1.00"),
        ],
    ):
        im = read(d / "mouth" / (name + ".png"))
        p = detect(m, im)["pts"]
        gap = abs(float(p[14, 1] - p[13, 1]))
        width = abs(float(p[291, 0] - p[61, 0]))
        rows[name] = dict(gap_px=gap, width_px=width, ratio=gap / width)
        ax.imshow(im[1010:1270, 444:876, ::-1])
        ax.axis("off")
        ax.set_title(label + "    %.1f%%" % (gap / width * 100), fontsize=15, pad=7)
fig.text(
    0.5,
    0.024,
    "百分比為正面圖的內唇間距 ÷ 嘴角寬度。0.30 至 0.80 沿用 Luna 說話時的閉唇混合，1.00 為完全解除閉唇的測試。",
    ha="center",
    fontsize=12,
)
fig.savefig(d / "mouth-comparison.png", dpi=140)
(d / "mouth.json").write_text(json.dumps(rows, indent=2))
print(rows)
