from pathlib import Path
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

d = Path(__file__).resolve().parent
fig, axs = plt.subplots(3, 2, figsize=(12, 10.5), layout="constrained")
for i, p in enumerate([d.parent, d]):
    for j, (name, x, y) in enumerate(
        [("front", 210, 550), ("angle", 340, 550), ("side", 400, 552)]
    ):
        ax = axs[j, i]
        ax.imshow(plt.imread(p / (name + ".png"))[y : y + 268, x : x + 480])
        ax.axis("off")
        if not j:
            ax.set_title(["V3", "V4"][i], fontsize=16)
fig.savefig(d / "details.png", dpi=140)
