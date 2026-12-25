"""Local normals for Mei's closed chin, including its welded Body / Head ring."""
import numpy as np
from weld_seam import read, write_dense


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def jaw_normals(g):
    """Call after reshaping and welding both copies. Leave the lips and textures alone."""
    parts = g.j['meshes'][0]['primitives'][:2]
    if [g.j['materials'][p['material']]['name'] for p in parts] != ['Body', 'Head']:
        raise ValueError('Expected the Mei body and face')

    pos = [read(g, p['attributes']['POSITION']) for p in parts]
    count = len(pos[0])
    rest = np.vstack(pos).astype(float)
    # Her app idle pose is mouthClosed=1. The bare rest surface is a smile
    # with a different jaw angle. The original normals tip forward under the chin.
    closed = g.j['meshes'][0]['extras']['targetNames'].index('mouthClosed')
    delta = np.vstack([read(g, p['targets'][closed]['POSITION']) for p in parts])
    points = (rest + delta) * 1000
    body, head = [read(g, p['indices']).reshape(-1, 3).astype(int) for p in parts]
    triangles = np.vstack((body, head + count))

    # As in weld_seam.open_edge, one key per micron, even at UV splits.
    _, first, group = np.unique(rest.round(6), axis=0, return_index=True, return_inverse=True)
    group = group.ravel()
    faces = group[triangles]
    a, b, c = points[triangles].transpose(1, 0, 2)
    area = np.cross(b - a, c - a)
    totals = np.zeros((len(first), 3))
    for col in faces.T:
        np.add.at(totals, col, area)
    smooth = unit(totals)

    # Even out the different sampling densities along both sides of the ring.
    # Use only mesh neighbours so a nearby fold cannot leak into the jaw.
    src = faces.ravel()
    dst = np.roll(faces, -1, axis=1).ravel()
    for _ in range(30):
        nearby = np.zeros_like(totals)
        np.add.at(nearby, src, smooth[dst])
        np.add.at(nearby, dst, smooth[src])
        smooth = unit(smooth + unit(nearby))

    # Stop below the lip sheet (abs(x - 2.946) < 40, z > 57, y > 1405).
    # Follow the jaw upwards only at the sides and behind this sheet.
    x, y, z = points[first].T
    side = np.abs(x - 2.946)
    rise = 43 * np.maximum(ramp(24, 44, side), ramp(62, 41, z))
    weight = (ramp(1350, 1381, y) * ramp(-27, 16, z) * ramp(70, 51, side)
              * ramp(1413 + rise, 1398 + rise, y))
    # Keep authored lighting at the joins to the original skin around the lips.
    weight *= (1 - .96 * ramp(41, 62, z) * ramp(1397, 1411, y))
    weight *= 1 - .72 * ramp(1391, 1419, y)
    edge = ramp(1362, 1392, y) * ramp(1458, 1419, y) * ramp(-34, 4, z) * ramp(69, 46, z)
    weight = np.maximum(weight, .93 * edge)
    rim = ramp(1383, 1397, y) * ramp(1451, 1410, y) * ramp(20, 34, side) * ramp(77, 59, z) * ramp(23, 43, z)
    weight = np.maximum(weight, .77 * rim)
    smooth[:, 1] -= .105 * rim
    # In the closed coordinate system the lower side of a smile curves
    # from the chin pad (28,1406,72) towards the ear (40,1416,66).
    # Carry the smooth normal over the whole turn, including the front
    # slope. Stop before reaching the lip sheet above it.
    u = side - 28
    h = y - 1406 - .70*u
    bend = np.exp(-(u/14)**2 - ((z-71)/10)**2 - (h/9.7)**2)
    bend *= ramp(1375, 1391, y)*ramp(48, 60, z)*ramp(10, 23, side)*ramp(84, 75, z)*ramp(1424, 1412, y)
    bend *= ramp(5., -1.5, h)
    bend *= np.where(x > 0, 1., .67)
    weight = np.maximum(weight, np.minimum(1., .92*bend))
    smooth[:, 1] -= .48*bend
    # Ease the shadow across the neck immediately behind the jaw.
    throat = ramp(1363, 1394, y)*ramp(1433, 1412, y)*ramp(21, 33, side)
    throat *= ramp(55, 46, side)*ramp(33, 7, z)*ramp(-44, -17, z)
    smooth[:, 1] += .18*throat
    smooth[:, 2] += .36*throat
    weight = np.maximum(weight, .94*throat)
    smooth = unit(smooth)
    ids = [p['attributes']['NORMAL'] for p in parts]
    normals = np.vstack([read(g, i) for i in ids])
    source = normals[first].astype(float)
    corrected = unit(source + weight[:, None] * (smooth - source))
    hit = weight[group] > 0
    normals[hit] = corrected[group[hit]]
    write_dense(g, ids[0], normals[:count])
    write_dense(g, ids[1], normals[count:])
    return np.count_nonzero(hit)
