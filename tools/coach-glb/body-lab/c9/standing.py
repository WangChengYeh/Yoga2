from weld_seam import Glb, read, write_dense, prim
from luna_willow.compact import save_compact
from scipy.interpolate import PchipInterpolator
import numpy as np, hashlib, sys
from pathlib import Path

src, out = map(Path, sys.argv[1:])
assert src != out and hashlib.sha256(src.read_bytes()).hexdigest().startswith(
    "16155caaf272"
)
g = Glb(src)
q = prim(g, "Body")
a = q["attributes"]
p, n = [read(g, a[k]).astype(float) for k in ["POSITION", "NORMAL"]]
p *= 1000
# height, x/z axis, transverse and sagittal contraction in percent
knots = np.array(
    [
        [80, 104, -34, 0, 0],
        [105, 105, -38, 1, 0],
        [138, 106, -42, 12, 5],
        [180, 108, -45, 24, 13],
        [220, 107, -47, 19, 12],
        [258, 104, -47, 13, 10],
        [305, 98, -45, 11, 8],
        [338, 96, -42, 13, 9],
        [385, 93, -36, 16, 9],
        [425, 89, -28, 10, 6],
        [460, 86, -23, 10, 5],
        [505, 85, -22, 11, 7],
        [555, 86, -22, 8, 7],
        [610, 88, -22, 13, 12],
        [660, 93, -20, 17, 13],
        [700, 95, -17, 13, 10],
        [748, 93, -18, 7, 5],
        [805, 90, -26, 0, 0],
    ]
)
f = PchipInterpolator(knots[:, 0], knots[:, 1:])


def move(v):
    w = v.copy()
    x, y, z = v.T
    cx, cz, s, t = f(np.clip(y, 80, 805)).T
    # Fade at crotch centre to keep the surface connected.
    u = np.clip(abs(x) / 26, 0, 1)
    gain = u * u * (3 - 2 * u)
    w[:, 0] -= gain * (x - np.sign(x) * cx) * s / 100
    w[:, 2] -= gain * (z - cz) * t / 100
    return w


b = move(p)
j = np.stack([(move(p + d) - move(p - d)) / 0.002 for d in np.eye(3) * 0.001], axis=1)
m = np.linalg.solve(j, n[..., None])[..., 0]
sel = np.any(p != b, axis=1)
n[sel] = m[sel] / np.linalg.norm(m[sel], axis=1, keepdims=True)
face = read(g, q["indices"]).reshape(-1, 3)


def cross(v):
    a, b, c = v[face].transpose(1, 0, 2)
    return np.cross(b - a, c - a)


assert (np.sum(cross(p) * cross(b), axis=1) >= 0).all()
write_dense(g, a["POSITION"], b / 1000)
write_dense(g, a["NORMAL"], n)
save_compact(g, out)
print("vertices", sel.sum(), "min det", np.linalg.det(j).min())
