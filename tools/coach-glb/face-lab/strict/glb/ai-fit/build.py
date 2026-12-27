"""Run from Yoga2 f79daef46 with PYTHONPATH=tools/coach-glb."""

from pathlib import Path
import numpy as np, hashlib
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import map_coordinates
import json

A = Path(__file__).parent
src = A.parent / "Luna-1618.glb"
assert (
    hashlib.sha256(src.read_bytes()).hexdigest()
    == "38e3c1b10ac70625090235151ec80a24bbba428b427ac45eb6b818baa4db1dbc"
)
out = A / "Luna-AI-match.glb"
g = Glb(src)


def s(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def controls(name):
    p = np.load(A / (name + ".npy"))
    c = np.array([p[[234, 454], 0].mean(), p[[33, 133, 362, 263], 1].mean()])
    w = p[454, 0] - p[234, 0]
    h = json.loads((A / (name + ".json")).read_text())["levels"][0]
    p = np.vstack([p[:468], [[c[0] + i * w, h] for i in [-0.22, 0, 0.22]]])
    return p, c, w


p, c, w = controls("before")
q, t, v = controls("ref")
target = (q - t) * w / v + c
delta = target - p
delta[:, 0] -= 1.2 * np.exp(-(((p[:, 0] - 450) / 140) ** 2))
# Smooth coherent movement of neighbouring structures. Anchor back of head, bun and neck.
delta[-3:, 1] = 11
delta[-3:, 0] = 0
anchors = np.array(
    [(i, j) for i in (150, 750) for j in (200, 410, 640, 870, 1080)]
    + [(i, j) for j in (155, 1140) for i in (270, 450, 630)]
)
rb = RBFInterpolator(
    np.vstack([p, anchors]), np.vstack([delta, np.zeros_like(anchors)]), smoothing=1450
)
gy, gx = np.mgrid[0:1201:5, 0:901:5]
field = rb(np.c_[gx.ravel(), gy.ravel()]).reshape(*gx.shape, 2)


def warp(P):
    x, y, z = P.T
    px = 450 + 3000 * x
    py = 5150 - 3000 * y
    dx, dy = [
        map_coordinates(ch, [py / 5, px / 5], order=3, mode="nearest")
        for ch in field.transpose(2, 0, 1)
    ]
    f = (
        s(1.335, 1.394, y)
        * (1 - s(0.086, 0.115, abs(x)))
        * s(-0.06, 0.028, z)
        * s(150, 330, py)
    )
    dy += -6.5 * s(850, 1000, py) * (1 - s(50, 162, abs(px - 450)))
    dx += 1.5 * s(885, 980, py)
    dy += 2.8 * s(110, 165, abs(px - 450)) * s(655, 780, py)
    return P + np.column_stack((dx * f / 3000, -dy * f / 3000, x * 0))


def normals(P, N):
    J = np.stack(
        [(warp(P + h) - warp(P - h)) / 0.00002 for h in np.eye(3) * 0.00001], axis=1
    )
    assert np.linalg.det(J).min() > 0
    T = np.linalg.solve(J, N[:, :, None])[:, :, 0]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    T[P[:, 1] <= 1.302] = N[P[:, 1] <= 1.302]
    return T


old = Glb(src)
for p in g.j["meshes"][0]["primitives"]:
    a = p["attributes"]
    P = read(old, a["POSITION"]).astype(float)
    Q = warp(P)
    write_dense(g, a["POSITION"], Q.astype("f"))
    closed = P + read(old, p["targets"][1]["POSITION"])
    write_dense(g, a["NORMAL"], normals(closed, read(old, a["NORMAL"])).astype("f"))
    for t in p["targets"]:
        i = t["POSITION"]
        delta = read(old, i)
        if not delta.any():
            continue
        (write_sparse if "sparse" in g.j["accessors"][i] else write_dense)(
            g, i, (warp(P + delta) - Q).astype("f")
        )
save_compact(g, out)
h = Glb(out)
for k in ("skins", "nodes", "materials", "textures", "images"):
    assert h.j[k] == old.j[k]
for i in h.j["images"]:
    assert h.views[i["bufferView"]] == old.views[i["bufferView"]]
for p in h.j["meshes"][0]["primitives"]:
    a = p["attributes"]
    P = read(old, a["POSITION"])
    for i in [p["indices"], a["TEXCOORD_0"], a["JOINTS_0"], a["WEIGHTS_0"]]:
        assert np.array_equal(read(old, i), read(h, i))
    assert np.array_equal(P[P[:, 1] <= 1.302], read(h, a["POSITION"])[P[:, 1] <= 1.302])
    for t in p["targets"]:
        q = read(h, a["POSITION"]) + read(h, t["POSITION"])
        assert (
            np.isfinite(q).all()
            and np.max(abs(q - warp(P.astype(float) + read(old, t["POSITION"]))))
            < 0.000001
        )
print("verified", out.stat().st_size)
