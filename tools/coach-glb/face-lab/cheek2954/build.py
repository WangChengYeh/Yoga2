"""Smooth surface ripples on the closed lower face using local tangent planes."""

import sys, hashlib
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from weld_seam import Glb, read, write_dense
from luna_willow.compact import save_compact
from luna_mouth import points


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1.0e-9)


src, dest = map(Path, sys.argv[1:])
if (
    src.resolve() == dest.resolve()
    or hashlib.sha256(src.read_bytes()).hexdigest()
    != "e6dd4aa86d502dedd1c9ac5e0d2b8f01583f0b27b30548ab7cc5919c04117a2c"
):
    raise ValueError("Expected the release from #3009 and a separate destination")
g = Glb(src)
prims = g.j["meshes"][0]["primitives"]
lip = prims.pop()
assert g.j["materials"][lip["material"]]["name"] == "LipPatch"
parts = prims[:2]
ps = [points(g, p) * 1000 for p in parts]
p = np.vstack(ps)
n = np.vstack([read(g, m["attributes"]["NORMAL"]) for m in parts]).astype(float)
x, y, z = p.T
r = abs(x - 1)
jaw = (
    ramp(11, 21, r)
    * ramp(1378, 1394, y)
    * ramp(1455, 1434, y)
    * ramp(3, 28, z)
    * ramp(75, 59, r)
)
jaw *= 1 - ramp(1410, 1425, y) * ramp(42, 29, r)
eye = (
    ramp(1460, 1472, y)
    * ramp(1494, 1482, y)
    * ramp(9, 24, -x)
    * ramp(55, 43, -x)
    * ramp(43, 60, z)
)
idx = np.flatnonzero((jaw + eye) > 0)
d, k = cKDTree(p).query(p[idx], k=100)
ns = unit(n[idx])
v = p[k] - p[idx, None]
w = np.exp(-0.5 * (d / 5.5) ** 2) * ramp(0.3, 0.85, (ns[:, None] * n[k]).sum(2))
w /= w.sum(1, keepdims=True)
mean = unit((n[k] * w[:, :, None]).sum(1))
# Move normal to the local surface, excluding the globe, mouth and neck.
delta = (v * mean[:, None]).sum(2)
offset = (delta * w).sum(1)
scale = 1.0
shift = (
    mean
    * np.clip(scale * offset, -0.72, 0.72)[:, None]
    * jaw[idx, None]
    * ramp(1409, 1421, y[idx, None])
    * ramp(33, 43, r[idx, None])
)
raw = np.vstack([read(g, m["attributes"]["POSITION"]) for m in parts]) * 1000
shift *= np.where(
    x[idx, None] < 0,
    ramp(1412, 1425, raw[idx, 1, None]),
    0.75 * ramp(1410, 1414, raw[idx, 1, None]),
)
shift *= np.where(
    x[idx, None] > 0, ramp(1431, 1423, y[idx, None]), ramp(1438, 1430, y[idx, None])
)
n[idx] = unit(ns + (0.7 * jaw[idx] + 0.48 * eye[idx])[:, None] * (mean - ns))
dp = np.zeros_like(p)
dp[idx] = shift
print("shift mm", np.linalg.norm(shift, axis=1).max(), len(idx))
for m, s in zip(parts, [slice(0, len(ps[0])), slice(len(ps[0]), None)]):
    a = m["attributes"]
    write_dense(g, a["POSITION"], (read(g, a["POSITION"]) + dp[s] * 0.001).astype("f4"))
    write_dense(g, a["NORMAL"], n[s].astype("f4"))
prims.append(lip)
save_compact(g, dest)
