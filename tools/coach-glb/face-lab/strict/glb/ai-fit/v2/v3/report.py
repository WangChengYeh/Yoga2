import matplotlib

matplotlib.use("Agg")
from matplotlib import pyplot as plt, colors
from pathlib import Path
import numpy as np, json
import face_depth as fd

d = Path(__file__).resolve().parent
models = [d.parent / "Luna-AI-match-v2.glb", d / "Luna-depth-v3.glb"]
Z = [fd.depth(*fd.luna(str(p))) * 1000 for p in models]
plt.rcParams.update(
    {
        "font.family": "Hiragino Sans GB",
        "axes.unicode_minus": False,
        "text.color": "#143944",
        "font.size": 14,
    }
)


def at(z, x, y):
    return (z[(y - 1395) * 2, 180 - 2 * x] + z[(y - 1395) * 2, 180 + 2 * x]) / 2


def stats(z):
    a = lambda x, y: float(at(z, x, y))
    return dict(
        eye=a(30, 1505) - (a(30, 1495) + a(30, 1515)) / 2,
        cheek=a(30, 1480) - a(50, 1480),
        tip=float(np.max(z[150, 164:197])),
        bridge=float(np.max(z[200, 164:197])),
        tip_over_cheek=float(np.max(z[150, 164:197])) - a(30, 1470),
    )


data = {k: stats(z) for k, z in zip(["V2", "V3"], Z)}
print(data)
(d / "depth-mm.json").write_text(json.dumps(data, indent=2))
blue = colors.LinearSegmentedColormap.from_list(
    "depth", ["#0e3d7e", "#1b64be", "#338ced", "#84b9f3", "#cce3fd"]
)
X, Y = fd.X * 1000, fd.Y * 1000


def panel(ax, i, kind):
    ax.axis("off")
    if kind == "depth":
        val = Z[i] - np.nanmax(Z[1])
        ax.imshow(
            val,
            extent=(X[0] - 0.25, X[-1] + 0.25, Y[0] - 0.25, Y[-1] + 0.25),
            origin="lower",
            cmap=blue,
            vmin=-80,
            vmax=0,
        )
        ax.contour(
            X,
            Y,
            val,
            levels=np.arange(-80, 1, 5),
            colors="#132b4b",
            linewidths=0.55,
            linestyles="solid",
        )
        ax.set(xlim=(-77, 77), ylim=(1395, 1580))
    else:
        im = plt.imread(models[i].parent / (kind + ".png"))
        start = {"front": 90, "angle": 135, "side": 159, "other": 45, "open": 90}[kind]
        ax.imshow(im[321:1161, start : start + 700])


names = ["調整前  /  V2", "調整後  /  V3"]
labels = ["深度圖", "正面", "45°", "側面"]
kinds = ["depth", "front", "angle", "side"]
fig, axs = plt.subplots(4, 2, figsize=(11, 24), facecolor="#f7f6f2")
fig.subplots_adjust(
    left=0.065, right=0.983, bottom=0.022, top=0.963, wspace=0.02, hspace=0.024
)
for j, kind in enumerate(kinds):
    for i in range(2):
        ax = axs[j, i]
        panel(ax, i, kind)
        if j == 0:
            ax.set_title(names[i], fontsize=21, pad=12)
    axs[j, 0].text(
        -0.055,
        0.5,
        labels[j],
        transform=axs[j, 0].transAxes,
        rotation=90,
        ha="center",
        va="center",
        fontsize=19,
    )
fig.text(0.52, 0.008, "深度圖共用色階，越淺越靠前，每條等深線相隔 5 mm。", ha="center")
fig.savefig(d / "Luna-V2-V3.png", dpi=155)
plt.close(fig)
fig, axs = plt.subplots(1, 3, figsize=(15, 6.5), layout="constrained")
for i in range(2):
    panel(axs[i], i, "depth")
    axs[i].set_title(names[i])
ax = axs[2]
delta = Z[1] - Z[0]
im = ax.imshow(
    delta,
    extent=(X[0] - 0.25, X[-1] + 0.25, Y[0] - 0.25, Y[-1] + 0.25),
    origin="lower",
    cmap="RdBu_r",
    vmin=-2.5,
    vmax=2.5,
)
ax.set(xlim=(-77, 77), ylim=(1395, 1580), title="變化量  /  藍色內收・紅色前移")
ax.axis("off")
fig.colorbar(im, ax=ax, shrink=0.73, label="mm")
fig.savefig(d / "depth-change.png", dpi=155)
plt.close(fig)
fig, axs = plt.subplots(1, 3, figsize=(16, 5.4), layout="constrained")
for label, z, c in zip(
    ["MediaPipe", "Luna V2", "Luna V3"],
    [fd.depth(*fd.average()) * 1000, *Z],
    ["#87919c", "#b65a2f", "#006f79"],
):
    ys = np.arange(1495, 1516)
    v = np.array([at(z, 30, y) for y in ys])
    v -= np.linspace(v[0], v[-1], len(v))
    axs[0].plot(ys - 1505, v, label=label, c=c, lw=2.6)
    xs = np.arange(30, 51)
    v = np.array([at(z, x, 1480) for x in xs])
    axs[1].plot(xs, v - v[0], c=c, lw=2.6)
    yy = np.arange(1455, 1511)
    v = np.array([np.max(z[(y - 1395) * 2, 164:197]) for y in yy])
    axs[2].plot(v - at(z, 30, 1470), yy - 1470, c=c, lw=2.6)
for ax, t, x, y in zip(
    axs,
    ["眼區縱切  /  距中線 30 mm", "鼻側橫切  /  高度 1480 mm", "鼻樑與鼻尖  /  側面"],
    ["相對眼線高度 (mm)", "距中線 (mm)", "相對同版臉頰基準的前突量 (mm)"],
    [
        "相對上下端連線的前凸量 (mm)",
        "相對起點的前後位置 (mm)",
        "相對 1470 mm 切面的高度 (mm)",
    ],
):
    ax.set(title=t, xlabel=x, ylabel=y)
    ax.grid(alpha=0.16)
    ax.spines[["top", "right"]].set_visible(False)
axs[0].axhline(0, c="#677788", ls="--", lw=0.8)
fig.legend(
    *axs[0].get_legend_handles_labels(),
    loc="outside upper center",
    ncols=3,
    frameon=False,
)
fig.savefig(d / "profiles.png", dpi=140)
