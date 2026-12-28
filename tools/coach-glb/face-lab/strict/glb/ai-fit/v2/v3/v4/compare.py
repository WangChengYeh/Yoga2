from check import Z, section, pair, fd, d, np
import json
import matplotlib

matplotlib.use("Agg")
from matplotlib import pyplot as plt, colors

plt.rcParams.update(
    {
        "font.family": "Hiragino Sans GB",
        "axes.unicode_minus": False,
        "font.size": 13,
        "text.color": "#173946",
        "axes.edgecolor": "#bfcbd1",
        "xtick.color": "#465f69",
        "ytick.color": "#465f69",
    }
)
names = ["Luna  V3", "Luna  V4", "MediaPipe  參考網格"]
inks = ["#b64c26", "#007a68", "#365c9b"]
blue = colors.LinearSegmentedColormap.from_list(
    "depth", ["#102e56", "#1b64ae", "#459bce", "#90cce7", "#e1f3f8"]
)
fig, axs = plt.subplots(
    3, 3, figsize=(15, 13), gridspec_kw={"height_ratios": [1.75, 1, 1]}
)
fig.subplots_adjust(
    top=0.90, left=0.082, right=0.975, wspace=0.16, hspace=0.32, bottom=0.09
)
fig.suptitle("眼區深度與剖面比較", y=0.982, fontsize=23)
fig.text(
    0.5,
    0.938,
    "每張深度圖以各自的鼻尖為零，越淺越靠前。黃線為兩側縱切位置，白虛線為眼線高度。",
    ha="center",
)
X, Y = fd.X * 1000, fd.Y * 1000
out = {}
for i, (name, z, col) in enumerate(zip(names, Z, inks)):
    a, b, c = axs[:, i]
    back = z - np.nanmax(z)
    im = a.imshow(
        back,
        extent=(X[0] - 0.25, X[-1] + 0.25, Y[0] - 0.25, Y[-1] + 0.25),
        origin="lower",
        cmap=blue,
        vmin=-80,
        vmax=0,
    )
    a.contour(
        X,
        Y,
        back,
        levels=np.arange(-80, 0, 5),
        colors="#1b415b",
        linewidths=0.52,
        linestyles="solid",
    )
    a.axhline(1505, color="white", ls="--", lw=1.1)
    for x in [-30, 30]:
        a.plot([x, x], [1495, 1515], color="#ffca44", lw=3)
    a.set(xlim=(-85, 85), ylim=(1395, 1588))
    a.axis("off")
    a.set_title(name, fontsize=18, color=col, pad=9)
    curve = pair(z, 30)
    ys = np.linspace(-10, 10, len(curve))
    b.fill_between(ys, curve, 0, color=col, alpha=0.11)
    b.plot(ys, curve, color=col, lw=2.8)
    b.axhline(0, color="#6e818c", ls="--", lw=1)
    b.scatter(0, curve[20], color=col, s=45, zorder=5)
    b.set(
        xlim=(-10, 10),
        ylim=(-4, 2.6),
        xticks=[-10, -5, 0, 5, 10],
        yticks=[-4, -2, 0, 2],
    )
    b.set_title("眼線處   %+.2f mm" % curve[20], color=col, fontsize=16)
    line = fd.cut(z / 1000, 1.505)
    c.plot(X, line, color=col, lw=2.6)
    for x in [-30, 30]:
        c.axvline(x, color="#bb882a", ls="--", lw=1)
    c.set(
        xlim=(-60, 60),
        ylim=(-27, 24),
        xticks=[-60, -30, 0, 30, 60],
        yticks=[-20, -10, 0, 10, 20],
    )
    c.set_title("眼線橫切   /   1505 mm", fontsize=14)
    for ax in (b, c):
        ax.grid(alpha=0.16)
        ax.spines[["right", "top"]].set_visible(False)
    b.set_xlabel("眼線下方 ← 高度差 (mm) → 上方")
    c.set_xlabel("距臉部中線 (mm)")
    out[name] = {
        str(x): dict(
            left=float(section(z, -x)[20]),
            right=float(section(z, x)[20]),
            mean=float(pair(z, x)[20]),
        )
        for x in [25, 30, 35]
    }
axs[1, 0].set_ylabel("縱切  /  相對前凸量 (mm)")
axs[2, 0].set_ylabel("橫切  /  相對深度 (mm)")
fig.text(
    0.5,
    0.022,
    "縱切取距中線左右 30 mm 的平均值，以眼線上下各 10 mm 的端點連線為零。負值為凹，正值為凸。橫切以左右 30 mm 處平均深度為零。",
    ha="center",
    fontsize=12,
)
fig.savefig(d / "Luna-V3-V4-depth.png", dpi=155)
(d / "eyes-mm.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
print(out)
