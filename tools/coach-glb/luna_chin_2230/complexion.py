"""One skin reflectance field shared by the Head and Body primitives."""
import numpy as np
from weld_seam import read, write_dense
from jaw_normals import ramp


def grade(old, xyz):
    x, y, z = xyz.T
    side = abs(x-2.946)
    # Cover both sides of the welded jaw and fade above the shoulder straps.
    cut = 1321 + 36*ramp(17, 39, side)
    visible = ramp(cut, 1374, y) * ramp(1585, 1554, y)
    # Avoid the roots and the inside of the mouth. Leave the lip sheets alone.
    visible *= 1 - ramp(1382, 1438, y) * ramp(-18, -62, z)
    visible *= 1 - ramp(1386, 1408, y) * ramp(1472, 1442, y) * ramp(24, 56, z) * ramp(59, 38, side)
    # Remove old baked vertex shadow. The neck used to be pre-darkened
    # more strongly than the face. Keep the physical normals and skin grain.
    lift = ramp(1485, 1410, y)
    gain = np.array([.28, .46, .71]) + lift[:,None]*[.60, .53, .29]
    rgb = old[:, :3].astype(float)
    result = old.copy()
    result[:, :3] = np.rint(rgb + (255-rgb)*gain*visible[:, None]).astype(np.uint8)
    return result


def colours(source, model):
    parts = model.j['meshes'][0]['primitives'][:2]
    positions, arrays = [], []
    for p in parts:
        q = p['attributes']
        pos = read(model, q['POSITION']).astype(float)
        xyz = 1000*(pos + read(model, p['targets'][1]['POSITION']))
        positions.append(pos)
        arrays.append(grade(read(source, q['COLOR_0']), xyz))

    # The same point can have several UV copies. Keep their original
    # alpha and use a common RGB only where Head and Body coincide.
    common = set(map(tuple, positions[0])) & set(map(tuple, positions[1]))
    groups = {point: [] for point in common}
    for pos, rgba in zip(positions, arrays):
        for point, value in zip(map(tuple, pos), rgba):
            if point in groups:
                groups[point].append(value)
    for copies in groups.values():
        shared = np.max(copies, axis=0)[:3]
        for value in copies:
            value[:3] = shared
    return arrays


def complexion(g, blocks):
    _skin(g, blocks)
    for p, new in zip(g.j['meshes'][0]['primitives'][:2], colours(g, g)):
        key = p['attributes']['COLOR_0']
        old = read(g, key)
        print(key, 'skin vertices', (old != new).any(axis=1).sum(), 'max gain', (new-old).max(axis=0))
        write_dense(g, key, new)


def _skin(g, blocks):
    from strands import _surface
    from luna_mei_2179.model import patch_jpeg
    p = g.j['meshes'][0]['primitives'][1]
    xyz = 1000*(read(g, p['attributes']['POSITION']).astype(float)
              + .8*read(g, p['targets'][0]['POSITION']))
    x,y,z = xyz.T
    keep = (y > 1382) & (y < 1495) & (z > -34)
    data = _surface(g, xyz, keep)
    x,y,z = data[:, 2:].T
    side = abs(x-2.946)
    cheek = ramp(1386, 1403, y)*ramp(1441, 1425, y)*ramp(-23, 1, z)
    cheek *= ramp(14, 24, side)*ramp(54, 39, side)*ramp(32, 54, z)
    # Maintain the welded neck boundary.
    from scipy.spatial import cKDTree
    body = g.j['meshes'][0]['primitives'][0]
    ring = set(map(tuple, read(g, body['attributes']['POSITION'])))
    match = [i for i, point in enumerate(read(g,p['attributes']['POSITION'])) if tuple(point) in ring]
    dist = cKDTree(xyz[match]).query(data[:,2:])[0]
    cheek *= ramp(.8, 11, dist)
    use = cheek > 0
    u,v = data[use,:2].astype(int).T
    img = np.array(g.image(1))
    src = img[v,u].astype(float)
    r, green, b = src.T
    m = cheek[use]*ramp(164, 206, r)*ramp(100, 82, r-green)
    red = np.maximum(0, r-green-36.5)
    total = np.maximum(0, r-b-56.5)
    lift = .27*np.clip(225-r, -3, 20)
    lift += np.clip(228-r, -5, 6)*ramp(4, 19, red)*.38
    out = src + m[:,None]*(lift[:,None] + np.column_stack([np.zeros_like(r),red*.99,total*.91]))
    img[v,u] = np.rint(out).clip(0,255).astype(np.uint8)
    view = g.j['images'][1]['bufferView']
    g.views[view] = patch_jpeg(g.views[view], img, blocks)
