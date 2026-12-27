from pathlib import Path
import numpy as np, face_depth as fd

d = Path(__file__).resolve().parent
models = [d.parent / "Luna-depth-v3.glb", d / "Luna-depth-v4.glb"]
Z = [fd.depth(*fd.luna(str(p))) * 1000 for p in models] + [
    fd.depth(*fd.average()) * 1000
]


def section(z, x):
    a = z[200:241, 180 + 2 * x]
    return a - np.linspace(a[0], a[-1], len(a))


def pair(z, x):
    return (section(z, x) + section(z, -x)) / 2


if __name__ == "__main__":
    for z in Z:
        print(
            "25,30,35",
            [
                (
                    x,
                    round(float(section(z, -x)[20]), 2),
                    round(float(section(z, x)[20]), 2),
                )
                for x in [25, 30, 35]
            ],
        )
        print(pair(z, 30)[::4].round(2))
