from pathlib import Path
from hashlib import sha256
import numpy as np
from luna_mouth import parts, points, IDLE, STATES
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact

d = Path(__file__).resolve().parent
src = d.parent / "Luna-AI-match-v2.glb"
assert (
    sha256(src.read_bytes()).hexdigest()
    == "6bd819f0ae3d976b9e45cfaad4af602fac1f11c2b3d2197164a33638a898656a"
)
out = d / "Luna-depth-v3.glb"
g = Glb(src)
old = Glb(src)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(p):
    x, y, z = p.T * 1000
    u = abs(x - 1.1)
    eye = ease(7, 20, u) * (1 - ease(40, 55, u)) * (1 - ease(4, 12, abs(y - 1505.7)))
    cheek = (
        ease(14, 29, u)
        * (1 - ease(32, 51, u))
        * ease(1459, 1477, y)
        * (1 - ease(1484, 1499, y))
    )
    bridge = ease(1453, 1469, y) * (1 - ease(1492, 1519, y))
    tip = np.exp(-(((y - 1471) / 10) ** 2))
    nose = (
        (1.55 * bridge + 0.95 * tip)
        * (1 - ease(2.5, 16, u))
        * ease(63, 80, z)
        * ease(1452, 1462, y)
    )
    q = p.copy()
    q[:, 2] += nose / 1000
    q[:, 2] -= (2 * eye + 1.75 * cheek) * ease(25, 45, z) / 1000
    return q


for k, (name, p) in enumerate(parts(old)):
    if k not in (1, 2, 3, 11, 12, 13, 14):
        continue
    a = p["attributes"]
    P = read(old, a["POSITION"]).astype(float)
    Q = warp(P)
    if np.array_equal(P, Q):
        continue
    print(k, name, "max inset mm", 1000 * (P - Q).max())
    write_dense(g, a["POSITION"], Q.astype("f"))
    closed = points(old, p, IDLE).astype(float)
    J = np.stack(
        [(warp(closed + h) - warp(closed - h)) / 0.00002 for h in np.eye(3) * 0.00001],
        axis=1,
    )
    assert np.linalg.det(J).min() > 0.8
    N = read(old, a["NORMAL"])
    T = np.linalg.solve(J, N[:, :, None])[:, :, 0]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    mask = P[:, 2] == Q[:, 2]
    T[mask] = N[mask]
    write_dense(g, a["NORMAL"], T.astype("f"))
    for target in p["targets"]:
        i = target["POSITION"]
        delta = read(old, i)
        if delta.any():
            new_delta = delta.copy()
            new_delta[:, 2] = (warp(P + delta) - Q)[:, 2]
            (write_sparse if "sparse" in g.j["accessors"][i] else write_dense)(
                g, i, new_delta.astype("f")
            )
save_compact(g, out)
h = Glb(out)
for key in ["nodes", "skins", "materials", "images", "textures"]:
    assert old.j[key] == h.j[key]
for im in h.j["images"]:
    assert old.views[im["bufferView"]] == h.views[im["bufferView"]]
for k, (_, p) in enumerate(parts(old)):
    a = p["attributes"]
    for i in [p["indices"], a["JOINTS_0"], a["WEIGHTS_0"], a["TEXCOORD_0"]]:
        assert np.array_equal(read(h, i), read(old, i))
    for state in (*STATES, (0, 0), (1, 0)):
        u = points(old, p, state)
        v = points(h, p, state)
        assert np.isfinite(v).all() and np.array_equal(u[:, :2], v[:, :2]), (
            k,
            state,
            np.max(abs(u - v), axis=0),
        )
        assert np.max(abs(v - u)) < 0.00251
        if k not in (1, 2, 3, 11, 12, 13, 14):
            assert np.array_equal(u, v)
print("verified", sha256(out.read_bytes()).hexdigest())
