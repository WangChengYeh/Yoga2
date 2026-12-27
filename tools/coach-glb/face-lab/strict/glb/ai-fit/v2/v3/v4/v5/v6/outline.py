from pathlib import Path
import numpy as np
from weld_seam import Glb, read
from luna_mouth import points, parts, IDLE
from scipy.ndimage import gaussian_filter1d as blur

D = Path(__file__).resolve().parent
src = D.parent / "Luna-depth-v5.glb"
out = D / "Luna-arc-v6.glb"


def load(path):
    g = Glb(path)
    rows = [p for k, (_, p) in enumerate(parts(g)) if k in [0, 1, 15, 20]]
    aa = [points(g, p, IDLE) * 1000 for p in rows]
    a = np.vstack(aa)
    t = np.vstack(
        [
            read(g, p["indices"]).reshape(-1, 3).astype(int) + off
            for off, p in zip(np.cumsum([0] + list(map(len, aa))), rows)
        ]
    )
    e = np.vstack([t[:, [0, 1]], t[:, [0, 2]], t[:, [1, 2]]]).astype(int)
    e = np.unique(np.sort(e, axis=1), axis=0)
    return a, e


def curve(mesh, ang):
    a, e = mesh
    rad = np.radians(ang)
    right = np.array([np.cos(rad), 0, np.sin(rad)])
    # sample an envelope by radius from an interior point
    origin = np.array([0.0, 1465.0, 45.0])
    X = (a - origin) @ right
    Y = 1465.0 - a[:, 1]
    keep = (
        (X > -55)
        & (Y > -60)
        & (Y < 110)
        & (a[:, 2] > np.interp(a[:, 1], [1380, 1400, 1420, 1460], [36, 27, 10, 5]))
    )
    i, j = e[keep[e].all(1)].T
    t = np.arctan2(Y, X)
    v = np.arange(-0.45, 2.05, 0.002)
    m = np.minimum(t[i], t[j])
    M = np.maximum(t[i], t[j])
    lo = np.clip(np.ceil((m - v[0]) / 0.002).astype(int), 0, len(v))
    hi = np.clip(np.ceil((M - v[0]) / 0.002).astype(int), 0, len(v))
    n = (hi - lo) * (M - m < 1)
    k = np.repeat(np.arange(len(i)), n)
    b = lo[k] + np.arange(len(k)) - (n.cumsum() - n)[k]
    u, w = i[k], j[k]
    q = np.sin(v[b])
    r = np.cos(v[b])
    f = X[u] * q - Y[u] * r
    l = X[w] * q - Y[w] * r
    frac = f / (f - l + 1e-18)
    P = a[u] + (a[w] - a[u]) * frac[:, None]
    dist = (P - origin) @ right * r + (1465 - P[:, 1]) * q
    winner = np.zeros(len(v), int)
    winner[b[np.argsort(dist)]] = np.argsort(dist)
    P = P[winner]
    uv = np.c_[P @ right, P[:, 1]]
    return P, uv, right
