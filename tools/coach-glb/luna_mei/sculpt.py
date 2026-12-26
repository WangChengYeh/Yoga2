"""Mei's lower face. Work in millimetres, then write the two GLB poses in metres."""

import cv2
import numpy as np
from scipy.ndimage import map_coordinates

from weld_seam import read, write_dense, write_sparse


SMILE = 0.91
CHIN = 0.83
CROWN = 1.04
LIP = 0.97
PIGMENT = 0.90

# Eight crowns, each with 14 rows. The columns follow the upper lip.
CROWN_STARTS = (0, 322, 700, 1064, 1456, 1876, 2226, 2590, 2898)
CROWN_HEIGHTS = (0, -0.016, 0.021, -0.013, 0.009, -0.028, 0.014, 0.02)


def smooth(a, b, x):
    """Smoothstep with either a rising or a falling edge."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bell(t):
    return np.exp(-t * t)


def closed_lips(points):
    x, y, z = points.T
    offset = x - 2.946
    u = abs(offset)
    w = (smooth(40, 70, z) * smooth(1407, 1425, y)
         * smooth(1455, 1439, y) * smooth(53, 28, u))
    # Raise the corners and keep the lips in contact in the centre.
    dx = offset * 0.052 * w
    dy = (1.8 * smooth(4, 28, u) - 1.32) * w
    dz = -0.48 * smooth(10, 23, u) * w + 0.4 * bell((y - 1434) / 4) * bell(u / 14) * w
    return np.column_stack([dx, dy, dz])


def smile(points):
    x, y, z = points.T
    offset = x - 2.946
    u = abs(offset)
    w = (smooth(1408, 1426, y) * smooth(1462, 1442, y)
         * smooth(39, 66, z) * smooth(59, 33, u))
    lift = (smooth(1402, 1422, y) * smooth(1464, 1442, y)
            * smooth(41, 69, z) * smooth(55, 28, u))
    dx = 0.161 * offset * w
    dy = lift * (1.58 + 0.24 * smooth(3, 22, u) + 0.23 * np.tanh(offset / 10))
    dz = w * (-2.38 * smooth(8, 29, u) + 1.1 * bell(u / 14) * bell((y - 1436) / 6.5))

    # As the corners recede, lift the cheeks.
    cheek = (bell((u - 40) / 17) * bell((y - 1453) / 18) * smooth(37, 60, z)
             * smooth(1480, 1463, y) * smooth(1406, 1428, y) * smooth(59, 48, u))
    dx += 0.35 * np.sign(offset) * cheek
    dy += 1.63 * cheek
    dz += 1.12 * cheek

    # Round the cupid's bow and lift the upper lip at the incisors.
    mid = smooth(50, 77, z) * bell(u / 21) * smooth(1411, 1424, y) * smooth(1454, 1441, y)
    dy += mid * (0.24 + 1.34 * smooth(1427, 1433, y) + 0.46 * bell(u / 4.7))
    dz += mid * (-1.36 + 0.71 * smooth(1431, 1439, y))
    dz -= 0.34 * bell(u / 13) * smooth(65, 78, z) * bell((y - 1421) / 6)
    dz += 0.99 * bell((y - 1391) / 8) * smooth(42, 69, z) * bell(u / 26)
    return np.column_stack([dx, dy, dz])


def jaw(points):
    x, y, z = points.T
    w = (smooth(1348, 1380, y) * smooth(1417, 1398, y)
         * smooth(8, 49, z) * smooth(47, 12, abs(x - 2.946)))
    dy = w * (4.05 * bell((z - 49) / 19) + 1.74 * bell((z - 71) / 17))
    dz = w * (2.25 * bell((z - 61) / 21) + 0.55)
    return np.column_stack([np.zeros_like(x), dy, dz])


def shape_lips(g, part, fixed, moving):
    # Rows 10 and 11 close on a single line. The 12 hidden lining rows
    # follow the same 79 columns so that the mouth stays sealed at rest.
    row, col = divmod(np.arange(len(fixed)), 101)
    u = abs(col - 50)
    fixed[1122:1201] = fixed[1021:1100]
    fixed[3030:] = np.tile(fixed[1021:1100], (12, 1))
    moving[:, 2] += 1.73 * smooth(11, 17, row) * smooth(29, 23, row) * bell((u - 25) / 13)

    key = part['attributes']['COLOR_0']
    rgb = read(g, key).copy()
    zone = smooth(0, 5, row) * smooth(23, 16, row) * smooth(42, 28, u)
    rgb[:3030] *= 1 + PIGMENT * zone[:3030, None] * np.array([-0.044, 0.157, 0.116])
    rgb[3030:] *= [1.66, 1.52, 1.42]
    rim = smooth(43, 29, u) * smooth(11, 15, row) * smooth(25, 20, row)
    rgb[:3030] *= 1 + rim[:3030, None] * np.array([0.017, 0.036, 0.007])
    write_dense(g, key, np.clip(rgb, 0, 1))


def shape_teeth(g, part, points, closed, fixed, moving):
    key = part['attributes']['COLOR_0']
    rgb = read(g, key).copy()
    fixed[:, 2] -= 0.16
    for j, (start, stop) in enumerate(zip(CROWN_STARTS, CROWN_STARTS[1:])):
        section = slice(start, stop)
        rows = points[section].reshape(14, -1, 3)
        x, y, _ = rows.transpose(2, 0, 1)
        u = (x[0] - x[0, 0]) / (x[0, -1] - x[0, 0])
        edge = np.minimum(u, 1 - u)
        height = y[0] - y
        v = height / np.maximum(0.001, height[-1])
        distance = abs(x[0] - 2.94)

        # Track each column at its root. The preview smile has mouthClosed
        # at 0.21, leaving 0.79 of the rest displacement visible.
        top = rows[0]
        travel = smile(top) * SMILE + closed_lips(closed[start:start + len(top)]) * LIP / 0.79
        travel[:, 1] += 0.12
        travel[:, 2] += 0.19
        motion = moving[section]
        motion[:] = np.tile(travel, (14, 1))
        shift = (0.107 + 0.069 * smooth(0, 0.15, edge)
                 + 0.029 * bell((u - 0.55) / 0.3) + CROWN_HEIGHTS[j]) * smooth(26, 10, distance)
        depth = np.minimum(height, height[-1] * 0.73)
        motion[:, 1] += (-(shift * CROWN + 0.153 * smooth(23, 9, distance)) * depth).ravel()
        motion[:, 2] += (0.077 * smooth(0, 0.65, v) * smooth(29, 18, distance)).ravel()
        motion -= fixed[section]
        motion -= fixed[section] * (0.21 / 0.79)
        motion[:, 2] += 0.17

        # Warmer enamel with a broad reflection plus a narrow highlight.
        lobes = (bell((u - 0.32) / 0.26) * bell((v - 0.45) / 0.31)
                 + 0.42 * bell((u - 0.67) / 0.14) * bell((v - 0.55) / 0.31))
        glint = bell((u - 0.67) / 0.086) * bell((v - 0.38) / 0.115)
        glow = 1 + 0.11 * lobes + 0.06 * smooth(0.17, 0, edge) + 0.09 * smooth(0.65, 1, v)
        wet = 0.85 * glint + 0.095 * bell((v - 0.46) / 0.36) * smooth(0.18, 0, edge)
        rgb[section] *= glow.reshape(-1, 1) * [1.03, 0.965, 0.889]
        rgb[section] += wet.reshape(-1, 1) * np.array([0.98, 0.92, 0.83])
    write_dense(g, key, np.clip(rgb, 0, 1))


def round_closure(triangles, original, closed, positions, delta):
    """Keep nearly coincident crown rows oriented after float32 rounding."""
    def normals(vertices, faces):
        a, b, c = vertices[faces].transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    def flipped(before, after):
        return ((np.linalg.norm(before, axis=1) > 1e-8)
                & ((np.linalg.norm(after, axis=1) < 1e-8) | ((before * after).sum(1) <= 0)))

    base = positions.astype(float) * 1000
    nearly_closed = 0.999 * closed + 0.001 * original

    def defects(faces):
        change = delta.astype(float) * 1000
        return (flipped(normals(closed, faces), normals(base + change, faces))
                | flipped(normals(nearly_closed, faces), normals(base + 0.999 * change, faces)))

    for _ in range(32):
        bad = np.flatnonzero(defects(triangles))
        if not len(bad):
            return
        candidates = []
        for vertex in triangles[bad[0]]:
            adjacent = triangles[np.any(triangles == vertex, axis=1)]
            count = defects(adjacent).sum()
            for axis in range(3):
                current = delta[vertex, axis]
                for step in (1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 8, -8):
                    value = current + np.spacing(current) * step
                    delta[vertex, axis] = value
                    cost = defects(adjacent).sum()
                    if cost < count:
                        candidates.append((cost - count, abs(float(value) - current), vertex, axis, value))
                delta[vertex, axis] = current
        if not candidates:
            raise ValueError(f'Cannot preserve crown orientation at triangle {bad[0]}')
        _, _, vertex, axis, value = min(candidates)
        delta[vertex, axis] = value
    if defects(triangles).any():
        raise ValueError('Crown closure did not converge')


def blend_corners(g, part):
    """Reduce red from the painted mouth corners exposed during speech."""
    attrs = part['attributes']
    material = g.j['materials'][part['material']]
    texture = material['pbrMetallicRoughness']['baseColorTexture']['index']
    image = g.j['images'][g.j['textures'][texture]['source']]
    atlas = cv2.imdecode(np.frombuffer(g.views[image['bufferView']], 'u1'), cv2.IMREAD_COLOR)
    uv = read(g, attrs['TEXCOORD_0'])
    coords = [(uv[:, 1] % 1) * atlas.shape[0] - 0.5, (uv[:, 0] % 1) * atlas.shape[1] - 0.5]
    red, green = [map_coordinates(atlas[:, :, i], coords, mode='nearest', order=1).astype(float)
                  for i in (2, 1)]

    opened = read(g, part['targets'][0]['POSITION']).astype(float)
    x, y, z = (read(g, attrs['POSITION']).astype(float) * 1000 + opened * 1000).T
    u = abs(x - 2.94)
    edge = 1411 + 0.97 * (u - 24)
    region = (smooth(13, 19, u) * smooth(40, 33, u) * smooth(57, 66, z)
              * smooth(1431, 1423, y) * smooth(1395, 1404, y))
    region *= smooth(-6, -0.5, y - edge) * smooth(10, 4.5, y - edge)
    excess = np.maximum(0, red - green - 42)
    correction = np.clip(excess * 0.89 + 3, 0, 32) * region
    gain = 1 + correction[:, None] * np.array([-0.0017, 0.011, 0.008])
    color = read(g, attrs['COLOR_0']).copy()
    color[:, :3] = np.rint(color[:, :3] * gain).clip(0, 255).astype('u1')
    write_dense(g, attrs['COLOR_0'], color)


def sculpt(g):
    """Apply Mei's smile on the Lin mesh, keeping the welded neck intact."""
    parts = g.j['meshes'][0]['primitives']
    if len(parts) != 21 or g.j['materials'][parts[-1]['material']]['name'] != 'LipPatch':
        raise ValueError('Expected the folded lip sheet on the Lin mesh')
    patch = parts.pop()
    for index in (0, 1, 15, 16, 20):
        part = patch if index == 20 else parts[index]
        position = part['attributes']['POSITION']
        target = part['targets'][1]['POSITION']
        rest = read(g, position).copy()
        delta = read(g, target).copy()
        original = rest.astype(float) * 1000
        closed = original + delta.astype(float) * 1000
        x, y, z = closed.T
        ids = np.flatnonzero((abs(x - 3) < 61) & (y > 1346) & (y < 1486) & (z > 4))
        points = original[ids]
        fixed = closed_lips(closed[ids]) * LIP
        moving = smile(points) * SMILE + jaw(points) * CHIN

        if index == 1:
            # Keep submerged surfaces clear of the moving lips.
            x, y, z = points.T
            mask = 1 - (smooth(1407, 1418, y) * smooth(1443, 1436, y)
                        * smooth(19, 12, abs(x - 3)) * smooth(79, 68, z))
            moving *= mask[:, None]
            fixed *= mask[:, None]
        if index in (15, 16):
            if len(ids) != len(original):
                raise ValueError('Unexpected lip or crown layout')
            if index == 15:
                shape_lips(g, part, fixed, moving)
            else:
                shape_teeth(g, part, original, closed, fixed, moving)
            # Use a common sub-millimetre grid for both sides of the contact.
            fixed = np.rint(fixed * 0.001 * 2**19) * 1000 / 2**19
            moving = np.rint(moving * 0.001 * 2**19) * 1000 / 2**19
        if index in (0, 1):
            moving[np.max(abs(moving), axis=1) < 0.001] = 0

        if part is patch:
            delta[ids] += fixed * 0.001
        else:
            # Cancel the smile displacement at full closure.
            rest[ids] += (fixed + moving) * 0.001
            delta[ids] -= moving * 0.001
        if index == 16:
            faces = read(g, part['indices']).reshape(-1, 3)
            round_closure(faces, original, closed, rest, delta)
        write_dense(g, position, rest)
        write_target = write_sparse if 'sparse' in g.j['accessors'][target] else write_dense
        write_target(g, target, delta)

    blend_corners(g, parts[1])
    # Only mouthClosed can unfold the sheet. Keep every mouthOpen vector at zero.
    opened = patch["targets"][0]["POSITION"]
    write_dense(g, opened, np.zeros_like(read(g, opened)))
    parts.append(patch)
