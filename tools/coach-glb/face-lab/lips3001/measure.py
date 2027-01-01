import json, sys
import numpy as np
from luna_mouth import parts
from weld_seam import Glb, read

idx = np.array([[101 * i + j for j in range(10, 91)] for i in (10, 11)])


def surface(g):
    q = list(parts(g))[15][1]
    return (
        np.stack(
            [read(g, t["POSITION"])[idx] for t in [q["attributes"], *q["targets"]]]
        ).astype(float)
        * 1000
    )


def measure(a, w):
    w = np.atleast_2d(w)
    p = a[0] + (w @ a[1:].reshape(7, -1)).reshape(-1, 2, 81, 3)
    length = np.linalg.norm(np.diff(p, axis=2), axis=3).sum((1, 2))
    gap = p[:, 0, :, 1] - p[:, 1, :, 1]
    c = p.mean(axis=1)[:, :, 1]
    return np.array(
        [
            length,
            p[:, 0, -1, 0] - p[:, 0, 0, 0],
            gap.max(1),
            c[:, 0] - c[:, 40],
            c[:, -1] - c[:, 40],
            p[:, :, 40, 2].mean(1),
            gap.min(1),
        ]
    ).T


if __name__ == "__main__":
    a = surface(Glb(sys.argv[1]))
    data = json.load(open(sys.argv[2]))
    for k, w in data["rows"].items():
        print(k, measure(a, w).round(3)[0])
    m = measure(a, data["frames"])
    print("range", m.min(0).round(3), m.max(0).round(3))
