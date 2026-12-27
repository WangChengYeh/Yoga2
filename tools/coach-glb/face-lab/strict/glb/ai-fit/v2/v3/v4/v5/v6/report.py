from outline import *
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update(
    {
        "font.family": "Hiragino Sans GB",
        "axes.unicode_minus": False,
        "font.size": 14,
        "text.color": "#143c43",
    }
)
fig, axs = plt.subplots(3, 3, figsize=(14, 11), facecolor="#faf9f6")
fig.subplots_adjust(
    left=0.069, right=0.99, bottom=0.05, top=0.92, hspace=0.04, wspace=0.029
)
for i, path in enumerate([src, out]):
    m = load(path)
    for j, (name, deg, shift, start) in enumerate(
        [("front", 0, 0, 352), ("angle", 45, -16, 518), ("side", 90, -34, 650)]
    ):
        img = plt.imread(path.parent / "head" / (name + ".png"))
        a = axs[i, j]
        a.imshow(img[1028:1510, start : start + 624])
        a.axis("off")
        if i == 0:
            a.set_title(["正面", "45°", "側面"][j], fontsize=19, pad=10)
        b = axs[2, j]
        if i == 1:
            b.imshow(img[1028:1510, start : start + 624], alpha=0.48)
        for theta in [0, 180] if not deg else [deg]:
            p, v, r = curve(m, theta)
            x = 660 + 4 * ((-1 if theta == 180 else 1) * v[:, 0] - shift) - start
            y = (1708 - v[:, 1]) * 4 - 1028
            keep = (v[:, 1] < 1425) & (
                v[:, 0]
                >= (0 if theta == 180 or theta == 0 else 18 if theta == 45 else 32)
            )
            b.plot(
                x[keep],
                y[keep],
                color=["#b34821", "#006455"][i],
                ls=["--", "-"][i],
                lw=2,
            )
        b.set(xlim=(0, 624), ylim=(482, 0))
        b.axis("off")
for a, t in zip(axs[:, 0], ["V5", "V6", "輪廓疊圖"]):
    a.text(
        -0.08,
        0.5,
        t,
        va="center",
        ha="center",
        fontsize=17,
        rotation=90,
        transform=a.transAxes,
    )
fig.text(
    0.5, 0.02, "橘色虛線  V5　　　綠色實線  V6　　　相同正交鏡頭與比例", ha="center"
)
fig.savefig(D / "chin-comparison.png", dpi=150)
