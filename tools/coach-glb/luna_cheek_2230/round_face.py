"""Round the lower cheeks and soften the inner corners on the groomed #2348."""
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline, RectBivariateSpline

from finish import Glb, ramp, read, transport, save_compact, write_dense, unit
from weld_seam import weld

INPUT = "4083b2484bcd973c003b5102f717038b0bf6dda077c03b3a051219cdb6df9ea7"
MID = 2.946
# In the closed-mouth pose. Positive depth is towards the viewer, in mm.
DIST = [12, 18, 22, 27, 31, 37, 45, 53, 60, 69, 78]
Y = [1403, 1413, 1419, 1425, 1431, 1439, 1446, 1455, 1464, 1472]
DEPTH = RectBivariateSpline(Y, DIST, [
    [0]*11,
    [0]*11,
    [0, .1, .4, .7, .9, .4, -.1, -.4, -.7, 0, 0],
    [0, 0, 2.0, 2.0, 1.7, -.2, -.5, -.3, -.6, 0, 0],
    [0, 1.6, 4.0, 4.95, 2.4, -2.3, -4.0, -1.4, -.4, -.5, 0],
    [0, 1.3, 3.6, 4.6, 3.3, -1.3, -3.2, -1.45, -.4, -.6, 0],
    [0, .9, 3.05, 3.45, 2.1, -1.1, -3.4, -1.1, -.25, -.4, 0],
    [0, .2, .9, 1.4, .8, -.5, -.85, -.2, -.1, -.3, 0],
    [0]*11,
    [0]*11,
])
WIDTH = CubicSpline([1379, 1395, 1405, 1416, 1425, 1435, 1447, 1462, 1472],
                    [0, .8, 1.7, 2.3, 2.7, 2.65, 1.55, .47, 0], bc_type='clamped')


def cheek(p):
    x, y, z = p.T
    u = abs(x - MID)
    dx = WIDTH(y.clip(1379, 1472)) * np.sign(x - MID) * ramp(20, 49, u)
    dx *= ramp(-26, 10, z) * ramp(61 + 12*ramp(1420, 1432, y), 45, z) * ramp(72, 63, u)
    # Carry the extra width into the chin, just below the smile.
    dx += (1.0 * np.sign(x - MID) * ramp(16, 32, u) * ramp(53, 40, u)
           * ramp(35, 57, z) * ramp(79, 68, z) * np.exp(-((y-1413)/10)**2) * ramp(1393, 1401, y) * ramp(1428, 1420, y))
    return np.column_stack((dx, np.zeros_like(dx), np.zeros_like(dx)))


def chin(p):
    x, y, z = p.T
    u = abs(x - MID)
    # Ease the transition from a wider chin into the corners of the jaw.
    bulge = 0.37 * np.exp(-((y-1419)/9)**2 - ((u-38)/12)**2)
    bulge *= (ramp(40, 60, z) * ramp(80, 72, z) * ramp(1401, 1408, y)
              * ramp(1432, 1426, y) * ramp(13, 24, u))
    lift = .48 * ramp(1406, 1397, y) * ramp(1380, 1392, y)
    lift *= ramp(54, 70, z) * ramp(81, 75, z) * ramp(4, 12, u) * ramp(29, 19, u)
    return np.column_stack((np.zeros_like(z), lift, bulge))


def smile(p):
    # Translate the outer teeth sheet with the corners of the smile.
    u = abs(p[:, 0] - MID)
    dz = 2.0 * ramp(13, 18, u)
    return np.column_stack((np.zeros_like(dz), np.zeros_like(dz), dz))


def volume(p):
    """Depth in closed coordinates, shared by the lip sheet, head and jaw."""
    x, y, z = p.T
    u = abs(x - MID)
    dz = DEPTH.ev(y, u) * ramp(13, 21, u) * ramp(78, 65, u)
    dz *= ramp(25, 52, z) * ramp(1414, 1423, y) * ramp(1464, 1455, y)
    dz *= 1 - 0.73*ramp(62, 70, z)*ramp(1429.5, 1425.5, y)*ramp(35, 26, u)
    dz *= ramp(85, 69 + 5*ramp(1434, 1441, y), z)
    # Keep the lip corners ahead of the cheek during opening.
    dz += (2.0 * ramp(13, 18, u) * ramp(32, 27, u) * ramp(52, 75, z)
           * ramp(1413, 1421, y) * ramp(1449, 1435, y))
    dz += (1.83 * ramp(14, 22, u) * ramp(33, 26, u) * ramp(67, 74, z)
           * ramp(1413, 1423, y) * ramp(1430.7, 1427, y))
    # Blend the new curvature into the malar area.
    dz += (0.85 * np.exp(-((y-1441)/14)**2 - ((u-56)/7)**2)
           * ramp(22, 52, z) * ramp(1418, 1426, y) * ramp(1464, 1454, y) * ramp(72, 65, u))
    dz += (1.34 * np.exp(-((y-1469)/15)**2 - ((u-49)/14)**2)
           * ramp(38, 67, z) * ramp(1446, 1455, y) * ramp(1492, 1483, y) * ramp(14, 30, u))
    # Feather the outer cheek into the orbital rim, away from the eyelids.
    dz += (1.38 * np.exp(-((y-1496)/15)**2 - ((u-56)/10)**2)
           * ramp(38, 58, z) * ramp(1466, 1479, y) * ramp(1518, 1503, y) * ramp(43, 53, u) * ramp(71, 63, u))
    return np.column_stack((np.zeros_like(dz), np.zeros_like(dz), dz))


def tear_duct(p):
    x, y, z = p.T
    u = abs(x - MID)
    dz = 5.0 * np.exp(-((u - 19.8)/6.9)**2 - ((y - 1499.5)/8.6)**2)
    dz *= ramp(5, 13, u) * ramp(31, 25, u) * ramp(54, 68, z)
    dz *= ramp(1479, 1491, y) * ramp(1518, 1506, y)
    return np.column_stack((np.zeros_like(dz), np.zeros_like(dz), dz))


def soften(g, part):
    """Diffuse only the local normals, across coincident UV boundaries."""
    a = part['attributes']
    p, normals = (read(g, a[k]) for k in ('POSITION', 'NORMAL'))
    points, first, ids = np.unique(p.round(6), axis=0, return_index=True, return_inverse=True)
    ids = ids.ravel()
    x, y, z = (points * 1000).T
    u = abs(x - MID)
    eye = ramp(5, 15, u)*ramp(39, 28, u)*ramp(1474, 1493, y)*ramp(1525, 1508, y)
    lower = ramp(14, 25, u)*ramp(73, 51, u)*ramp(1409, 1425, y)*ramp(1486, 1466, y)
    mix = .57 * np.maximum(.83 * eye, lower) * ramp(-2, 46, z)
    tri = ids[read(g, part['indices']).reshape(-1, 3)]
    tri = tri[mix[tri].max(1) > 0]
    smooth = normals[first].astype(float)
    src, dst = tri.ravel(), np.roll(tri, -1, axis=1).ravel()
    for _ in range(20):
        total = np.zeros_like(smooth)
        np.add.at(total, src, smooth[dst])
        np.add.at(total, dst, smooth[src])
        smooth = unit(smooth + mix[:, None]*(unit(total)-smooth))
    hit = mix[ids] > 0
    normals[hit] = smooth[ids[hit]]
    write_dense(g, a['NORMAL'], normals)


def match_closed_rows(g, part, rest):
    # In the closed pose, adjacent rows of the smiling lip sheet lie
    # within a few nanometres. Apply the same float-exact translation
    # to each connected group so that POSITION rounding preserves those edges.
    key = part['attributes']['POSITION']
    pos = read(g, key)
    closed = rest.astype(float) + read(g, part['targets'][1]['POSITION'])
    pairs = cKDTree(closed).query_pairs(1e-6, output_type='ndarray')
    graph = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(pos), len(pos)))
    _, group = connected_components(graph, directed=False)
    for label in np.unique(group[pairs[:, 0]]):
        hit = group == label
        move = (pos[hit].astype(float) - rest[hit]).mean(0)
        pos[hit] = rest[hit] + np.rint(move * 2**25) / 2**25
    write_dense(g, key, pos)


def blend_lip_normals(g, part, old):
    # Keep the cheek and lip sheet lit together as the smile opens. Their
    # closed poses sample different sides of the same displacement field.
    a = part['attributes']
    x, y, z = (read(g, a['POSITION']) * 1000).T
    mix = ramp(49, 32, abs(x - MID)) * ramp(1404, 1417, y)
    mix *= ramp(1458, 1440, y) * ramp(35, 54, z)
    normals = read(g, a['NORMAL'])
    hit = mix > 0
    normals[hit] = unit(normals[hit] + mix[hit, None] * (old[hit] - normals[hit]))
    write_dense(g, a['NORMAL'], normals)


def lip_transition(g, part, rest):
    # Where the thin mouth sheet meets the cheek in the smile, the closed
    # coordinates of the two surfaces differ by several millimetres.
    # Restore the original overlap progressively below each mouth corner.
    key = part['attributes']['POSITION']
    pos = read(g, key)
    x, y, z = (rest.astype(float) * 1000).T
    u = abs(x - MID)
    amount = np.interp(y, [1407, 1410, 1414, 1416, 1419, 1422, 1425, 1429],
                       [0, 0, 1.2, 2.5, 2.4, 1.4, .6, 0])
    offset = -amount * ramp(17, 25, u) * ramp(38, 30, u) * ramp(49, 60, z)
    pos[:, 2] += offset / 1000
    write_dense(g, key, pos)


def build(source, out):
    if sha256(source.read_bytes()).hexdigest() != INPUT:
        raise ValueError("Expected the groomed #2348 model")
    g = Glb(source)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    assert g.j['materials'][patch['material']]['name'] == 'LipPatch'
    old = {i: read(g, parts[i]['attributes']['NORMAL']).copy() for i in (1, 15)}
    old_head = read(g, parts[1]['attributes']['POSITION']).copy()
    rest = read(g, parts[15]['attributes']['POSITION']).copy()
    for i in (0, 1, 15):
        transport(g, parts[i], volume)
        transport(g, parts[i], cheek)
    for i in (1, 2, 11, 12, 13, 14):
        transport(g, parts[i], tear_duct, False)
    transport(g, parts[16], smile)
    for i in (0, 1, 15):
        transport(g, parts[i], chin)
    lip_transition(g, parts[1], old_head)
    match_closed_rows(g, parts[15], rest)
    soften(g, parts[1])
    for i in old:
        blend_lip_normals(g, parts[i], old[i])
    count, far = weld(g)
    assert count == 229 and far == 0
    parts.append(patch)
    save_compact(g, out)
    print(sha256(out.read_bytes()).hexdigest(), out.stat().st_size)


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
