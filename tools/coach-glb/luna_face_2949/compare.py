"""Render a comparison page from two folders of render_views.mjs output."""

import sys
from pathlib import Path
from build import surface, xx, yy, mid, landmarks, sample
import numpy as np
import matplotlib

matplotlib.use("Agg")
from matplotlib import pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib import font_manager

root = Path(sys.argv[1])
fonts = {f.name for f in font_manager.fontManager.ttflist}
plt.rcParams.update(
    {
        "font.family": [
            next(
                f
                for f in ("Heiti TC", "Hiragino Sans GB", "Noto Sans CJK TC")
                if f in fonts
            ),
            "DejaVu Sans",
        ],
        "axes.unicode_minus": False,
        "font.size": 12,
        "axes.edgecolor": "#d8dfe4",
        "text.color": "#193247",
        "xtick.color": "#537084",
        "ytick.color": "#537084",
    }
)
blue = LinearSegmentedColormap.from_list(
    "z", ["#0d376b", "#245c9c", "#4a94d0", "#9bc7ed", "#eff8ff"]
)
zs = [surface(root / (f + ".glb")) for f in ["before", "after"]]
fig, axes = plt.subplots(1, 2, figsize=(11.4, 6.65), layout="constrained", sharey=True)
for ax, z, name in zip(axes, zs, ["調整前", "調整後"]):
    d = np.where(z > 0, z.max() - z, np.nan)
    im = ax.pcolormesh(
        xx - mid, yy, d, cmap=blue.reversed(), vmin=0, vmax=65, rasterized=True
    )
    ax.contour(
        xx - mid, yy, d, levels=np.arange(0, 70, 5), colors="#17394e", linewidths=0.64
    )
    ax.set(xlim=(-78, 78), ylim=(1398, 1574), aspect="equal", xlabel="距中線  (mm)")
    ax.set_title(name, pad=12, fontsize=17)
    for i, (_, a, b, t) in enumerate(landmarks):
        for x in set([-a, a]):
            ax.scatter(
                x, b, s=36, c="#ed7846", edgecolors="white", linewidth=0.8, zorder=4
            )
axes[0].set_ylabel("模型高度  (mm)")
fig.colorbar(
    im,
    ax=axes,
    shrink=0.78,
    label="相對鼻尖向後的距離  (mm)    /    每條等深線相差 5 mm",
)
fig.savefig(root / "depth.png", dpi=170)
plt.close(fig)
html = """<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#f7f8f7;color:#183449;font:26px Arial,"PingFang TC";width:2320px;padding:24px;box-sizing:border-box}
header{height:76px;display:flex;align-items:center;justify-content:space-between;font-weight:bold;font-size:34px}header span{font-size:22px;font-weight:normal;letter-spacing:1px}
section{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
div{position:relative;height:644px;overflow:hidden;background:#e3e4e2}
img{width:100%;position:absolute;top:-103px}
b{text-align:center;line-height:52px;color:#345}
i{position:absolute;top:14px;left:14px;font:600 21px Arial,'PingFang TC';background:#324d64;color:white;padding:7px 16px;border-radius:4px}
.after i{background:#00766b}
div.map{background:white;display:flex;align-items:center;justify-content:center}
.map img{top:0;width:auto;height:100%;left:0}
footer{height:52px;display:flex;justify-content:space-between;align-items:end;font-size:22px;color:#426176}
</style><header>LUNA　 /　臉部深度調整　 01 <span>正交投影　 ·　 閉嘴靜止　 ·　 相同光線與比例</span></header><section>
<b>正面</b><b>45°</b><b>側面</b><b>深度圖　 /　 等高距 5 mm</b>"""
for key, title, z in zip(["before", "after"], ["調整前", "調整後"], zs):
    for pose in ["front", "deg45", "side"]:
        html += f'<div class="{key}"><img src="{key}/{pose}.png"><i>{title}</i></div>'
    fig = plt.figure(figsize=(5.62, 6.44))
    ax = fig.add_axes([0, 0, 1, 1])
    d = np.where(z > 0, z.max() - z, np.nan)
    ax.pcolormesh(xx - mid, yy, d, cmap=blue.reversed(), vmin=0, vmax=65)
    ax.contour(
        xx - mid, yy, d, levels=np.arange(0, 70, 5), colors="#17394e", linewidths=0.74
    )
    ax.set(xlim=(-80, 80), ylim=(1397, 1580), aspect="equal")
    ax.axis("off")
    fig.savefig(root / (key + ".png"), dpi=140)
    plt.close(fig)
    html += f'<div class="map {key}"><img src="{key}.png"></div>'
html += "</section><footer><span>同一身體模型　 /　 只調整前後深度與表面法線</span><span>深度以鼻尖為零　 ·　 淺色靠前，深色靠後</span></footer>"
(root / "compare.html").write_text(html)
