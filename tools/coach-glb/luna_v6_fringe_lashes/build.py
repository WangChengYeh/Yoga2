"""Luna V6: clean the painted fringe, dress three cards and seat the upper lashes."""

from hashlib import sha256
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import cv2
import jpeglib
import numpy as np
from scipy.fft import dctn
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luna_chin_2230.strands import _ramp as ease, _surface
from luna_willow.compact import save_compact
from weld_seam import Glb, read, weld, write_dense

SOURCE = "1a2aed0e35843acc9b782d20350db73a1d049fee0c5ca34184f75d1a361df560"


def creases():
    # Follow each existing crease in skin coordinates. Soften the dark upright
    # strokes where they cross it, leaving the eyeliner, fold and lower lid.
    # Traced in the 1680 x 450 front view. Sample every 2 mm outwards.
    # Image row 225 is y = 1507 mm, at 15 pixels per mm.
    knots = np.arange(22, 53, 2)
    for side, profile in [
        (
            -1,
            [
                147,
                131,
                123,
                120,
                119,
                121,
                124,
                129,
                136,
                145,
                154,
                168,
                180,
                192,
                207,
                224,
            ],
        ),
        (
            1,
            [
                165,
                147,
                134,
                128,
                125,
                125,
                125,
                128,
                133,
                140,
                151,
                160,
                170,
                184,
                199,
                216,
            ],
        ),
    ]:
        curve = CubicSpline(knots, 1507 + (225 - np.array(profile)) / 15.0)
        yield side, curve


def soften_ink(samples, atlas, delta):
    for side, curve in creases():
        a = samples[
            (side * samples[:, 2] > 19)
            & (side * samples[:, 2] < 55)
            & (samples[:, 3] < 1521)
        ]
        u, v, x, y = a[:, :4].T
        x = side * x
        h = y - curve(x)
        use = (x > 23) & (x < 51) & (h > -1.35) & (h < 5.1)
        tree = cKDTree(np.c_[x, h])
        u, v = u[use].astype(int), v[use].astype(int)
        along = x[use, None] + np.linspace(-1.45, 1.45, 23)
        ids = tree.query(
            np.stack([along, np.broadcast_to(h[use, None], along.shape)], axis=2)
        )[1]
        ink = atlas[a[ids, 1].astype(int), a[ids, 0].astype(int)]
        residual = np.maximum(0, np.percentile(ink, 78, axis=1) - atlas[v, u] - 7)
        # Leave the horizontal line itself and blend towards the outer canthus.
        w = (
            ease(-1.35, 0.22, h[use])
            * ease(5.1, 3.9, h[use])
            * ease(23, 25, x[use])
            * ease(51, 47, x[use])
        )
        # Above the crease most of the apparent second row comes from
        # these strokes. Do not erase the softer shadow at their base.
        delta[v, u] = w * residual * (0.64 + 0.34 * ease(-0.3, 1.0, h[use]))
    print("Upper lash texels", np.count_nonzero(delta))


def restore_lids(samples, atlas, delta):
    """Heal only the former lash strokes on the upper side of each fold."""
    # Parameterise each lid by lateral distance and height above its crease.
    # Use the existing correction as a map of where the drawn hairs were.
    repair = np.zeros_like(delta)
    fade = np.zeros_like(delta)
    floor = np.full_like(delta, 100)
    for side, curve in creases():
        u, v, x, y, _ = samples[
            (side * samples[:, 2] > 20)
            & (side * samples[:, 2] < 54)
            & (samples[:, 3] < 1523)
        ].T
        u, v = u.astype(int), v.astype(int)
        x = side * x
        h = y - curve(x)
        floor[v, u] = h
        raw, stroke = atlas[v, u], delta[v, u]
        region = (h > 0.38) & (h < 5.85) & (x > 23) & (x < 49.5)
        # Extend just past the ink to include JPEG ringing and the faint
        # edges of each stroke. Do not use those edges as skin donors.
        dist = cKDTree(np.c_[x, h][(stroke > 9) & region]).query(np.c_[x, h])[0]
        w = (
            ease(0.38, 1.08, h)
            * ease(5.70, 4.85, h)
            * ease(23, 25, x)
            * ease(49.5, 46, x)
        )
        w *= ease(0.58, 0.142, dist)
        pick = w > 0
        # Fit a local plane for illumination. Keep the height window narrow
        # enough to follow the horizontal fine folds on the lid.
        X, H = x[pick, None], h[pick, None]
        keep = (dist > 0.235) & (stroke < 4) & (h > 0.35) & (h < 6.5)
        tree = cKDTree(np.c_[x[keep], h[keep] * 5])
        _, near = tree.query(np.c_[X, H * 5], k=50)
        j = np.flatnonzero(keep)[near]
        dx, dh = x[j] - X, h[j] - H
        weight = np.exp(-0.5 * ((dx / 0.85) ** 2 + (dh / 0.145) ** 2))
        weight /= weight.sum(1, keepdims=True)
        a = np.stack((np.ones_like(dx), dx, dh), axis=2)
        atw = (a * weight[:, :, None]).transpose(0, 2, 1)
        rhs = atw @ raw[j][..., None]
        fit = np.linalg.solve(atw @ a + np.diag([1.0e-7, 0.10, 0.001]), rhs)[:, 0, 0]
        # Texture detail from nearby unpainted upper lid, high-pass only.
        # Same side, no mirroring or tiling across the lid.
        skin_tree = cKDTree(np.c_[x, h])
        offset = skin_tree.query(np.c_[X + 0.42, H + 4.7])[1]
        b = raw[offset]
        _, neighbors = skin_tree.query(np.c_[x[offset], h[offset]], k=13)
        grain = np.clip(b - raw[neighbors].mean(1), -7, 7)
        target = fit + 0.88 * grain - 0.4
        fade[v[pick], u[pick]] = w[pick]
        repair[v[pick], u[pick]] = w[pick] * (target - raw[pick] - stroke[pick])
    return repair, fade, floor


def clean_skin(g, head):
    # Work across UV islands in the frontal plane, 10 samples per mm.
    x, y, z = head.T
    samples = _surface(g, head, (abs(x) < 57) & (y > 1502) & (y < 1586) & (z > 52))
    samples = samples[samples[:, 4] > 56]
    row, col = np.mgrid[:690, :940]
    xy = np.stack((col / 10 - 47, 1575 - row / 10), axis=2)
    near = cKDTree(samples[:, 2:4]).query(xy)[1]
    atlas = np.asarray(g.image(1).convert("L"), dtype=np.float32)
    u, v = samples[near, :2].astype(int).transpose(2, 0, 1)
    skin = atlas[v, u]

    # Keep the handoff at the hairline, the brow tufts and the bridge separate.
    # Coordinates in the frontal plane relative to the centre of Head, in mm.
    locks = [
        [
            (-16, 1537),
            (-11, 1546),
            (0, 1554),
            (11, 1550),
            (13, 1541),
            (10, 1530),
            (6, 1523),
            (-3, 1511),
            (-10, 1505),
            (-12.4, 1506),
            (-14, 1513),
            (-10.7, 1518),
            (-10.3, 1527),
            (-14.5, 1533),
        ],
        [
            (-37, 1537),
            (-29, 1551),
            (-25, 1557),
            (-18, 1568),
            (-12, 1565),
            (-13, 1550),
            (-12, 1548),
            (-19, 1537),
            (-30, 1536),
        ],
        [(-33, 1556), (-22, 1573), (-17, 1572), (-25, 1556)],
    ]
    mask = np.zeros(skin.shape, "uint8")
    for path in locks:
        cv2.fillPoly(
            mask, [np.rint((np.array(path) - [-47, 1575]) * [10, -10]).astype("i")], 1
        )
    blend = ease(0, 17, cv2.distanceTransform(mask, cv2.DIST_L2, cv2.DIST_MASK_PRECISE))

    # Estimate the underlying shading with a grey-scale closing across the
    # strands. The second, wider pass removes the shadow between close hairs.
    def blur(a, sigma):
        return cv2.GaussianBlur(a, (0, 0), sigma)

    def close(a, w, h):
        brush = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (w, h))
        return cv2.morphologyEx(a, cv2.MORPH_CLOSE, brush)

    dx, dy = xy.transpose(2, 0, 1)
    local = close(blur(skin, 1.4), 27, 19)
    broad = close(blur(local, 5), 109, 43)
    weight = ease(1516, 1531, dy) * ease(1551, 1540, dy) * ease(17, 6, abs(dx))
    tone = blur((1 - weight) * local + weight * broad, 8) - 1.8
    # Bring back the pore-scale residual from clean forehead on the same
    # atlas, turning it across the centre to avoid copying any strokes.
    pore = skin - blur(skin, 3.2)
    sx = np.where(dx < -15, -dx - 5, (dy - 1533) * 0.88)
    sy = np.where(dx < -15, dy - 1, 1555 + dx * 0.93)
    grain = cv2.remap(
        pore,
        ((sx + 47) * 10).astype("f"),
        ((1575 - sy) * 10).astype("f"),
        cv2.INTER_CUBIC,
    )
    amount = 0.49 + 0.43 * ease(1519, 1552, dy)
    fill = tone + np.clip(grain, -13, 16) * amount * np.where(dx < -15, 0.82, 1.0)
    iu, iv, x, y = samples[:, :4].T
    i, j = np.rint((1575 - y) * 10).astype(int), np.rint((x + 47) * 10).astype(int)
    ok = (i >= 0) & (i < len(skin)) & (j >= 0) & (j < skin.shape[1])
    i, j, u, v = i[ok], j[ok], iu[ok].astype(int), iv[ok].astype(int)
    delta = np.zeros_like(atlas)
    soften_ink(samples, atlas, delta)
    # Soften only the coloured shadow of the raised ink in the two
    # subsampled chroma channels. Skin outside the eye masks keeps its colour.
    tint = cv2.resize(
        np.maximum(delta - 16, 0), (2048, 2048), interpolation=cv2.INTER_AREA
    )
    heal, strength, height = restore_lids(samples, atlas, delta)
    delta[v, u] += blend[i, j] * (fill[i, j] - atlas[v, u])

    # Edit quantised residuals locally. No second JPEG pass over the face.
    view = g.j["images"][1]["bufferView"]
    with TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "head.jpg", Path(tmp) / "clean.jpg"
        src.write_bytes(g.views[view])
        jpg = jpeglib.read_dct(str(src))
        tiles = delta.reshape(512, 8, 512, 8).transpose(0, 2, 1, 3)
        use = np.any(tiles, axis=(2, 3))
        diff = dctn(tiles[use].astype(float), axes=(1, 2), norm="ortho")
        jpg.Y[use] += np.rint(diff / jpg.qt[0]).astype("int16")
        blocks = tint.reshape(256, 8, 256, 8).transpose(0, 2, 1, 3)
        used = np.any(blocks, axis=(2, 3))
        freq = dctn(blocks[used].astype(float), axes=(1, 2), norm="ortho")
        for plane, coefficient in [(jpg.Cb, 0.065), (jpg.Cr, -0.076)]:
            plane[used] += np.rint(coefficient * freq / jpg.qt[1]).astype("int16")

        # Quantise on top of the last revision. Keep blocks that contain
        # the dark crease or eyeliner byte-identical.
        def adjust(plane, diff, size, table, clearance):
            w = 4096 // size
            low = height.reshape(w, size, w, size).min((1, 3))
            blocks = diff.reshape(w, 8, w, 8).transpose(0, 2, 1, 3)
            selected = (low > clearance) & np.any(blocks, axis=(2, 3))
            freq = dctn(blocks[selected].astype(float), axes=(1, 2), norm="ortho")
            plane[selected] += np.rint(freq / jpg.qt[table]).astype("int16")

        adjust(jpg.Y, heal, 8, 0, 0.24)
        # Restore the slight warm cast of the adjacent lid at 4:2:0 resolution.
        chroma = cv2.resize(strength * 1.38, (2048, 2048), interpolation=cv2.INTER_AREA)
        adjust(jpg.Cb, -chroma, 16, 1, 0.32)
        adjust(jpg.Cr, chroma, 16, 1, 0.32)
        jpg.write_dct(str(dst), flags=["+OPTIMIZE_CODING"])
        g.views[view] = dst.read_bytes()
    print("Total texels", np.count_nonzero(delta), "of", atlas.size)


def fringe(g, attr):
    p = read(g, attr["POSITION"]).astype(float) * 1000
    rgba = read(g, attr["COLOR_0"]).copy()
    uv = read(g, attr["TEXCOORD_0"])
    cards = np.split(np.arange(len(p)), np.flatnonzero(np.diff(uv[:, 1]) < -0.5) + 1)
    assert len(cards) == 23
    # Each strip has five rails. Split their trajectories and vary the
    # extinction along each rail so wisps do not end together. The roots
    # and all cards along the temples retain the source fit.
    for k, sweep, lift, depth, opacity in [
        (7, [-0.8, -3.2, -4.4, -1.5], 8, [1.4, 2.0, 2.5, 3.0], [142, 118, 104, 56, 36]),
        (11, [1.3, 1.4, -0.9, -1.4], 5, [1.2, 1.7, 1.2, 3.3], [128, 108, 45, 76, 30]),
        (19, [1.6, 4.3, 6.6, 8.4], 13, [1.1, 1.1, 1.7, 2.0], [48, 78, 121, 94, 72]),
    ]:
        ids = cards[k].reshape(-1, 5)
        q = p[ids]
        t = np.linspace(0, 1, len(ids))[:, None]
        cross = np.linspace(-1, 1, 5)[None, :]
        w = ease(0.23, 0.65, t)
        tip = ease(0.40, 1, t)

        def bend(values):
            return CubicSpline(
                [0.23, 0.46, 0.65, 0.83, 1.0], [0, *values], bc_type="clamped"
            )(t.clip(0.23))

        q[:, :, 0] += bend(sweep) + 0.58 * cross * w * np.sin(6 * t + k)
        q[:, :, 1] += lift * tip + 1.4 * cross * tip
        q[:, :, 2] -= bend(depth) + 0.55 * w * cross
        if k == 11:
            q[:, :, 0] += (
                w * np.array([-0.78, -0.59, 0.53, 0.98, 1.47]) * np.sin(4.8 * t - 1.14)
            )
            q[:, :, 2] += w * cross * np.sin(5 * t) * 0.69
        p[ids] = q
        end = np.array(
            [0.92, 1.0, 0.84, 0.79, 0.76] if k != 19 else [0.76, 0.86, 1.0, 0.96, 0.91]
        )
        a = rgba[ids, 3]
        rgba[ids, 3] = np.rint(
            ((1 - w) * a + w * opacity) * (1 - ease(end - 0.34, end, t))
        )
    write_dense(g, attr["POSITION"], (p * 0.001).astype("f"))
    write_dense(g, attr["COLOR_0"], rgba)


def surface_z(triangles, xy):
    """Nearest skin at each lash root in a frontal orthographic projection."""
    a, b, c = triangles.transpose(1, 0, 2)

    def cross(u, v):
        return u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]

    ab, ac = b - a, c - a
    den = cross(ab, ac)
    den[abs(den) < 1e-9] = np.nan
    for point in xy:
        d = point - a[:, :2]
        s, t = cross(d, ac) / den, cross(ab, d) / den
        inside = (s >= 0) & (t >= 0) & (s + t <= 1)
        yield (a[:, 2] + s * ab[:, 2] + t * ac[:, 2])[inside].max()


def unit(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


def smooth_curl(line):
    """Separate tips in the side view, keeping the first segment and X fan fixed."""
    tip = line[:, -1, 1:].copy().reshape(2, 21, 2)
    for _ in range(18):
        diff = tip[:, :, None] - tip[:, None, :]
        gap = np.linalg.norm(diff, axis=3, keepdims=True)
        # Resolve overlaps mostly in depth so the front view keeps its lengths.
        repulsion = np.maximum(0.56 - gap, 0) * diff / np.maximum(gap, 1.0e-6)
        tip += repulsion.sum(axis=2) * [0.30, 0.44]
    arc = line[:, :, 1:]
    start = arc[:, 1]
    aim = tip.reshape(-1, 2) - start

    def angle(v):
        return np.arctan2(v[:, 0], v[:, 1])

    initial = angle(start - arc[:, 0])
    # Equal turns 1 through 5 give a chord in the direction of turn 3.
    step = (angle(aim) - initial) / 3
    turns = initial[:, None] + step[:, None] * np.arange(1, 6)
    direction = np.stack([np.sin(turns), np.cos(turns)], axis=2)
    scale = np.linalg.norm(aim, axis=1) / np.linalg.norm(direction.sum(axis=1), axis=1)
    arc[:, 2:] = start[:, None, :] + scale[:, None, None] * direction.cumsum(axis=1)


def lashes(g, attr, head, faces):
    # Three 54-vertex locks on the back of the head precede the 42 lashes.
    p = read(g, attr["POSITION"]).astype(float) * 1000
    n = read(g, attr["NORMAL"]).astype(float)
    uv = read(g, attr["TEXCOORD_0"]).copy()
    ids = np.arange(162, len(p)).reshape(42, 7, 3)
    old = p[ids].mean(2)
    assert (old[:, :, 2] > 60).all() and (p[:162, 2] < 0).all()
    root = old[:, 0].copy()
    side = np.sign(root[:, 0])
    i = np.arange(len(root)) % 21
    phase = i * 2.28 + 0.54 * side
    u = i / 20.0
    # The dark upper rim curves steeply down towards the tear duct.
    root[:, 0] += side * (0.19 * np.sin(phase) + 0.47 * np.exp(-i))
    root[:, 1] += (
        0.48
        + 0.14 * np.cos(phase * 1.9)
        + 0.83 * np.exp(-i)
        - 0.20 * (side > 0) * np.exp(-i)
    )
    lid = head[faces]
    lid = lid[
        (lid[:, :, 2].max(1) > 55)
        & (lid[:, :, 1].max(1) > 1505)
        & (lid[:, :, 1].min(1) < 1517)
    ]
    root[:, 2] = np.fromiter(surface_z(lid, root[:, :2]), float) - 0.16
    # Open fan, with shorter and less curled inner hairs. Keep the original
    # ring indexing and rotate each triangular cross section onto the new arc.
    length = (0.51 + 0.61 * ease(0, 0.68, u) - 0.17 * ease(0.78, 1, u)) * (
        1 + 0.095 * np.sin(phase) + 0.042 * np.cos(3.6 * i)
    )
    t = np.linspace(0.0, 1.0, 7)[None, :]

    def col(a):
        return a[:, None]

    dx = col(side * length) * (
        (2.34 * u[:, None] - 0.31 + 0.33 * col(np.cos(phase))) * t
        + col(0.71 * np.sin(phase * 1.57) + 0.75 * u) * t * t
    )
    dy = col(length * (3.37 + 0.53 * np.cos(phase * 1.23) - 0.47 * u)) * (
        0.19 * t + 0.39 * t * t + 0.42 * t**3
    )
    dz = col(length * (5.01 + 0.26 * np.sin(phase * 1.72))) * (1.49 * t - 0.49 * t * t)
    line = root[:, None, :] + np.stack((dx, dy, dz), axis=-1)
    smooth_curl(line)
    before = unit(np.gradient(old, axis=1))[:, :, None, :]
    after = unit(np.gradient(line, axis=1))[:, :, None, :]
    axis = np.cross(before, after)
    radial = unit(p[ids] - old[:, :, None, :])
    turn = np.cross(axis, radial)
    radial += turn + np.cross(axis, turn) / (
        1 + np.sum(before * after, axis=-1, keepdims=True)
    )
    radius = col((0.080 + 0.013 * u + 0.011 * np.cos(phase))) * (
        0.17 + 0.83 * (1 - t) ** 0.86
    )
    radius += (0.027 - radius[:, -1:]) * t**3
    p[ids] = line[:, :, None, :] + radius[:, :, None, None] * radial
    n[ids] = radial
    # Constant coordinates per strand, in flat chestnut/brown regions of Head.
    # No gradient through other atlas islands, even under minification.
    uv[ids] = (
        np.where((np.sin(phase) > 0.45)[:, None], [3748.5, 624.5], [276.5, 3916.5])[
            :, None, None, :
        ]
        / 4096
    )
    write_dense(g, attr["POSITION"], (p * 0.001).astype("f"))
    write_dense(g, attr["NORMAL"], n.astype("f"))
    write_dense(g, attr["TEXCOORD_0"], uv)
    print("Mean radii (root, tip), mm", radius.mean(0)[[0, -1]])
    for base in [old[:, 0], root]:
        gap = base[:, 2] - np.fromiter(surface_z(lid, base[:, :2]), float)
        print(
            "Signed distance along z, min / median / max (mm)",
            np.percentile(gap, [0, 50, 100]),
        )


def build(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Expected Luna V6 from aa9410b")
    if src.resolve() == dst.resolve():
        raise ValueError("Keep the input and output separate")
    cv2.setNumThreads(1)
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    head = read(g, parts[1]["attributes"]["POSITION"]).astype(float) * 1000
    clean_skin(g, head)
    fringe(g, parts[17]["attributes"])
    lashes(
        g, parts[10]["attributes"], head, read(g, parts[1]["indices"]).reshape(-1, 3)
    )
    # Recheck the original weld after the seam-aware atlas pass. The seam
    # is already coincident. The view check below also guards all deltas.
    pairs, gap = weld(g)
    assert pairs and gap == 0
    parts.append(patch)
    original = Glb(src)
    edited = {g.j["images"][1]["bufferView"]}
    for index, keys in [
        (10, ["POSITION", "NORMAL", "TEXCOORD_0"]),
        (17, ["POSITION", "COLOR_0"]),
    ]:
        attr = parts[index]["attributes"]
        if index == 10:
            locked = np.arange(1044) < 162
        else:
            uv = read(g, attr["TEXCOORD_0"])
            locked = ~np.isin(
                np.cumsum(np.r_[0, np.diff(uv[:, 1]) < -0.5]), [7, 11, 19]
            )
        for key in keys:
            accessor = attr[key]
            assert np.array_equal(
                read(original, accessor)[locked], read(g, accessor)[locked]
            )
            edited.add(g.j["accessors"][accessor]["bufferView"])
    assert all(
        blob == original.views[i] for i, blob in enumerate(g.views) if i not in edited
    )
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: build.py aa9410b.glb out.glb")
    build(Path(sys.argv[1]), Path(sys.argv[2]))
