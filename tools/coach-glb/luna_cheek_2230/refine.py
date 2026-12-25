"""Local cheek fullness and temple/fringe refinement on the shipped #2273 Luna."""

from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, binary_dilation, map_coordinates
from scipy.spatial import cKDTree
from scipy.interpolate import RectBivariateSpline, CubicSpline

sys.path[:0] = [
    str(Path(__file__).resolve().parents[1]),
    str(Path(__file__).resolve().parents[1] / "luna_chin_2230"),
]
from glb_edit import Glb
from weld_seam import read, write_dense
from luna_willow.compact import save_compact
from jaw_normals import ramp, unit
from strands import _surface

BASE = "ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7"


def cheek(p):
    x, y, z = p.T
    u = abs(x - 2.946)
    # A broad outward lobe with a secondary support field through the
    # jaw-to-neck transition; compensate depth to preserve the oblique edge.
    w = np.exp(-(((y - 1430) / 42) ** 2)) * ramp(1372, 1397, y) * ramp(1490, 1470, y)
    w *= ramp(18, 49, u) * ramp(-26, 20, z) * ramp(83, 56, z)
    n = (
        np.exp(-(((y - 1411) / 24) ** 2))
        * ramp(1368, 1385, y)
        * ramp(1448, 1427, y)
        * ramp(10, 32, u)
    )
    n *= ramp(-73, -27, z) * ramp(58, 22, z)
    # Upper cheek fullness: the signed front overlay shows the
    # area from 1465 to 1495 mm still needs outward volume. Keep
    # the lower jaw and neck from becoming unnecessarily wide.
    upper = np.exp(-(((y - 1477) / 21) ** 2)) * ramp(1446, 1460, y) * ramp(1504, 1490, y)
    upper *= ramp(26, 53, u) * ramp(-24, 20, z) * ramp(83, 56, z)
    support = np.exp(-(((y - 1478) / 16) ** 2)) * ramp(1457, 1467, y) * ramp(1498, 1488, y)
    support *= ramp(65, 73, u) * ramp(-49, -29, z) * ramp(2, -16, z)
    dx = 4.1 * w + 3.5 * upper + 2.5 * n * (1 - w) + (np.where(x < 2.946, 1.4, 0.8)) * support
    volume = np.exp(-(((y - 1468) / 17) ** 2)) * ramp(24, 38, u) * ramp(57, 45, u)
    volume *= ramp(34, 50, z) * ramp(83, 69, z)
    dz = -0.70 * (4.1 * w + 3.5 * upper) + 1.4 * volume
    # Fill the visible face surface, not the outer jaw silhouette.
    # This counteracts the concave highlight from a flat lower cheek.
    soft = np.exp(-(((y - 1449) / 20) ** 2) - ((u - 42) / 15) ** 2)
    soft *= ramp(1418, 1435, y) * ramp(1487, 1473, y) * ramp(24, 35, u) * ramp(65, 51, u)
    soft *= ramp(38, 53, z) * ramp(84, 70, z)
    dz += 1.1 * soft
    return np.column_stack((np.sign(x - 2.946) * dx, np.zeros_like(w), dz))


def transport(g, part, field, closed=True):
    a = part["attributes"]
    p = read(g, a["POSITION"])
    q = p.astype(float) * 1000
    if closed:
        q += read(g, part["targets"][1]["POSITION"]) * 1000
    delta = field(q)
    hit = np.any(delta != 0, axis=1)
    if not hit.any():
        return
    p[hit] = p[hit] + delta[hit] / 1000
    n = read(g, a["NORMAL"])
    pts = q[hit]
    jac = np.eye(3) + np.stack(
        [(field(pts + e * 0.025) - field(pts - e * 0.025)) / 0.05 for e in np.eye(3)], axis=1
    )
    assert (np.linalg.det(jac) > 0).all()
    n[hit] = unit(np.linalg.solve(jac, n[hit, :, None].astype(float))[:, :, 0])
    write_dense(g, a["POSITION"], p)
    write_dense(g, a["NORMAL"], n)
    print("geometry", len(pts), np.abs(delta).max(0))


def temple_field(p):
    # Work radially, not across the folded edge in the old hairline.
    # Each horizontal ray retains a positive slope through the outer
    # shell. Anchor the brow and ears. Fade to the unmodified crown.
    x, y, z = p.T
    u = abs(x - 2.0)
    a = np.degrees(np.arctan2(u, z + 27))
    radius = np.hypot(u, z + 27)
    profile = RectBivariateSpline(
        [1499, 1510, 1520, 1535, 1550, 1565, 1580, 1595, 1605],
        [25, 35, 45, 55, 65, 75, 85, 95],
        [
            [106, 103, 97, 91, 85, 81, 82, 82],
            [106, 103, 97, 92, 87, 86, 86, 82],
            [108, 102, 96, 92, 90, 89, 86, 83],
            [108, 101, 96, 94, 93, 90, 86, 82],
            [103, 97, 94, 94, 93, 90, 85, 82],
            [101, 96, 93, 92, 91, 89, 85, 82],
            [97, 92, 89, 88, 87, 85, 82, 79],
            [90, 85, 80, 79, 79, 78, 77, 74],
            [82, 76, 72, 72, 71, 70, 69, 67],
        ],
    )
    target = profile.ev(y, a)
    mask = ramp(1499, 1519, y) * ramp(1605, 1586, y) * ramp(25, 42, a) * ramp(95, 74, a)
    mask *= ramp(61, 74, radius)
    # Slightly narrower on the fuller left side of the source.
    delta = 0.76 * mask * (target - radius)
    delta -= (
        2.75
        * ramp(1497, 1510, y)
        * ramp(1542, 1512, y)
        * ramp(54, 72, a)
        * ramp(93, 79, a)
        * ramp(62, 80, radius)
    )
    delta -= np.where(x < 2, 1.1, 0.35) * mask * np.exp(-(((y - 1565) / 25) ** 2))
    # Between the part and the temple the oblique sweep rises off
    # the forehead. Round it without restoring the old lateral shelf.
    delta += 4.35 * mask * np.exp(-(((a - 49) / 13) ** 2) - ((y - 1555) / 14) ** 2)
    fraction = delta / np.maximum(radius, 1.0)
    return np.c_[(x - 2) * fraction, np.zeros_like(y), (z + 27) * fraction]


def temple(g, part):
    # Relax local high-frequency surface ridges around both temples only.
    a = part["attributes"]
    p = read(g, a["POSITION"])
    n = read(g, a["NORMAL"])
    q = p.astype(float) * 1000
    _, first, inv = np.unique(np.round(q, 3), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    xyz = q[first]
    faces = inv[read(g, part["indices"]).reshape(-1, 3)]
    x, y, z = xyz.T
    w = (
        ramp(1498, 1525, y)
        * ramp(1590, 1560, y)
        * ramp(52, 71, abs(x - 2))
        * ramp(-42, -10, z)
        * ramp(64, 40, z)
    )
    edges = np.unique(
        np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1),
        axis=0,
    )
    src, dst = np.concatenate([edges[:, 0], edges[:, 1]]), np.concatenate(
        [edges[:, 1], edges[:, 0]]
    )
    count = np.bincount(src, minlength=len(xyz)).clip(1)

    def average(v):
        out = np.zeros_like(v)
        np.add.at(out, src, v[dst])
        return out / count[:, None]

    smooth = xyz.copy()
    for _ in range(4):
        smooth += 0.22 * w[:, None] * (average(smooth) - smooth)
    move = smooth - xyz
    # A small bounded displacement retains all silhouette and ear anchors.
    move *= np.minimum(1, 1.0 / np.maximum(np.linalg.norm(move, axis=1), 1e-9))[:, None]
    q += move[inv]
    hit = w[inv] > 0
    p[hit] = q[hit] / 1000
    # Soften the abrupt shading transition over the same band.
    ns = n[first].astype(float)
    sn = ns.copy()
    for _ in range(13):
        sn = unit(sn + 0.48 * w[:, None] * (average(sn) - sn))
    n[hit] = sn[inv[hit]]
    write_dense(g, a["POSITION"], p)
    write_dense(g, a["NORMAL"], n)
    print("temple", hit.sum(), np.linalg.norm(move, axis=1).max())


def cheek_normals(g, part):
    a = part["attributes"]
    p = read(g, a["POSITION"])
    n = read(g, a["NORMAL"])
    q = (p + read(g, part["targets"][1]["POSITION"])).astype(float) * 1000
    _, first, inv = np.unique(np.round(q, 3), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    xyz = q[first]
    x, y, z = xyz.T
    u = abs(x - 2.946)
    w = ramp(1410, 1426, y) * ramp(1500, 1473, y) * ramp(23, 40, u) * ramp(77, 52, u)
    w *= ramp(-20, 10, z) * ramp(85, 61, z)
    faces = inv[read(g, part["indices"]).reshape(-1, 3)]
    edges = np.unique(
        np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [0, 2]]]), axis=1),
        axis=0,
    )
    src, dst = np.r_[edges[:, 0], edges[:, 1]], np.r_[edges[:, 1], edges[:, 0]]
    count = np.bincount(src, minlength=len(first)).clip(1)
    smooth = n[first].astype(float)
    for _ in range(12):
        near = np.zeros_like(smooth)
        np.add.at(near, src, smooth[dst])
        smooth = unit(smooth + 0.28 * w[:, None] * (near / count[:, None] - smooth))
    hit = w[inv] > 0
    n[hit] = smooth[inv[hit]]
    write_dense(g, a["NORMAL"], n)


# Use the fixed registration of the AI portraits from the AJ comparison.
# Each source supplies strands only in the region that faces its camera.
# Sample texture at the actual 3D point on each side of a UV seam.
VIEWS = [
    ("front", -3, 0.892778785, -0.00263254, 193.7193, 545.9427),
    ("45", 42, 1.147409787, 0.07759459, 218.0451, 655.9769),
    ("side", 83, 0.930020432, 0.02515457, 92.9647, 598.9583),
]


def reference(spec, x, y, z):
    name, yaw, u, v, dx, dy = spec
    file = Path(__file__).resolve().parents[1] / "luna_chin_2230" / f"ai-{name}.png"
    photo = np.asarray(Image.open(file).convert("RGB"), dtype=np.float32)
    if yaw > 0:
        photo = photo[:, ::-1]
        x = 2 - abs(x - 2)
    a = np.deg2rad(yaw)
    screen = np.c_[750 + 3 * (x * np.cos(a) + z * np.sin(a)), 3 * (1850 - y)]
    coord = (screen - [dx, dy]) @ np.linalg.inv([[u, v], [-v, u]]).T
    # Preserve filament contrast through the atlas re-sampling and the
    # trilinear filtering on device. Keep the low frequencies of the skin.
    high = photo - gaussian_filter(photo, (1.7, 1.7, 0))
    sharp = photo + 0.27 * high
    return np.column_stack(
        [
            map_coordinates(ch, coord[:, ::-1].T, order=1, mode="nearest")
            for ch in sharp.transpose(2, 0, 1)
        ]
    )


def write_atlas(data, atlas, blocks):
    """Transplant complete 4:2:0 units, including the adjacent chroma samples.

    A tight 8x8 patch can inherit a red or blue edge from the old colour
    plane when its new centre falls on skin instead of hair. The block
    helper accepts chroma only if a one-block border also belongs to the
    patch. Align to the 16px colour grid first, then add that border.
    """
    from io import BytesIO
    import tempfile
    import subprocess

    original = Image.open(BytesIO(data))
    dirty = np.any(np.asarray(original) != atlas, axis=2)
    units = dirty.reshape(256, 16, 256, 16).any(axis=(1, 3))
    mask = binary_dilation(units.repeat(2, axis=0).repeat(2, axis=1), structure=np.ones((3, 3)))
    with tempfile.TemporaryDirectory() as temp:
        source, paint, bits = [Path(temp) / f for f in ("base.jpg", "new.jpg", "cells.bin")]
        source.write_bytes(data)
        Image.fromarray(atlas).save(paint, qtables=original.quantization, subsampling=2)
        bits.write_bytes(mask.astype("u1").tobytes())
        output = subprocess.check_output([blocks, source, paint, bits])
    decoded = np.asarray(Image.open(BytesIO(output)))
    diff = (np.asarray(original) != decoded).reshape(512, 8, 512, 8, 3).any(axis=(1, 3, 4))
    if (diff & ~mask).any():
        raise ValueError("Changed pixels outside the head patch")
    return output


def separate_knot(g, atlas):
    """The knot borrows its texels from the left sweep in the old atlas.

    Copy the original patch to unused space, translating by entire 16px
    JPEG units. Preserve density, orientation and nape UVs.
    """
    key = g.j["meshes"][0]["primitives"][18]["attributes"]["TEXCOORD_0"]
    uv = read(g, key)
    knot = uv[:, 1] > 0.8
    if knot.sum() != 3785:
        raise ValueError("Unexpected knot topology")
    atlas[64:448, 848:1360] = atlas[3392:3776, 1632:2144]
    uv[knot] -= np.array([784, 3328]) / 4096
    write_dense(g, key, uv)


def temple_atlas(g, part, blocks):
    p = read(g, part["attributes"]["POSITION"]).astype(float) * 1000
    sample = _surface(g, p, (p[:, 1] > 1488) & (p[:, 2] > -116))
    col, row = sample[:, :2].astype(int).T
    x, y, z = sample[:, 2:].T
    u = abs(x - 2)
    angle = np.degrees(np.arctan2(u, z + 27))
    atlas = np.array(g.image(1))
    separate_knot(g, atlas)
    old = atlas[row, col].astype(float)
    # Avoid painting the eye sockets, ears or brows. Carry the roots
    # progressively lower toward the ear, with a smooth falloff at the nape.
    floor = np.interp(
        angle,
        [0, 14, 23, 30, 38, 50, 65, 73, 84, 110, 125, 180],
        [1525, 1526, 1526, 1523, 1513, 1495, 1489, 1492, 1502, 1503, 1498, 1515],
    )
    mask = ramp(floor, floor + 12, y) * ramp(-77, -40, z) * ramp(1640, 1624, y)
    mask *= ramp(168, 135, angle)
    # The oblique portrait meets the frontal fringe in the part and
    # the profile in the swept-back lengths. Both temples share a flow.
    front = ramp(29, 12, angle)
    side = ramp(46, 73, angle)
    weights = [front, 1 - front - side, side]
    total = np.zeros_like(old)
    norm = np.zeros_like(x)
    for spec, w in zip(VIEWS, weights):
        ids = np.flatnonzero((w > 0) & (mask > 0))
        rgb = reference(spec, x[ids], y[ids], z[ids])
        red = rgb[:, 0]
        hair = ramp(193, 76, red)
        # Bring the dark fibres into the linear-light coach palette.
        # Fade out highlights and background above the actual hair.
        covered = ramp(169, 99, old[ids, 0])
        keep = 1 - ramp(1575, 1600, y[ids]) * ramp(100, 165, red)
        keep *= 1 - ramp(-2, 16, rgb[:, 2] - red) * ramp(89, 145, red)
        keep = np.maximum(keep, ramp(1574, 1550, y[ids]))
        keep *= 1 - ramp(1603, 1623, y[ids]) * ramp(78, 121, red)
        keep *= 1 - ramp(1515, 1500, y[ids]) * ramp(73, 85, angle[ids]) * (1 - covered)
        # Bright pixels inside the new hairline are exposed scalp.
        # Match them to Luna's forehead, including the darker temples.
        local = np.where((old[ids, 0] > 170)[:, None], old[ids], [219.0, 171.0, 144.0])
        skin = local + np.clip((red - 225)[:, None], -57, 16) * [0.74, 0.76, 0.68]
        dye = np.maximum(8, (rgb - [43, 31, 26]) * [0.94, 0.89, 0.85] + [30, 19, 14])
        pigment = skin + (dye - skin) * hair[:, None]
        weight = w[ids] * keep
        total[ids] += weight[:, None] * pigment
        norm[ids] += weight
    target = total / np.maximum(1e-6, norm[:, None])
    alpha = mask * ramp(0.05, 0.65, norm)
    out = old + (target - old) * alpha[:, None]
    # Normalize chroma separately from filament brightness. On a
    # narrow UV island the JPEG chroma sampler sees both hair and
    # skin. Keep the mid-tones warm and the darker sweeps chestnut.
    hair_tone = ramp(164, 88, out[:, 0]) * alpha
    light = out @ [0.299, 0.587, 0.114]
    brown = np.column_stack([light * 1.15 + 2, light * 0.96 - 1, light * 0.85 - 2])
    out += (0.81 * hair_tone)[:, None] * (brown - out)
    # Suppress any remaining saturated reds along the outer blend.
    warm = ramp(137, 75, out[:, 0]) * ramp(1497, 1520, y) * ramp(-90, -47, z)
    excess = np.maximum(0, out[:, 0] - out[:, 1] * 1.25 - 9)
    out[:, 0] -= warm * excess * 0.94
    changed = (alpha > 0.001) | (warm * excess > 0.1)
    rr, cc = row[changed], col[changed]
    atlas[rr, cc] = np.clip(np.rint(out[changed]), 0, 255).astype("u1")
    occupied = np.zeros(atlas.shape[:2], bool)
    occupied[rr, cc] = True
    # Preserve neighbouring UV chart pixels; extend only into unoccupied
    # gutters. The coefficient writer keeps all untouched JPEG blocks.
    used = np.zeros_like(occupied)
    used[row, col] = True
    gutter = binary_dilation(occupied, iterations=4) & ~used
    gy, gx = np.where(gutter)
    near = cKDTree(np.c_[rr, cc]).query(np.c_[gy, gx])[1]
    atlas[gy, gx] = atlas[rr[near], cc[near]]
    idx = g.j["images"][1]["bufferView"]
    g.views[idx] = write_atlas(g.views[idx], atlas, blocks)
    print("temple atlas pixels", int(occupied.sum()))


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
            (80, 1494, 36),
            (79, 1462, 37),
            (69, 1427, 48),
            (66, 1401, 43),
        ],
        13,
        48,
        0.75,
        6,
    ),
    (
        [
            (49, 1568, 61),
            (69, 1535, 57),
            (78, 1496, 45),
            (75, 1463, 47),
            (70, 1441, 55),
            (72, 1419, 52),
        ],
        9,
        42,
        0.59,
        4,
    ),
    (
        [(56, 1570, 49), (78, 1541, 36), (87, 1516, 14), (83, 1480, 13), (77, 1453, 19)],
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
            (87, 1460, 23),
            (80, 1432, 33),
            (69, 1414, 43),
        ],
        10,
        52,
        0.60,
        4,
    ),
    (
        [(42, 1591, 56), (66, 1572, 44), (86, 1549, 35), (90, 1530, 15), (83, 1504, 12)],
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
    atlas[146:] = [32, 18, 12, 0]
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
        c[ids, 3] = round(255 * fade)
        left = 3 + 22 * i
        uv[ids, 0] = np.tile(np.linspace(left + 0.5, left + 21.5, cols), len(t)) / 512
        uv[ids, 1] = np.repeat(146.5 + 360 * t, cols) / 512
        atlas[146:507, left : left + 22, 3] = lock_map(223000 + i, count)
    for key, data in zip(("POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"), (p, n, c, uv)):
        write_dense(g, a[key], data)
    g.set_image(3, Image.fromarray(atlas))


def under_chin(p):
    # Ease the underside into the throat. Lift only the very bottom so the
    # cheek-to-chin profile and the closed mouth keep their existing shape.
    x, y, z = p.T
    dy = (1.04 + 0.56 * ramp(1.5, 14, abs(x - 2.946))) * ramp(1371, 1386, y) * ramp(1406, 1390, y)
    dy *= ramp(36, 16, abs(x - 2.946)) * ramp(33, 57, z) * ramp(82, 67, z)
    return np.stack((np.zeros_like(dy), dy, np.zeros_like(dy)), axis=1)


def blend_profile(p):
    """Blend the swept temple into the crown and soften the ear-to-cheek line."""
    x, y, z = p.T
    u = abs(x - 2.0)
    # Keep the high point of the original portrait at both temples.
    # Distribute its width through the side of the head, clear of the brow.
    sweep = np.exp(-(((y - 1529.5) / 32.0) ** 2))
    sweep *= ramp(1493, 1514, y) * ramp(1596, 1577, y)
    sweep *= ramp(63, 83, u) * ramp(-70, -28, z) * ramp(58, 24, z)
    dx = np.where(x < 2, -8.0, 6.05) * sweep
    # The ear on the right meets the cheek a little further forward.
    dx -= (
        1.1
        * ramp(58, 76, x)
        * ramp(1491, 1480, y)
        * ramp(1456, 1477, y)
        * ramp(7, 26, z)
        * ramp(59, 44, z)
    )
    # Maintain a shallow, continuous arch below the corner of the mouth.
    arch = np.exp(-(((y - 1420.5) / 5) ** 2)) * ramp(1410, 1416, y) * ramp(1434, 1428, y)
    arch *= ramp(21, 36, u) * ramp(64, 52, u) * ramp(42, 58, z) * ramp(80, 70, z)
    return np.stack((dx, np.zeros_like(dx), 0.55 * arch), axis=1)


def round_knot(p):
    # Round the flattened upper coil toward the centre parting.
    x, y, z = p.T
    rise = 2.85 * ramp(1614, 1646, y) * ramp(46, 11, abs(x - 3)) * ramp(-81, -114, z)
    return np.column_stack((np.zeros_like(rise), rise, np.zeros_like(rise)))


def match_ring(g, body, head):
    """Keep the original welded positions and one normal on both UV charts."""
    a, b = body["attributes"], head["attributes"]
    index = {tuple(p): i for i, p in enumerate(read(g, b["POSITION"]))}
    ring = [(i, index[tuple(p)]) for i, p in enumerate(read(g, a["POSITION"])) if tuple(p) in index]
    if len(ring) != 229:
        raise ValueError("Body and head no longer meet on the #2273 ring")
    ia, ib = np.array(ring).T
    ns = read(g, b["NORMAL"])
    ns[ib] = read(g, a["NORMAL"])[ia]
    write_dense(g, b["NORMAL"], ns)


def build(source, out, blocks):
    if sha256(source.read_bytes()).hexdigest() != BASE:
        raise ValueError("Expected shipped #2273 Luna as the input")
    g = Glb(source)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    for i in (0, 1, 15):
        transport(g, parts[i], cheek)
    cheek_normals(g, parts[1])
    transport(g, parts[1], temple_field, False)
    temple(g, parts[1])
    temple_atlas(g, parts[1], blocks)
    fringe(g, parts[17])
    for i in (0, 1, 15):
        transport(g, parts[i], under_chin, False)
        transport(g, parts[i], blend_profile)
    transport(g, parts[18], round_knot, False)
    match_ring(g, parts[0], parts[1])
    # The local displacement vanishes on the folded lip patch, put it back last.
    parts.append(patch)
    save_compact(g, out)
    print(sha256(out.read_bytes()).hexdigest(), out.stat().st_size)


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]).resolve())
