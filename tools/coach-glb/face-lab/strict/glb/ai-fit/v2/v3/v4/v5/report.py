from check import d, pair, section, Z, models, np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import csv, json

plt.rcParams.update(
    {
        "font.family": "Hiragino Sans GB",
        "axes.unicode_minus": False,
        "font.size": 13,
        "text.color": "#173946",
        "axes.edgecolor": "#c3d1da",
        "xtick.color": "#465f69",
        "ytick.color": "#465f69",
    }
)
xs = [25, 30, 35]
h = np.arange(-10, 10.01, 0.5)


def rms(a):
    return float(np.sqrt(np.mean(a**2)))


labels = ["Luna V4", "Luna V5", "MediaPipe 參考網格"]


def stats(z):
    errs = np.stack([section(z, x) - section(Z[2], x) for x in xs + [-i for i in xs]])
    profiles = {x: pair(z, x) - pair(Z[2], x) for x in xs}
    return dict(
        six_rmse=rms(errs),
        six_mae=float(np.mean(abs(errs))),
        six_max=float(np.max(abs(errs))),
        mean_profile_rmse={x: rms(v) for x, v in profiles.items()},
        max_profile_error={x: float(np.max(abs(v))) for x, v in profiles.items()},
        center=float(pair(z, 30)[20]),
    )


data = [stats(z) for z in Z[:2]]
print(data)
(d / "errors-mm.json").write_text(json.dumps(dict(zip(labels, data)), indent=2))
with (d / "sections-mm.csv").open("w") as f:
    w = csv.writer(f)
    w.writerow(["x_mm", "height_from_1505_mm", "v4_mm", "v5_mm", "reference_mm"])
    for x in [-35, -30, -25, 25, 30, 35]:
        w.writerows(zip([x] * 41, h, *[section(z, x) for z in Z]))
fig = plt.figure(figsize=(14, 10), facecolor="#fafaf7")
gs = fig.add_gridspec(
    2,
    2,
    height_ratios=[1.35, 1],
    left=0.08,
    right=0.97,
    bottom=0.108,
    top=0.865,
    hspace=0.43,
    wspace=0.18,
)
fig.text(0.08, 0.943, "Luna    /    眼窩縱向剖面", fontsize=23, weight="bold")
fig.text(
    0.08,
    0.903,
    "距臉部中線 25、30、35 mm 取樣，每條曲線為左右平均，負值表示凹入。",
    fontsize=13,
)
for j, (ax, x) in enumerate(
    zip(
        [
            fig.add_subplot(gs[0, :]),
            fig.add_subplot(gs[1, 0]),
            fig.add_subplot(gs[1, 1]),
        ],
        [30, 25, 35],
    )
):
    ax.axhline(0, color="#8393a2", lw=0.8)
    for i, c, l, w in [
        (0, "#c46032", "-.", 2.2),
        (1, "#007b70", "-", 3.3),
        (2, "#233954", "--", 2.2),
    ]:
        ax.plot(h, pair(Z[i], x), color=c, lw=w, ls=l, label=labels[i])
    ax.grid(alpha=0.14)
    ax.spines[["top", "right"]].set_visible(False)
    ax.set(
        xlim=(-10, 10), ylim=(-5, 2.25), xticks=range(-10, 11, 2), yticks=range(-5, 3)
    )
    ax.set_title(f"{x} mm", loc="left", fontsize=17, pad=10)
    a, b = [s["mean_profile_rmse"][x] for s in data]
    ax.set_title(
        f"全曲線 RMSE    {a:.2f} → {b:.2f} mm",
        loc="right",
        fontsize=13,
        pad=10,
        color="#00675c",
    )
    ax.set_xlabel("相對眼線高度 (mm)　下方 → 上方")
    if j != 2:
        ax.set_ylabel("相對深度 (mm)")
    if not j:
        fig.legend(
            *ax.get_legend_handles_labels(),
            loc="upper right",
            bbox_to_anchor=(0.98, 0.974),
            frameon=False,
            ncol=3,
            handlelength=3,
        )
fig.text(
    0.08,
    0.025,
    "每條剖面以眼線上下 10 mm 兩端的連線為零，每隔 0.5 mm 取樣。RMSE 為左右平均曲線相對參考網格的均方根誤差。",
    fontsize=12,
)
fig.savefig(d / "Luna-V4-V5-overlay.png", dpi=175)
