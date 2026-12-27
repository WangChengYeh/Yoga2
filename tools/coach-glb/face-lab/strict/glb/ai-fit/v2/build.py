import json, hashlib
from pathlib import Path
import numpy as np
from scipy.interpolate import RBFInterpolator
from weld_seam import Glb, read as acc, write_sparse, write_dense
from luna_willow.compact import save_compact

B = Path(__file__).resolve().parent
src = B.parent / "Luna-AI-match.glb"
out = B / "Luna-AI-match-v2.glb"
old = Glb(src)
data = json.loads((B.parent / "features.json").read_text())
center = np.array(data["fit"]["center"])
S = data["fit"]["scale"]
# Fit smooth local displacement controls with a zero-displacement border.
ctl = np.array(
    [
        [-130, -5],
        [-95, -22],
        [-94, 7],
        [-55, 1],
        [-10, -12],
        [16, -12],
        [0, 53],
        [-37, 103],
        [40, 103],
        [0, 138],
        [-70, 0],
        [-20, 133],
        [23, 133],
    ],
    float,
)
anchors = np.array(
    [
        [-161, -8],
        [-134, 34],
        [-100, 52],
        [-66, 55],
        [-67, 101],
        [-65, 146],
        [-40, 173],
        [0, 171],
        [50, 174],
        [71, 140],
        [68, 106],
        [48, 52],
        [44, 15],
        [44, -30],
        [18, -68],
        [-55, -60],
        [-120, -62],
        [-156, -40],
    ]
)
n = len(ctl)
rb = RBFInterpolator(
    np.vstack([ctl, anchors]), np.eye(n + len(anchors))[:, :n], smoothing=75
)


def smooth(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def basis(P):
    x, y, z = P.T
    u = (450 + 3000 * x - center[0]) * S
    v = (5150 - 3000 * y - center[1]) * S
    f = (
        smooth((z - 0.029) / 0.02)
        * smooth((u + 168) / 32)
        * smooth((80 - u) / 30)
        * smooth((v + 76) / 35)
        * smooth((179 - v) / 27)
    )
    f *= 1 - smooth((u - 24) / 20) * (1 - smooth((v - 12) / 45))
    hit = f > 0
    W = np.zeros((len(P), n))
    W[hit] = rb(np.c_[u[hit], v[hit]]) * f[hit, None] / (3000 * S)
    return W


prims = []
for q in old.j["meshes"][0]["primitives"]:
    a = q["attributes"]
    P = acc(old, a["POSITION"]).astype(float)
    U = basis(P)
    if not U.any():
        continue
    tgs = []
    for t in q["targets"]:
        i = t["POSITION"]
        v = acc(old, i)
        if v.any():
            tgs.append((i, v, basis(P + v) - U))
    closed = P + acc(old, q["targets"][1]["POSITION"])
    jac = np.stack(
        [
            (basis(closed + h) - basis(closed - h)) / 0.00002
            for h in np.eye(3) * 0.00001
        ],
        axis=1,
    )
    prims.append((a, P, U, tgs, jac, acc(old, a["NORMAL"])))
g = Glb(src)


def build(par, out=out):
    v = par.reshape(n, 2) * [1, -1]
    v = np.c_[v, np.zeros(n)]
    for a, P, U, tgs, jac, N in prims:
        write_dense(g, a["POSITION"], (P + U @ v).astype("f"))
        J = np.eye(3) + jac @ v
        assert np.linalg.det(J).min() > 0.35
        T = np.linalg.solve(J, N[:, :, None])[:, :, 0]
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
        T[~U.any(axis=1)] = N[~U.any(axis=1)]
        write_dense(g, a["NORMAL"], T.astype("f"))
        for i, delta, W in tgs:
            (write_sparse if "sparse" in g.j["accessors"][i] else write_dense)(
                g, i, (delta + W @ v).astype("f")
            )
    save_compact(g, out)


assert (
    hashlib.sha256(src.read_bytes()).hexdigest()
    == "1ee31983227485867f7095391022f8b2cf8806fc479929fc5255518690b3a1f0"
)
if __name__ == "__main__":
    build(np.load(B / "best.npy"))
    h = Glb(out)
    for k in ("skins", "nodes", "materials", "textures", "images"):
        assert h.j[k] == old.j[k]
    for i in h.j["images"]:
        assert h.views[i["bufferView"]] == old.views[i["bufferView"]]
    for p in h.j["meshes"][0]["primitives"]:
        a = p["attributes"]
        for i in [p["indices"], a["TEXCOORD_0"], a["JOINTS_0"], a["WEIGHTS_0"]]:
            assert np.array_equal(acc(old, i), acc(h, i))
        for t in [a, *p["targets"]]:
            i = t["POSITION"]
            assert np.isfinite(acc(h, i)).all() and np.array_equal(
                acc(old, i)[:, 2], acc(h, i)[:, 2]
            )
    print("verified", hashlib.sha256(out.read_bytes()).hexdigest())
