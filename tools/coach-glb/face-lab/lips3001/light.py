"""Blend neighboring lower-face shading normals over 3.2 mm, retaining lip creases."""

import sys, hashlib
import numpy as np
from pathlib import Path
from scipy.spatial import cKDTree
from luna_mouth import points
from weld_seam import Glb, read, write_dense
from luna_willow.compact import save_compact

src, dst = map(Path, sys.argv[1:])
if (
    src.resolve() == dst.resolve()
    or hashlib.sha256(src.read_bytes()).hexdigest()
    != "97a02606ba531a24cb519d06bf8fdde113dc62c5e2de3bd847b5d563cdfe5234"
):
    raise ValueError("Supply the J4 intermediate and a separate destination")
g = Glb(src)
for i in [1, 15, 20]:
    p = g.j["meshes"][0]["primitives"][i]
    a = p["attributes"]["NORMAL"]
    n = read(g, a).astype(float)
    q = points(g, p) * 1000
    x, y, z = q.T

    def ramp(t):
        t = t.clip(0, 1)
        return t * t * (3 - 2 * t)

    t = (
        ramp((abs(x) + 8) / 14)
        * ramp((54 - abs(x)) / 10)
        * ramp((35 - abs(y - 1435)) / 12)
        * ramp((z - 45) / 12)
    )
    ids = np.flatnonzero(t > 0)
    d, k = cKDTree(q).query(q[ids], k=96)
    w = np.exp(-0.5 * (d / 3.2) ** 2) * ramp(
        ((n[ids, None] * n[k]).sum(2) - 0.55) / 0.4
    )
    avg = (n[k] * w[:, :, None]).sum(1) / w.sum(1, keepdims=True)
    n[ids] += (avg - n[ids]) * t[ids, None] * 0.55
    n[ids] /= np.linalg.norm(n[ids], axis=1, keepdims=True)
    write_dense(g, a, n.astype("f4"))
save_compact(g, dst)
