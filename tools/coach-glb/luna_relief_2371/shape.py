"""Luna #2371. Continue from the shipped cdc17c3e mesh. Units below are mm."""

from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from scipy.interpolate import RectBivariateSpline

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_cheek_2230"))
from finish import Glb, ramp, read, save_compact, transport, unit, write_dense
from round_face import match_closed_rows
from weld_seam import weld

SOURCE = "cdc17c3eb41563b678155ec4e2afefefcd38211f15784b62fc0262a6d686ed12"
MID = 2.9  # face_depth.py


def jaw(p):
    x, y, z = p.T
    u = abs(x - MID)
    # Widen across the underside, trading depth for width where the 45-degree
    # silhouette is already full. Keep the central profile and lips still.
    floor = (
        -0.37
        * ramp(1376, 1387, y)
        * ramp(1415, 1396, y)
        * ramp(19, 2, u)
        * ramp(25, 46, z)
        * ramp(85, 69, z)
    )
    pad = (
        0.97
        * ramp(1381, 1393, y)
        * ramp(1410, 1395, y)
        * ramp(5, 20, u)
        * ramp(27, 44, z)
        * ramp(88, 70, z)
    )
    wing = 0.47 * ramp(1405, 1418, y) * ramp(1437, 1425, y) * ramp(22, 45, u)
    wing *= ramp(-3, 30, z) * ramp(66, 52, z)
    return np.column_stack((np.sign(x - MID) * (pad + wing), floor, -1.04 * pad - 0.98 * wing))


# Shared anterior skin surface, sampled at fixed heights. The extra columns
# past 50 mm continue the slope beyond the crease on the outside of the smile.
ARC = RectBivariateSpline(
    [1413, 1420, 1426, 1433, 1440, 1450, 1465, 1478, 1490],
    [25, 30, 35, 40, 45, 50, 55, 60, 65],
    [
        [70, 67, 64, 60, 52, 43, 34, 25, 16],
        [70, 66, 64, 61.8, 58.4, 53.4, 47, 40, 32],
        [69, 65.1, 62.9, 60.8, 58.45, 55.6, 52, 47.5, 42],
        [71.1, 66.1, 63.35, 61, 58.4, 55.55, 52.75, 49.9, 45],
        [71.3, 68.4, 66, 63.95, 61.45, 58.6, 56.4, 54.05, 49.4],
        [78.6, 76.35, 74.0, 71.5, 68.65, 65.7, 63.15, 60.4, 56.6],
        [84.4, 82.95, 82.1, 80.4, 77.5, 73.65, 70.0, 66.4, 61],
        [84, 83.3, 82.6, 80.65, 77.6, 74, 69.6, 65, 60],
        [83, 82, 81, 80, 77, 73, 69, 64, 59],
    ],
)


def cheek(g, part):
    attrs = part["attributes"]
    p = read(g, attrs["POSITION"])
    x, y, z = (1000 * p.astype(float)).T
    u = abs(x - MID)
    m = ramp(23.8, 30, u) * ramp(64, 54, u) * ramp(1419, 1429, y) * ramp(1488, 1470, y) * ramp(33, 49, z)
    target = ARC.ev(y, u)
    # Near the outside of a section its back and front share an x. Keep
    # thickness and avoid flattening triangles against the target surface.
    diff = target - z
    dz = m * 3.6 * np.tanh(diff / 3.6) * ramp(11, 4, abs(diff))
    # Closure compresses a band beside each corner. Project the depth
    # shifts onto the half-space preserving the signed area of each face
    # in the plane of its original closed triangle. Only z is variable.
    tri = read(g, part["indices"]).reshape(-1, 3)
    tri = tri[(m[tri] > 0).any(1)]
    closed = p.astype(float) * 1000 + 1000 * read(g, part["targets"][1]["POSITION"]).astype(float)
    a, b, c = closed[tri].transpose(1, 0, 2)
    normal = np.cross(b - a, c - a)
    limit = -0.67 * (normal * normal).sum(1)
    slopes = np.cross(np.array([0.0, 0.0, 1.0]), np.stack((b - c, c - a, a - b), axis=1))
    grad = (slopes * normal[:, None, :]).sum(2)
    for _ in range(32):
        slack = (grad * dz[tri]).sum(1) - limit
        bad = np.flatnonzero(slack < -1e-9)
        if not len(bad):
            break
        for j in bad:
            dz[tri[j]] -= slack[j] * grad[j] / (grad[j] @ grad[j])
    p[:, 2] += dz / 1000
    write_dense(g, attrs["POSITION"], p)
    # Gentle analytic shading through the residual diagonal in both poses.
    n = read(g, attrs["NORMAL"])
    dx = (ARC.ev(y, u + 6) - ARC.ev(y, u - 6)) / 12
    dy = (ARC.ev(y + 13, u) - ARC.ev(y - 13, u)) / 26
    normal = unit(np.column_stack((-np.sign(x - MID) * dx, -dy, np.ones(len(y)))))
    t = (
        0.58
        * ramp(21, 41, u)
        * ramp(69, 54, u)
        * ramp(1404, 1426, y)
        * ramp(1494, 1466, y)
        * ramp(25, 54, z)
        * ramp(0.02, 0.48, n[:, 2])
    )
    use = t > 0
    n[use] = unit(n[use] + t[use, None] * (normal[use] - n[use]))
    write_dense(g, attrs["NORMAL"], n)


def main(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Use cdc17c3e from #2377")
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    rest = read(g, parts[15]["attributes"]["POSITION"]).copy()
    for i in (0, 1, 15):
        transport(g, parts[i], jaw, False)
        if i:
            cheek(g, parts[i])
    match_closed_rows(g, parts[15], rest)
    if weld(g) != (229, 0):
        raise ValueError("Jaw seam no longer coincides")
    parts.append(patch)
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
