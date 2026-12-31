from weld_seam import Glb, read, prim
from luna_willow.compact import save_compact
from scipy.interpolate import PchipInterpolator
import numpy as np, sys

g = Glb(sys.argv[1])
q = prim(g, "Body")
a = q["attributes"]
p, n = [read(g, a[k]).astype(float) for k in ["POSITION", "NORMAL"]]
p *= 1000
# Bind-space mm. Last column gives relative section width change at full weight.
knots = np.array(
    [
        [130, 106, -41, 0],
        [185, 108, -44, 2],
        [230, 105, -46, 5],
        [285, 101, -46, 6],
        [330, 96, -41, 4],
        [367, 95, -36, 1],
        [405, 91, -31, -5],
        [445, 87, -24, -8],
        [477, 86, -22, -3],
        [508, 85, -22, -1],
        [550, 86, -22, -8],
        [590, 87, -21, -13],
        [630, 89, -21, -11],
        [680, 95, -19, -6],
        [735, 94, -18, 0],
    ]
)
f = PchipInterpolator(knots[:, 0], knots[:, 1:])


def move(v):
    x, y, z = v.T
    cx, cz, s = f(np.clip(y, 130, 735)).T
    w = v.copy()
    s = s * 0.01
    w[:, 0] += s * (x - np.sign(x) * cx)
    w[:, 2] += s * (z - cz)
    return w


b = move(p)
j = np.stack([(move(p + d) - move(p - d)) / 0.002 for d in np.eye(3) * 0.001], axis=1)
m = np.linalg.solve(j, n[..., None])[..., 0]
m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-10)
sel = np.any(b != p, axis=1)
face = read(g, q["indices"]).reshape(-1, 3)


def cross(v):
    a, b, c = v[face].transpose(1, 0, 2)
    return np.cross(b - a, c - a)


from scipy.sparse import csr_matrix

_, ids = np.unique(np.round(p, 4), axis=0, return_inverse=True)
ids = ids.ravel()
u = ids[face].ravel()
v = ids[face[:, [1, 2, 0]]].ravel()
A = csr_matrix((np.ones(len(u)), (u, v)), shape=(ids.max() + 1,) * 2)
A = A + A.T
A.data[:] = 1
A = A.multiply(1 / np.maximum(A.sum(1), 1)).tocsr()


def normals(w):
    out = np.zeros(A.shape[:1] + (3,))
    np.add.at(out, u, cross(w).repeat(3, axis=0))
    return out[ids] / np.maximum(np.linalg.norm(out[ids], axis=1, keepdims=True), 1e-9)


old = normals(b)
w = np.exp(-(((p[:, 1] - 478) / 47) ** 2)) * 0.37
w[(p[:, 1] < 335) | (p[:, 1] > 618)] = 0
for _ in range(5):
    agg = np.zeros((A.shape[0], 3))
    np.add.at(agg, ids, b)
    b += w[:, None] * ((A @ (agg / np.bincount(ids)[:, None]))[ids] - b)
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))
from quality import edges, gauss
import json
from scipy.interpolate import CubicSpline

y, e = edges(8)
t = np.array([265, 275, 285, 294, 301, 309, 317, 327, 342, 355, 361])
goal = CubicSpline(
    t,
    [
        [
            e[0, 0],
            282.45,
            286.4,
            290.5,
            293.95,
            297.05,
            298.31,
            298.5,
            299.3,
            e[0, 360],
            e[0, -1],
        ],
        [
            e[1, 0],
            307.95,
            311.9,
            314.28,
            315.62,
            316.65,
            317.22,
            318.05,
            318.78,
            e[1, 360],
            e[1, -1],
        ],
    ],
    axis=1,
)(y)
V = np.array(json.load(open("C8/points.json"))["vertices"])
V = V[V[:, 1] == 0]
ix = V[:, 0].astype(int)
x, h = V[:, 3:5].T
L, R = [np.interp(h, y, u) for u in e]
frac = np.clip((x - L) / (R - L), 0, 1)
wt = np.clip(np.minimum(h - 268, 352 - h) / 12, 0, 1)
wt = wt * wt * (3 - 2 * wt)
err = np.array([np.interp(h, y, v) for v in gauss(goal - e, 5, axis=1)])
adj = wt * ((1 - frac) * err[0] + frac * err[1])
der = V[:, 5::2] - x[:, None] - (V[:, 6::2] - h[:, None]) * 0.23
delta = np.zeros_like(b)
delta[ix[:, None], [0, 2]] = adj[:, None] * der / (der**2).sum(1)[:, None]
from scipy.spatial import cKDTree

mirror = np.array([-1, 1, 1])
other = np.where((p[:, 0] < 0) & (p[:, 1] > 160) & (p[:, 1] < 710))[0]
dist, nn = cKDTree(p[ix]).query(p[other] * mirror, k=5)
weights = 1 / (1 + dist**2)
weights /= weights.sum(1, keepdims=True)
delta[other] = (weights[:, :, None] * delta[ix[nn]]).sum(1) * mirror
for _ in range(2):
    agg = np.zeros((A.shape[0], 3))
    np.add.at(agg, ids, delta)
    delta += 0.22 * ((A @ (agg / np.bincount(ids)[:, None]))[ids] - delta)
b += delta
m += normals(b) - old
m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-10)
sel = np.any(b != p, axis=1)
assert (np.sum(cross(p) * cross(b), axis=1) >= 0).all()
q.setdefault("extras", {})["lunaC8"] = [
    [
        int(i),
        int(p[i, 0] < 0),
        *np.round((b[i] - p[i]) / 1000, 7),
        *np.round(m[i] - n[i], 6),
    ]
    for i in np.flatnonzero(sel)
]
save_compact(g, sys.argv[2])
assert g.views == Glb(sys.argv[2]).views
print("unchanged binary views", len(g.views), "correctives", sum(sel))
