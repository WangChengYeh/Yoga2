from check import *
from luna_mouth import *
from weld_seam import Glb, read


def vis(path):
    g = Glb(path)
    v = []
    for k, (name, p) in enumerate(parts(g)):
        if k not in (1, 11, 12, 13, 14):
            continue
        a = points(g, p, IDLE) * 1000
        a[:, :2] = (a[:, :2] - [-50, 1498]) * 5
        idx = read(g, p["indices"]).reshape(-1, 3)
        j, t, z, *_ = hits(a[idx], 501, 91)
        depths = np.full(501 * 91, -999.0)
        np.maximum.at(depths, j, z)
        v.append(depths.reshape(91, 501))
    return np.array(v)


a, b = map(vis, models)
print("lost", np.sum((a.argmax(0) != 0) & (b.argmax(0) == 0)))
for i in range(2):
    y, x = np.where(
        ((a.argmax(0) > 0) & (b.argmax(0) == 0)) & ((np.arange(501) > 250) == i)
    )
    if len(y):
        print(
            len(y),
            x.min() / 5 - 50,
            x.max() / 5 - 50,
            y.min() / 5 + 1498,
            y.max() / 5 + 1498,
        )
print("before area", np.sum(a.argmax(0) != 0), "after", np.sum(b.argmax(0) != 0))
for y in range(20, 72, 5):
    print(
        1498 + y / 5,
        [
            (
                int(a[:, y, x].argmax()),
                round(float(a[:, y, x].max() - a[0, y, x]), 2),
                round(float(b[0, y, x] - a[0, y, x]), 2),
            )
            for x in [85, 100, 115, 390, 410]
        ],
    )
