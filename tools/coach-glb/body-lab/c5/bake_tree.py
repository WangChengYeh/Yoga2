"""Rebuild tree-sweep.json from C5S.glb. Requires the same NumPy/SciPy build for byte parity.
Run from the repository root with input GLB and a separate JSON output path.
"""

import hashlib, json, sys, subprocess
import numpy as np
from scipy.optimize import minimize
from scipy.sparse import diags
from pathlib import Path
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1]))
from weld_seam import Glb, prim, read

src, dst = map(Path, sys.argv[1:])
if (
    src.resolve() == dst.resolve()
    or hashlib.sha256(src.read_bytes()).hexdigest()
    != "16155caaf272b826663866f5d4a918439bfcd228174a084e3642f093463ce75f"
):
    raise ValueError("Expected C5S and separate output")
tris, rows = json.loads(
    subprocess.check_output(["node", here / "tree-samples.mjs", src])
)
unit = lambda a: a / np.linalg.norm(a)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


out = {}
glb = Glb(src)
initial = read(glb, prim(glb, "Body")["attributes"]["POSITION"]) * 1000
for id, side, (hip, knee, foot), allrows in rows:
    d = [r for r in allrows if r[-1].startswith(side)]
    ar = np.array([r[:-1] for r in d])
    ix = ar[:, 0].astype(int)
    orig = ar[:, 1:4]
    P = ar[:, 4:7]
    A = ar[:, 7:].reshape(-1, 3, 3)
    a, b = [unit(np.subtract(x, knee)) for x in (hip, foot)]
    bend = 180 - np.degrees(np.arccos(a @ b))
    # Bisector frame separates the facing surfaces of the thigh and calf.
    X = unit(a + b)
    Y = unit(a - b)
    Z = np.cross(X, Y)
    M = np.stack([X, Y, Z]).T
    q = (P - knee) @ M
    x, y, z = q.T
    h = initial[ix, 1] - 456
    sign = np.sign(h)

    support = np.array([r[4:7] for r in allrows if not r[-1].startswith(side)])
    sg = 1 if side == "Right" else -1
    footpts = P[h < -320]
    tree = cKDTree(support[:, 1:])
    v, j = tree.query(footpts[:, 1:], k=18)
    overlap = ((footpts[:, 0, None] - support[j, 0]) * sg - np.maximum(v - 6, 0)).max()

    _, keep, back = np.unique(
        initial[ix].round(3), axis=0, return_index=True, return_inverse=True
    )
    back = back.ravel()
    rev = np.full(18606, -1)
    rev[ix] = np.arange(len(ix))
    f = rev[np.array(tris).reshape(-1, 3)]
    f = f[(f >= 0).all(1)]
    f = back[f]
    edge = np.vstack([f[:, [i, (i + 1) % 3]] for i in range(3)])
    edge = np.unique(np.vstack([edge, edge[:, ::-1]]), axis=0)
    u, v = edge.T
    w = 1 / np.maximum(np.linalg.norm(q[keep[u]] - q[keep[v]], axis=1), 5)
    L = csr_matrix(
        (w / np.bincount(u, w, minlength=len(q))[u], (u, v)), shape=(len(q), len(q))
    )
    L = L[back][:, back] @ diags(1 / np.bincount(back)[back])
    r = q.copy()
    W = smooth((180 - abs(h)) / 105) * smooth((bend - 74) / 20)
    for _ in range(3):
        r += 0.37 * W[:, None] * (L @ r - r)
    g = smooth((309 - abs(h)) / 70) * smooth((abs(h) - 2) / 16) * smooth((x + 16) / 35)
    limit = 1 + 1.5 * smooth((abs(h) - 60) / 125)
    r[:, 1] += sign * g * np.logaddexp(0, (limit - sign * r[:, 1]) / 6) * 6
    for _ in range(3):
        r += 0.31 * g[:, None] * (L @ r - r)

    orig = initial[ix].astype(float)

    # Preserve area in the original mesh and regularize local bends.
    F = f[np.max(abs(h[keep[f]]), axis=1) < 365]
    F = F[np.all(np.diff(np.sort(F), axis=1) > 0, 1)]

    def vec(T):
        a, b, c = T[F].transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    area = np.linalg.norm(vec(orig[keep]), axis=1)
    keep2 = area > 2
    F = F[keep2]
    area = area[keep2]
    ini = q[keep]
    goal = r[keep]
    enabled = abs(h[keep]) < 332

    U, V = edge[(np.maximum(abs(h[keep[u]]), abs(h[keep[v]])) < 360)].T
    wt = 1.5
    edges = {}
    pairs = []
    for j, face in enumerate(F):
        for a, b in zip(face, [face[1], face[2], face[0]]):
            if (b, a) in edges:
                pairs.append((edges[b, a], j))
            edges[a, b] = j
    I, J = np.array(pairs).T

    def cost(z):
        T = ini.copy()
        T[enabled] = z.reshape(-1, 3)
        diff = T - goal
        loss = np.sum(diff**2)
        grad = diff.copy()
        diff = diff[U] - diff[V]
        loss += wt * np.sum(diff**2)
        for i in range(3):
            grad[:, i] += 2 * wt * np.bincount(U, diff[:, i], len(T))
        face = vec(T)
        length = np.maximum(np.linalg.norm(face, axis=1), 1e-8)
        err = length - np.clip(length, 0.43 * area, 1.91 * area)
        coef = 40 / area
        loss += np.sum(coef * err**2)
        G = (coef * err / length)[:, None] * face
        N = face / length[:, None]
        D = N[I] - N[J]
        dd = np.linalg.norm(D, axis=1)
        excess = np.maximum(dd - 0.65, 0)
        loss += np.sum(900 * excess**2)
        D *= (900 * excess / np.maximum(dd, 1e-6))[:, None]
        dr = np.stack(
            [np.bincount(I, col, len(N)) - np.bincount(J, col, len(N)) for col in D.T],
            axis=1,
        )
        G += (dr - N * np.sum(dr * N, axis=1)[:, None]) / length[:, None]
        for j in range(3):
            D = np.cross(T[F[:, (j + 1) % 3]] - T[F[:, (j + 2) % 3]], G)
            for i in range(3):
                grad[:, i] += np.bincount(F[:, j], D[:, i], len(T))
        return loss, 2 * grad[enabled].ravel()

    result = minimize(
        cost,
        goal[enabled].ravel(),
        jac=True,
        method="L-BFGS-B",
        options={"maxiter": 76, "maxcor": 5},
    )
    r = ini.copy()
    r[enabled] = result.x.reshape(-1, 3)
    r = r[back]

    # preserve separation under linear interpolation
    r[:, 1] += sign * g * np.maximum(0, 1.6 - r[:, 1] * sign)
    close = (
        smooth((bend - 157) / 6)
        * smooth((x - 28) / 25)
        * smooth((abs(h) - 10) / 35)
        * smooth((270 - abs(h)) / 60)
    )
    r[:, 1] -= (
        sign
        * close
        * np.minimum(2.9, np.maximum(0, sign * r[:, 1] - 0.13))
        * smooth((38 - abs(r[:, 1])) / 22)
    )
    delta = (r - q) @ M.T
    # Lateral clearance in mm, smoothly distributed from shin to sole.
    dx = np.interp(
        bend,
        [87, 115, 130, 144, 153, 158, 161, 162.4, 163.16],
        [0, 0, 5, 12, 13, 18, 17, 11, 8.2],
    )
    delta[:, 0] -= sg * dx * smooth((-h - 115) / 220)
    dv = np.einsum("ni,nij->nj", delta, np.linalg.pinv(A, rcond=0.035))
    print(side, round(bend, 2), round(abs(dv).max(), 2), round(overlap, 1), flush=True)
    out.setdefault(side, []).append(
        [
            round(bend, 3),
            [
                [int(i), *np.round(val, 3).tolist()]
                for i, val in zip(ix, dv)
                if max(abs(val)) > 0.025
            ],
        ]
    )
# Left ankle flexion pinches two adjacent skin folds during the final turn.
# Shift the two sides apart locally, smoothly fading before the foot and shin.
x, y, z = initial.astype(float).T
for angle, offsets in out["Left"]:
    for row in offsets:
        i = row[0]
        weight = np.exp(
            -(((x[i] - 75) / 12) ** 2)
            - ((z[i] - 11) / 24) ** 2
            - ((y[i] - 52) / 16) ** 2
        )
        gain = weight * np.clip((angle - 162.0) / 0.7, 0, 1)
        row[2] = round(row[2] + 3.0 * gain * np.tanh((y[i] - 52) / 4), 3)
dst.write_text(
    json.dumps(out, separators=(",", ":"), allow_nan=False).replace("],[", "],\n[")
    + "\n"
)
