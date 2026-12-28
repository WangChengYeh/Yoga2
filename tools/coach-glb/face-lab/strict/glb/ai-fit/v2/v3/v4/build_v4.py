from pathlib import Path
from hashlib import sha256
import numpy as np
from luna_mouth import parts, points, IDLE, STATES
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact

d = Path(__file__).resolve().parent
src = d.parent / "Luna-depth-v3.glb"
assert (
    sha256(src.read_bytes()).hexdigest()
    == "86e40a76f7ec36579b96be2b3df313885431dc49eb25de2b02124fabf2ab170d"
)
out = d / "Luna-depth-v4.glb"
g = Glb(src)
old = Glb(src)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


from scipy.interpolate import CubicSpline

# Smooth depth displacement in mm, from lower orbital rim to brow.
levels = [
    1485,
    1490,
    1495,
    1499,
    1501,
    1503,
    1505,
    1507,
    1509,
    1511,
    1513,
    1515,
    1519,
    1525,
    1535,
]
shift = [
    0,
    0.32,
    0.46,
    -0.55,
    -1.43,
    -2.42,
    -2.50,
    -2.50,
    -2.42,
    -0.10,
    1.85,
    2.64,
    2.59,
    1,
    0,
]
field = CubicSpline(levels, shift, bc_type="clamped")


def warp(p):
    x, y, z = p.T * 1000
    u = abs(x - 1.1)
    weight = ease(6, 23, u) * (1 - ease(36, 56, u)) * ease(10, 44, z)
    q = p.copy()
    if k in (11, 12, 13, 14):
        q[:, 2] -= 0.00250
        return q
    q[:, 2] += field(np.clip(y, levels[0], levels[-1])) * weight / 1000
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
        assert np.max(abs(v - u)) < 0.0045
        if k not in (1, 2, 3, 11, 12, 13, 14):
            assert np.array_equal(u, v)
print("verified", sha256(out.read_bytes()).hexdigest())
