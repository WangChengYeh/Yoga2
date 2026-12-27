import face_depth as fd, numpy as np
from pathlib import Path
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

for font in ["PingFang TC", "Heiti TC", "Hiragino Sans GB"]:
    if font in font_manager.get_font_names():
        plt.rcParams["font.family"] = font
        break
plt.rcParams["axes.unicode_minus"] = False
d = Path(__file__).resolve().parent
fig, axes = plt.subplots(1, 2, figsize=(12, 5), layout="constrained")
for label, mesh, color in [
    ("MediaPipe", fd.average(), "#3066ac"),
    ("Luna V2", fd.luna(str(d / "Luna-AI-match-v2.glb")), "#b84920"),
]:
    z = fd.depth(*mesh) * 1000

    def at(x, y):
        return (
            z[round((y - 1395) * 2), 180 + 2 * x]
            + z[round((y - 1395) * 2), 180 - 2 * x]
        ) / 2

    for x in (25, 30, 35):
        print(label, x, at(x, 1505) - (at(x, 1515) + at(x, 1495)) / 2)
    for y in [1485, 1480, 1475]:
        print(y, at(30, y) - at(50, y))
    a = axes[0]
    ys = np.arange(1495, 1515.1, 0.5)
    v = np.array([at(30, y) for y in ys])
    v -= np.linspace(v[0], v[-1], len(v))
    a.plot(ys - 1505, v, label=label, color=color, lw=2.5)
    a.scatter(0, v[20], color=color)
    a.text(0.6, v[20], f"{v[20]:+.2f} mm", color=color, va="center")
    a = axes[1]
    xs = np.arange(30, 51)
    v = [at(x, 1480) - at(30, 1480) for x in xs]
    a.plot(xs, v, label=label, color=color, lw=2.5)
    a.scatter(50, v[-1], color=color)
    a.text(
        49.5,
        v[-1],
        f"{v[-1]:.2f} mm",
        ha="right",
        va="bottom" if label == "MediaPipe" else "top",
        color=color,
    )
for a, title, xlabel in zip(
    axes,
    ["眼區縱切｜距中線 30 mm", "鼻側臉頰橫切｜高度 1480 mm"],
    ["相對眼線高度 (mm)    下方 → 上方", "距離臉部中線 (mm)    內側 → 外側"],
):
    a.set_title(title, pad=14)
    a.set_xlabel(xlabel)
    a.legend(frameon=False)
    a.grid(alpha=0.15)
    a.axhline(0, c="#798288", ls="--", lw=1)
    a.spines[["top", "right"]].set_visible(False)
axes[0].set_ylabel("相對上下端連線的前凸量 (mm)")
axes[1].set_ylabel("相對起點的前後位置 (mm)")
axes[1].set_ylim(-14, 1)
fig.suptitle("Luna V2  /  MediaPipe 參考網格      左右平均・正值朝前", fontsize=16)
fig.savefig(d / "profile-check.png", dpi=155)
