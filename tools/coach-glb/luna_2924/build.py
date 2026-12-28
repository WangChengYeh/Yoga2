"""#2924. Smooth V6's chin across the Body/Head seam. All coordinates in mm."""

from pathlib import Path
import sys
from hashlib import sha256
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, read, write_dense, weld
from luna_mouth import points
from luna_willow.compact import save_compact

src = Path(__file__).resolve().parents[1] / "face-lab/baseline/v6/candidate.glb"
assert (
    sha256(src.read_bytes()).hexdigest()
    == "fb29930e789384ef159a0f85a80d5a1a6f1c35b3a94c1badddd4e38a73282ad9"
)
g = Glb(src)
parts = g.j["meshes"][0]["primitives"]
patch = parts.pop()
assert g.j["materials"][patch["material"]]["name"] == "LipPatch"


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def avg(q, v, r):
    tree = cKDTree(q)
    mat = tree.sparse_distance_matrix(tree, r * 3, output_type="coo_matrix")
    mat.data = np.exp(-0.5 * (mat.data / r) ** 2)
    return (mat @ v) / (mat @ np.ones((len(q), 1)))


def unit(n):
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1)[:, None])


def store(p, key, q):
    write_dense(g, p["attributes"][key], q.astype("f"))


for k in [1, 10, 17, 18]:
    p = parts[k]
    pos = read(g, p["attributes"]["POSITION"]).astype(float)
    y = pos[:, 1] * 1000
    n = read(g, p["attributes"]["NORMAL"]).astype(float)
    # Taper above the brow and translate the very top rigidly.
    t = np.clip((y - 1540) / 120, 0, 1)
    pos[:, 1] -= 0.02356672 * t * t * (3 - 2 * t)
    n[:, 1] /= 1 - 23.56672 * 6 * t * (1 - t) / 120
    n[y > 1540] = unit(n[y > 1540])
    store(p, "POSITION", pos)
    store(p, "NORMAL", n)
skin = [parts[i] for i in [0, 1, 15]]
xyz = np.vstack([points(g, p) for p in skin]) * 1000
norm = np.vstack([read(g, p["attributes"]["NORMAL"]) for p in skin]).astype(float)
x, y, z = xyz.T
w = ramp(1372, 1388, y) * ramp(1411, 1398, y) * ramp(7, 24, z) * ramp(41, 26, abs(x))
use = (y > 1360) & (y < 1423) & (z > 0) & (abs(x) < 54)
# Move only along the local average normal to retain vertex spacing.
d = np.zeros_like(xyz)
q = xyz[use]
n = unit(avg(q, norm[use], 3.8))
for _ in range(3):
    delta = avg(q, q, 2.2) - q
    q += 0.55 * w[use, None] * np.sum(delta * n, axis=1)[:, None] * n
d[use] = q - xyz[use]


def bell(cx, cy, cz, a, b, c):
    return np.exp(
        -0.5 * (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 + ((z - cz) / c) ** 2)
    )


# Ease the rear silhouette into the jaw, and the 45 degree cheek transition.
d[:, 0] += 1.25 * bell(-45, 1405, -37, 8, 5, 12) * ramp(-10, -22, z)
d[:, 2] -= (
    0.16 * bell(-47, 1487, 72, 7, 4, 6) * ramp(1499, 1492, y) * ramp(1473, 1480, y)
)
d[(y < 1368) | (y > 1510)] = 0
xyz += d
for p, delta in zip(
    skin, np.split(d, np.cumsum([len(points(g, p)) for p in skin])[:-1])
):
    store(
        p, "POSITION", read(g, p["attributes"]["POSITION"]).astype(float) + delta / 1000
    )
# One smooth normal field across the two surfaces.
w = ramp(1369, 1386, y) * ramp(1417, 1404, y) * ramp(0, 14, z) * ramp(48, 37, abs(x))
norm[use] = unit(
    norm[use] * (1 - w[use, None]) + w[use, None] * unit(avg(xyz[use], norm[use], 4.4))
)
for p, n in zip(
    skin, np.split(norm, np.cumsum([len(points(g, p)) for p in skin])[:-1])
):
    q = points(g, p) * 1000
    w = ramp(32, 52, q[:, 2]) * ramp(1540, 1515, q[:, 1]) * ramp(1399, 1410, q[:, 1])
    i = (q[:, 2] > 20) & (q[:, 1] < 1555)
    n[i] = unit(n[i] + 0.7 * w[i, None] * (unit(avg(q[i], n[i], 4.5)) - n[i]))
    store(p, "NORMAL", n)
print("weld", weld(g))
parts.append(patch)
dst = Path(sys.argv[1])
save_compact(g, dst)
print(sha256(dst.read_bytes()).hexdigest())
