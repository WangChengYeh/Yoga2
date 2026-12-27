from pathlib import Path
from hashlib import sha256
import numpy as np
from luna_mouth import parts, points, IDLE, STATES
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact

d = Path(__file__).resolve().parent
src = d.parent / "Luna-depth-v4.glb"
assert (
    sha256(src.read_bytes()).hexdigest()
    == "75e0b0a40cb625601f80a2b6ef66f94f15c98bac502d1f0386ff0f8cb30290cd"
)
out = d / "Luna-depth-v5.glb"
g = Glb(src)
old = Glb(src)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


import face_depth as fd
from scipy.interpolate import RectBivariateSpline
from scipy.ndimage import gaussian_filter

ys = np.arange(1495, 1515.1, 0.5)


def section(z):
    a = z[200:241]
    return a - np.linspace(a[0], a[-1], 41)


ref = fd.depth(*fd.average()) * 1000
base = fd.depth(*fd.luna(str(src))) * 1000
resid = section(ref) - section(base)
fields = {}
coeff = {}
for side in [-1, 1]:
    xs = np.arange(20, 41, 0.5)
    r = resid[:, 180 + side * (2 * xs).astype(int)]
    # Centre each correction to avoid unnecessary movement of the whole eye.
    r -= np.mean(r[15:30], axis=0)
    r = gaussian_filter(r, (1.3, 2.3), mode="nearest")
    coeff[side] = r
    fields[side] = RectBivariateSpline(ys, xs, r)


def warp(p):
    x, y, z = p.T * 1000
    x -= fd.MIDDLE * 1000
    u = abs(x)
    weight = (
        ease(10, 24, u)
        * (1 - ease(36, 50, u))
        * ease(28, 54, z)
        * ease(1484, 1495, y)
        * (1 - ease(1515, 1527, y))
    )
    q = p.copy()
    if k in (11, 12, 13, 14):
        return q
    for side in [-1, 1]:
        mask = (weight > 0) & (x * side > 0)
        if mask.any():
            delta = fields[side].ev(y[mask], u[mask])
            edge = ease(2.5, 4.4, abs(y[mask] - 1506.45))
            delta = edge * delta + (1 - edge) * np.clip(delta, -0.21, -0.10)
            q[mask, 2] += delta * weight[mask] / 1000
    return q


# Predict visible surface changes with locked corneas before writing any mesh.
P0, T0 = fd.luna(str(src))
indices = []
for k, (name, prim) in enumerate(parts(old)):
    if k not in fd.SKIN and (name != "Head" or k in (10, 18, 19)):
        continue
    indices.extend([k] * len(points(old, prim, IDLE)))
skin = np.array(indices) == 1
k = 1
for step in range(5):
    trial = P0.copy()
    trial[skin] = warp(P0[skin] + [fd.MIDDLE, 0, 0]) - [fd.MIDDLE, 0, 0]
    diff = section(ref) - section(fd.depth(trial, T0) * 1000)
    for side in [-1, 1]:
        err = diff[:, 180 + side * (2 * xs).astype(int)]
        correction = gaussian_filter(err, (1.4, 2.5), mode="nearest")
        correction -= np.mean(correction[15:28], axis=0)
        coeff[side] += 0.54 * correction * ease(1.5, 5, abs(ys - 1506))[:, None]
        fields[side] = RectBivariateSpline(ys, xs, coeff[side])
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
    if k not in (11, 12, 13, 14):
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
