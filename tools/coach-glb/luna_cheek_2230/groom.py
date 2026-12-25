"""Finish PR #2348’s hair while preserving the face and dark brown colour."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

import jpeglib
import numpy as np
from scipy.fft import dctn
from scipy.ndimage import map_coordinates
from PIL import Image
from scipy.interpolate import CubicSpline

from finish import Glb, read, write_dense, transport, save_compact, side_volume, ramp, unit, hair_edge, _surface

SOURCE = "6ae2cfa85f99afeb97cd389970ec87a8a76fe7c1701d5e7e2e79a89ab06db660"


# Smooth the lower transition where the sweep meets the ear. Interpolate
# the adjustments on each side separately, since the hair part is off-centre.
LEVELS = [1498, 1504, 1510, 1516, 1522, 1528, 1532, 1536, 1540, 1548, 1556, 1578]
ROLL = [
    CubicSpline(LEVELS, offsets, bc_type="clamped")
    for offsets in (
        [0, .62, 1, .3, -.24, -.12, -.15, -.11, .06, .19, .14, 0],
        [0, .35, .6, -.1, -.53, -.31, -.22, -.15, .09, .02, .05, 0],
    )
]


# The narrow ridge in #2348 follows a diagonal spine. Replace it with
# a broad arc that rolls from the outermost hair back towards the crown.
# Fade in behind the roots and above the ear. All distances in mm.
def contour(p):
    x, y, z = p.T
    zone = ramp(76, 85, abs(x - 2)) * ramp(-54, -26, z) * ramp(38, 14, z)
    zone *= (y > LEVELS[0]) & (y < LEVELS[-1])
    h = y.clip(LEVELS[0], LEVELS[-1])
    roll = zone * np.where(x < 2, -ROLL[0](h), ROLL[1](h))
    zone *= ramp(1498, 1536, y) * ramp(1578, 1555, y)
    spread = np.where(x < 2, 6.31, 6.28) * np.exp(-((y - 1525) / 29) ** 2)
    spread *= np.exp(-((z + 4) / 41) ** 2)
    delta = (np.sign(x - 2) * spread - side_volume(p)[:, 0]) * zone
    return np.column_stack((delta + roll, np.zeros_like(delta), np.zeros_like(delta)))


def sweep(g, head):
    """Comb light and dark fibres across the temples in head coordinates.

    The same 3D field meets both sides of each UV seam. Change only
    luminance coefficients of JPEG blocks deep inside the brown hair.
    """
    p = read(g, head["attributes"]["POSITION"]).astype(float) * 1000
    x, y, z = p.T
    sample = _surface(g, p, (abs(x - 2) > 36) & (y > 1499) & (y < 1620) & (z > -89))
    u, v = sample[:, :2].astype(int).T
    x, y, z = sample[:, 2:].T
    luminance = np.array(g.image(1).convert("L"))
    light = luminance[v, u].astype(float)
    # Stay inside the existing hairline. Keep the roots and ear clear.
    band = ramp(1506, 1526, y) * ramp(1611, 1581, y) * ramp(42, 74, abs(x - 2))
    band *= ramp(-84, -51, z) * ramp(62, 39, z) * ramp(1, -14, z - hair_edge(y))
    band *= ramp(90, 46, light) * ramp(7, 19, light)
    hit = band > 0
    x, y, z, u, v, band = [q[hit] for q in (x, y, z, u, v, band)]

    # Fibres dip above the ear then rise into the knot. Superimpose
    # independent locks with slightly different rake, length and curl.
    phase = y - .0043 * (z + 12) ** 2 - .003 * (y - 1540) * z
    phase += 1.1 * np.sin(.135 * phase + .032 * z) + .44 * np.cos(.33 * phase - .05 * z)
    rng = np.random.default_rng(223046)
    delta = np.zeros_like(phase)
    for width, length, strength, tilt in [(.30, 17, 15, .042), (.46, 29, 10, -.026), (.22, 12, 9, .004)]:
        noise = rng.standard_normal((2, 1200, 22))
        coords = [(x > 2).astype(float), (phase + tilt*z - 1400) / width, 10 + z / length]
        delta += strength * map_coordinates(noise, coords, order=1, mode="nearest")
    tone = np.zeros((4096, 4096), dtype=np.float32)
    tone[v, u] = band * np.clip(delta, -20, 32)
    tiles = tone.reshape(512, 8, 512, 8).transpose(0, 2, 1, 3)
    hair = luminance.reshape(512, 8, 512, 8).max(axis=(1, 3)) < 100
    rows, cols = np.nonzero(hair & (np.max(np.abs(tiles), axis=(2, 3)) >= 1))
    # Encode only the AC detail. Preserve the DC brightness in every
    # block, both chroma planes, and every coefficient outside the mask.
    view = g.j["images"][1]["bufferView"]
    with TemporaryDirectory() as tmp:
        old = Path(tmp) / "head.jpg"
        new = Path(tmp) / "combed.jpg"
        old.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(old))
        coeff = dctn(tiles[rows, cols].astype(float), axes=(1, 2), norm="ortho")
        coeff[:, 0, 0] = 0
        detail = np.rint(coeff / jpeg.qt[0]).astype(np.int16)
        if not np.any(detail):
            raise ValueError("No hair detail encoded")
        jpeg.Y[rows, cols] += detail
        jpeg.write_dct(str(new))
        g.views[view] = new.read_bytes()


# The forelocks follow #2346's guide curves and fibre widths. On either
# side, the longer locks ride closer to #2348's hairline and separate
# before the earring. A finer wisp curls in towards the jaw.

# One row per ribbon. Control points in mm (distance from centre, height,
# depth), followed by the width, comb angle, relative opacity and fibre count.
# Forehead locks split from the part. The longer side locks bow out past
# the ear and return towards the jaw without crossing the cheek surface.
LOCKS = [
    (
        [(6, 1608, 53), (15, 1591, 72), (22, 1564, 84), (37, 1540, 85), (55, 1524, 74)],
        10,
        17,
        0.71,
        6,
    ),
    (
        [(8, 1605, 58), (23, 1582, 77), (39, 1550, 79), (52, 1533, 74), (63, 1510, 68)],
        11,
        24,
        0.61,
        6,
    ),
    (
        [(29, 1595, 63), (47, 1565, 69), (60, 1540, 63), (70, 1516, 51), (74, 1487, 43)],
        9,
        42,
        0.72,
        5,
    ),
    (
        [
            (44, 1580, 57),
            (68, 1540, 54),
            (78, 1494, 36),
            (77, 1461, 34),
            (70, 1430, 44),
            (69, 1408, 43),
        ],
        10,
        48,
        0.68,
        5,
    ),
    (
        [
            (49, 1568, 61),
            (69, 1535, 57),
            (76, 1498, 43),
            (73, 1469, 44),
            (68, 1446, 52),
            (71, 1424, 49),
        ],
        7,
        42,
        0.56,
        4,
    ),
    (
        [(56, 1570, 49), (78, 1541, 36), (83, 1516, 20), (81, 1480, 12), (76, 1455, 17)],
        7,
        59,
        0.64,
        4,
    ),
    (
        [(18, 1598, 61), (30, 1570, 81), (46, 1543, 81), (57, 1528, 73), (64, 1514, 67)],
        8,
        31,
        0.59,
        4,
    ),
    (
        [(4, 1602, 63), (7, 1578, 80), (10, 1551, 87), (16, 1532, 89), (32, 1513, 85)],
        7,
        12,
        0.60,
        4,
    ),
    (
        [(40, 1583, 58), (62, 1555, 57), (77, 1521, 46), (82, 1490, 31), (76, 1448, 39)],
        10,
        40,
        0.61,
        4,
    ),
    (
        [
            (61, 1566, 41),
            (78, 1535, 34),
            (85, 1498, 25),
            (83, 1465, 24),
            (79, 1437, 32),
            (70, 1411, 37),
        ],
        8,
        52,
        0.66,
        4,
    ),
    (
        [(42, 1591, 56), (66, 1572, 44), (79, 1545, 36), (81, 1513, 19), (78, 1490, 10)],
        5,
        55,
        0.50,
        3,
    ),
    ([(2, 1591, 71), (-1, 1569, 84), (-3, 1545, 89), (0, 1528, 89), (9, 1506, 87)], 7, 0, 0.67, 5),
]


def lock_map(seed, count):
    """A unique narrow alpha strip. Offset the tapers so tips separate."""
    rng = np.random.default_rng(seed)
    t = np.linspace(0, 1, 361)[:, None]
    s = np.arange(22)[None, :] + 0.5
    alpha = np.zeros((361, 22))
    for j in range(count):
        a = rng.uniform(-3.5, 3.5)
        b = rng.uniform(-4.4, 4.4)
        end = 1 if j == 0 else rng.uniform(0.64, 0.98)
        curve = (j - (count - 1) * 0.5) * 2.85
        center = 11 + curve * (0.64 + 0.40 * t) + a * np.sin(t * 3.8) + b * t**2
        center += rng.uniform(-2.3, 2.3) * np.sin(8 * t + rng.uniform(0, 6))
        width = rng.uniform(0.55, 0.97) * (1 - 0.36 * t)
        coverage = np.clip(0.5 + width / 2 - abs(s - center), 0, 1)
        coverage *= ramp(0, 0.16, t) * ramp(end, end - 0.22, t) * ramp(1, 3, s) * ramp(21, 19, s)
        alpha += (1 - alpha) * coverage
    return np.rint(alpha * 255)


def fringe(g, part):
    a = part["attributes"]
    p, n, c, uv = [read(g, a[name]) for name in ("POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0")]
    atlas = np.array(g.image(3))
    atlas[146:] = [46, 24, 15, 0]
    starts = np.flatnonzero(np.diff(uv[:, 1]) < -0.5) + 1
    strips = np.split(np.arange(len(p)), starts)
    assert len(strips) == 23
    for i, ids in enumerate(strips):
        j = i % 12
        side = -1 if i < 12 else 1
        points, width, angle, fade, count = LOCKS[j]
        cols = np.count_nonzero(uv[ids, 1] == uv[ids[0], 1])
        t = np.linspace(0, 1, len(ids) // cols)
        controls = np.array(points, float)
        # Handedness and independent tips break the mirrored silhouette.
        if side > 0:
            q = np.linspace(0, 1, len(points))
            controls[:, 0] += 1.6 * np.sin(3.9 * q + j) + 0.9
            controls[:, 1] += [4, -5, 6, 8, -6, 4, 6, 5, -5, -4, 3][j] * q
            controls[:, 2] += 2 * np.sin(3.2 * q + j * 0.4) * q
        arc = np.r_[0, np.linalg.norm(np.diff(controls, axis=0), axis=1).cumsum()]
        path = CubicSpline(arc / arc[-1], controls)(t)
        path[:, 0] = 2 + side * path[:, 0]
        theta = np.deg2rad(angle)
        axis = np.tile([side * np.cos(theta), 0, -np.sin(theta)], (len(t), 1))
        tangent = unit(np.gradient(path, axis=0))
        lateral = unit(axis - tangent * (axis * tangent).sum(1)[:, None])
        spread = width * (1 - 0.19 * t) * (0.78 + 0.22 * np.sin(np.pi * t))
        grid = (
            path[:, None, :]
            + (lateral * spread[:, None])[:, None, :] * np.linspace(-0.5, 0.5, cols)[None, :, None]
        )
        p[ids] = grid.reshape(-1, 3) * 0.001
        n[ids] = unit(np.cross(np.gradient(grid, axis=0), np.gradient(grid, axis=1)).reshape(-1, 3))
        temple = j in (3, 4, 5, 8, 9, 10)
        # Keep some brown in the wisps against a bright background. The
        # finer taper and individual strand endings live in the alpha map.
        density = 1 + (0.18 if temple else 0) * ramp(0.38, 0.83, t)
        c[ids, 3] = np.repeat(np.rint(255 * fade * density), cols)
        left = 3 + 22 * i
        uv[ids, 0] = np.tile(np.linspace(left + 0.5, left + 21.5, cols), len(t)) / 512
        uv[ids, 1] = np.repeat(146.5 + 360 * t, cols) / 512
        tile = atlas[146:507, left : left + 22]
        tone = np.linspace(0, 1, 361)[:, None, None]
        tile[:, :, :3] = np.rint([39, 21, 14] + tone * ([44, 14, 5] if temple else [14, 6, 3]))
        tile[:, :, 3] = lock_map(223000 + i, count)
    for key, data in zip(("POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"), (p, n, c, uv)):
        write_dense(g, a[key], data)
    g.set_image(3, Image.fromarray(atlas))


def build(source, out):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Expected #2348 Luna as the input")
    g = Glb(source)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError("Expected a folded lip patch")
    transport(g, parts[1], contour, closed=False)
    sweep(g, parts[1])
    fringe(g, parts[17])
    # Both copies of the skin seam are well below the edit. Preserve
    # their exact positions and normals, then reattach the lip cover last.
    parts.append(patch)
    save_compact(g, out)
    print(sha256(out.read_bytes()).hexdigest(), out.stat().st_size)


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
