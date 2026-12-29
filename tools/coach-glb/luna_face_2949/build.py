"""Face depth study on Luna #2949. Distances in native mm, at mouthClosed=1."""

from pathlib import Path
import sys, hashlib
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.interpolate import CubicSpline

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from face_depth import X, Y, MIDDLE, depth, luna, Glb, parts, points, read
from luna_willow.compact import save_compact

mid = 0.9
xx, yy = np.meshgrid((X + MIDDLE) * 1000, Y * 1000)
landmarks = [
    ("鼻側", 20, 1476, 25),
    ("臉頰", 30, 1478, 28),
    ("眼下", 30, 1490, 29),
    ("顴骨", 47, 1480, 35),
    ("鼻根", 0, 1517, 24),
    ("上唇", 0, 1440, 15),
    ("唇下凹", 0, 1416, 25),
    ("下巴", 0, 1408, 23),
]


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sample(im, x, y):
    return map_coordinates(
        im, [(y - yy[0, 0]) * 2, (x - xx[0, 0]) * 2], order=1, mode="nearest"
    )


def surface(src):
    z = 1000 * depth(*luna(src))
    return np.where(z > 25, z, 0)


def blur(z, s):
    return gaussian_filter(z, s * 2) / np.maximum(
        gaussian_filter((z > 0).astype(float), s * 2), 1e-7
    )


def masks(x, y):
    a = abs(x - mid)
    edge = ramp(68, 51, a) * ramp(1386, 1402, y) * ramp(1530, 1519, y)
    cheek = (
        ramp(12, 21, a)
        * ramp(1502 + 4 * ramp(35, 50, a), 1486 - 10 * ramp(35, 50, a), y)
        * ramp(49.7, 45, a)
        * ramp(1441, 1464, y)
    )
    low = ramp(1464, 1453, y) * ramp(46, 29, a)
    return edge, cheek, low


def displacement(z):
    x, y = xx, yy
    a = abs(x - mid)
    edge, cheek, low = masks(x, y)
    # Ease outwards from the side of the nose to the zygoma.
    band = 5.29 - 0.142 * (a - 20) + 0.00103 * (a - 20) ** 2
    side = band + 0.38 * np.tanh((x - mid) / 10) * np.exp(-(((a - 20) / 8) ** 2))
    side += (
        ramp(1480, 1491, y)
        * np.exp(-(((a - 30) / 10) ** 2))
        * (0.15 + 0.11 * np.tanh((x - mid) / 10))
    )
    side -= 0.13 * np.tanh((x - mid) / 10) * np.exp(-(((a - 30) / 5) ** 2))
    side += ramp(33, 47, a) * (1.06 - 0.28 * np.tanh((x - mid) / 10))
    dz = -cheek * side * np.exp(-(((y - 1475) / 26) ** 2))
    dz -= 1.92 * np.exp(-(((y - 1517) / 11) ** 2)) * ramp(17, 1, a)
    # Include philtrum. Fade off at corners rather than pull the lip sheet apart.
    along = CubicSpline(
        [1400, 1406, 1408, 1416, 1426, 1431, 1440, 1446, 1453, 1460, 1464],
        [1.72, 1.92, 1.92, -0.85, 0, 0.24, 0.95, 0.76, 0.57, 0.25, 0],
        bc_type="clamped",
    )
    dz += low * along(np.clip(y, 1400, 1464)) * ramp(26, 3, a)
    # Round the chin centrally and blend the groove into the surrounding jaw.
    dz += (
        low
        * ramp(1428, 1418, y)
        * ramp(1406, 1415, y)
        * ramp(1, 8, a)
        * ramp(29, 16, a)
        * 2.45
    )
    dz -= low * ramp(1418, 1408, y) * ramp(0, 11, a) * ramp(37, 20, a) * 1.63
    dz += 0.54 * np.exp(-(((y - 1481) / 4) ** 2)) * ramp(46, 53, a) * ramp(69, 58, a)
    dz += 0.86 * np.exp(-(((x + 9) / 7) ** 2) - ((y - 1416) / 5) ** 2)
    dz -= 0.65 * np.exp(-(((x - 23) / 11) ** 2) - ((y - 1417) / 6) ** 2)
    dz -= 2 * np.exp(-(((x - 19) / 8) ** 2) - ((y - 1410) / 4) ** 2)
    dz -= 0.25 * np.exp(-(((y - 1416) / 5) ** 2)) * ramp(1, 6, a) * ramp(21, 13, a)
    dz -= 0.32 * np.exp(-(((x + 40) / 6) ** 2) - ((y - 1414) / 4) ** 2)
    # Relax local depressions in the cheek and beside the mouth.
    sides = (
        ramp(13, 25, a) * ramp(46, 32, a) * ramp(1453, 1442, y) * ramp(1406, 1414, y)
    )
    dz += 0.82 * sides * (blur(z, 4.2) - z)
    dz += 0.40 * cheek * (blur(z, 2.5) - z)
    dz *= 1 - ramp(4, 12, a) * ramp(1448, 1434, y) * 1
    # Protect alar base and lids. Blend the oblique nose silhouette by 0.21 mm.
    nose = ramp(19.8, 30, a) + ramp(1465, 1476, y) + ramp(1454, 1444, y)
    nose = np.minimum(nose, 1) * np.maximum(
        ramp(16.5, 19.5, a), ramp(1470, 1481, y) + ramp(1464, 1454, y)
    )
    lids = 1 - ramp(1492, 1499, y) * ramp(1519, 1512, y) * ramp(11, 17, a) * ramp(
        50, 47, a
    )
    blended = gaussian_filter(dz, 5.0)
    mask = ramp(1436, 1460, y) * ramp(1506, 1494, y) * ramp(8, 19, a) * ramp(49, 36, a)
    return edge * (
        gaussian_filter(dz, 1.8) * (1 - mask) + blended * mask
    ) * nose * lids - 0.21 * np.exp(-(((x + 4) / 6) ** 2) - ((y - 1471) / 6) ** 2)


def safe_deltas(g, part, d):
    # Changing Z only makes the dot product of old and new area vectors
    # affine in the three displacements. Project onto each violated half-space.
    from luna_mouth import STATES
    from same_but import shapes

    states = sorted(set(STATES) | set(shapes(["mouthOpen", "mouthClosed"])))
    tri = read(g, part["indices"]).reshape(-1, 3)
    tri = tri[np.any(d[tri] != 0, axis=1)]
    rows = []
    for state in states:
        a, b, c = (points(g, part, state)[tri] * 1000).transpose(1, 0, 2)
        u, v = b - a, c - a
        n = np.cross(u, v)
        s = np.einsum("ij,ij->i", n, n)
        db = n[:, 1] * v[:, 0] - n[:, 0] * v[:, 1]
        dc = n[:, 0] * u[:, 1] - n[:, 1] * u[:, 0]
        coeff = np.stack([-db - dc, db, dc], axis=1) / np.maximum(s, 1e-15)[:, None]
        rows.append(coeff)
    coeff = np.array(rows)
    for _ in range(120):
        dot = 1 + np.einsum("ijk,jk->ij", coeff, d[tri])
        if dot.min() > 0.17:
            break
        for k, j in zip(*np.where(dot < 0.18)):
            ids = tri[j]
            r = coeff[k, j]
            error = -0.76 - r @ d[ids]
            if error > 0:
                d[ids] += error * r / (r @ r)
    assert dot.min() > 0.1, dot.min()
    return d


def build(src, dst):
    assert src.resolve() != dst.resolve()
    assert (
        hashlib.sha256(src.read_bytes()).hexdigest()
        == "7a0f53979d18cf6390374e31cdaaab8178127e27f48664048f8b2dc01fce2a41"
    )
    g = Glb(src)
    z = surface(src)
    d = displacement(z)
    new = np.where(z > 0, z + d, 0)
    dy, dx = np.gradient(blur(new, 4.25), 0.5)
    for i, (name, q) in enumerate(parts(g)):
        if i not in (0, 1, 15, 20, 16):
            continue
        x, y, h = (points(g, q).astype(float) * 1000).T
        pos, norm = [q["attributes"][key] for key in ("POSITION", "NORMAL")]
        p = read(g, pos).copy()
        weight = ramp(40, 60, h) * ramp(1385, 1401, y)
        shift = safe_deltas(g, q, weight * sample(d, x, y)) / 1000
        if i in (15, 16):
            from scipy.spatial import cKDTree

            # Assign one shift per connected group of coincident lip vertices.
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components

            pairs = cKDTree(np.column_stack((x, y, h))).query_pairs(
                0.000025, output_type="ndarray"
            )
            graph = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(x), len(x)))
            _, labels = connected_components(graph, directed=False)
            shift = (
                np.bincount(labels, weights=shift)[labels] / np.bincount(labels)[labels]
            )
        # Round the displacement itself. Coincident lip edges stay together at float32 precision.
        p[:, 2] += np.rint(shift * 2**26) / 2**26
        if i in (0, 1):
            p[:, 1] += (
                ramp(1374, 1385, y)
                * ramp(20, 55, h)
                * 1.6
                / 1000
                * np.exp(-(((y - 1397) / 9) ** 2))
                * ramp(42, 25, abs(x - mid))
                * ramp(1, 9, abs(x - mid))
            )
        if i == 20:
            # Apply the same offset to every folded vertex.
            p[:, 2] = read(g, pos)[:, 2] - 1.9 / 1000
        g.set_acc(pos, p)
        if i == 16:
            continue
        n = read(g, norm).astype(float)
        a = abs(x - mid)
        edge, cheek, low = masks(x, y)
        bridge = ramp(17, 5, a) * ramp(1491, 1505, y)
        f = (
            ramp(1403, 1411, y)
            * edge
            * weight
            * np.maximum.reduce([cheek, low, bridge])
        )
        local = np.stack([-sample(dx, x, y), -sample(dy, x, y), np.ones_like(h)], 1)
        local /= np.linalg.norm(local, axis=1)[:, None]
        # Keep the original shading where the surface rolls under the jaw.
        f *= ramp(-0.05, 0.62, n[:, 2])
        f = np.maximum(
            f,
            ramp(1435, 1455, y)
            * ramp(1510, 1497, y)
            * ramp(61, 48, a)
            * weight
            * ramp(0.12, 0.7, n[:, 2])
            * 0.99,
        )
        v = n + (local - n) * f[:, None]
        v /= np.maximum(np.linalg.norm(v, axis=1)[:, None], 1e-9)
        n[f > 0] = v[f > 0]
        g.set_acc(norm, n)
    save_compact(g, dst)
    z2 = surface(dst)
    for label, a, b, t in landmarks:
        print(
            label,
            t,
            *[
                np.round(
                    Z.max() - sample(Z, np.array([mid - a, mid + a]), np.array([b, b])),
                    2,
                )
                for Z in (z, z2)
            ],
        )


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
