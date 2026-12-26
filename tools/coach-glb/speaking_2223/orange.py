"""Split Orange's painted mouth along its arc and hinge the jaw (#2223).

Run with two paths: the GLB scripts/coach/make_animal.py makes from orange.json here, and the destination GLB.
The working coordinates and hinge offsets are in mm. GLB positions are in m.
"""
import argparse
import json
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'scripts/coach'))
from glb_edit import Glb
from cat_mouth import arc

SMILE = json.loads(Path(__file__).with_name('orange.json').read_text())['shape']['mouth']
ATTRS = ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0., 1.)
    return t * t * (3 - 2 * t)


def lip(x):
    # The painted line (cat_mouth.py) after make_animal.py's grown(): the head 1.16 times as large, the nose at 1266.04.
    # Offset 0.25 mm into the lower half of the stroke to avoid sliver faces.
    return 1265.79 + 1160 * arc(np.asarray(x) / 1160, SMILE)


def hinge(points):
    """Displace the lower lip and chin around X, fading into cheeks and neck."""
    x, y, z = points.T
    width = 51 + 32 * ramp(1206, 1150, y)
    amount = np.clip(1 - (x / width)**2, 0, 1)**1.65
    amount *= ramp(132, 172, z) * ramp(1141, 1154, y)
    angle = .295 * amount * (.46 + .54 * ramp(1138, 1218, y))
    c, s = np.cos(angle) - 1, np.sin(angle)
    return np.column_stack((0*x, (y-1219)*c - (z-88)*s, (y-1219)*s + (z-88)*c))


def split(shell, faces):
    """Insert matching upper and lower vertices on every edge the lip crosses."""
    pos, normals, uv, joints, weights = shell
    pts = pos.astype(float) * 1000
    x, y, z = pts.T
    side = y - lip(x)
    delta = hinge(pts)
    delta[side >= 0] = 0
    added, cut = [], {}

    crossing = (side[faces].min(1) < 0) & (side[faces].max(1) > 0) & (z[faces].min(1) > 160)
    touched = faces[crossing]
    edges = np.stack((touched, np.roll(touched, 1, axis=1)), axis=-1)
    for a, b in np.unique(np.sort(edges.reshape(-1, 2)), axis=0):
        if side[a] * side[b] >= 0:
            continue
        f = side[a] / (side[a] - side[b])

        def at(v):
            return v[a] * (1-f) + v[b] * f

        p = at(pts)
        if abs(p[0]) >= 54.2:
            continue
        if not np.array_equal(joints[a], joints[b]):
            raise ValueError('Cannot interpolate weights from different joints')
        n = at(normals)
        n /= np.linalg.norm(n)
        w = at(weights)
        w /= w.sum()
        cut[a, b] = len(pos) + len(added)
        for d in (np.zeros(3), hinge(p[None])[0]):
            added.append((p / 1000, n, at(uv), joints[a], w, d))

    def edge(a, b):
        return cut.get((min(a, b), max(a, b)))

    def point(i):
        return pts[i] if i < len(pos) else added[i-len(pos)][0] * 1000

    triangles = faces[~crossing].tolist()
    for tri in touched:
        pairs = list(zip(tri, np.roll(tri, -1)))
        hits = [i for i, pair in enumerate(pairs) if edge(*pair) is not None]
        if not hits:
            triangles.append(tri)
        elif len(hits) == 1:
            # At the corner both copies stay coincident at every weight.
            a, b, c = np.roll(tri, -hits[0])
            h = edge(a, b)
            if np.any(added[h+1-len(pos)][5]):
                raise ValueError('Loose mouth corner')
            triangles.extend([[a, h, c], [h, b, c]])
        else:
            for lower in (0, 1):
                ring = []
                for a, b in pairs:
                    if (side[a] < 0) == lower:
                        ring.append(a)
                    h = edge(a, b)
                    if h is not None:
                        ring.append(h + lower)
                # The short diagonal avoids thin triangles on the moving lip.
                if len(ring) == 4:
                    def diagonal(i):
                        return np.linalg.norm(point(ring[i]) - point(ring[i+2]))
                    if diagonal(1) < diagonal(0):
                        ring = ring[1:] + ring[:1]
                for i in range(1, len(ring) - 1):
                    triangles.append([ring[0], ring[i], ring[i+1]])

    columns = [added[h+1-len(pos)] for h in sorted(cut.values(), key=lambda j: point(j)[0])]
    body = [np.vstack((old, extra)).astype(old.dtype)
            for old, extra in zip(shell, zip(*added))]
    shifts = np.vstack((delta, [row[5] for row in added]))
    return body, np.asarray(triangles, '<u2'), (shifts / 1000).astype('<f4'), columns


def lining(columns, uv):
    """Fold the lining onto the closed seam. Opening recesses it behind both rims."""
    rows = [0, .06, .18, .42, .58, .62, .69, .83, .93, .98, 1]
    dark = [48, 18, 10, 12, 14, 28, 95, 122, 55, 40, 60]
    pink = [0, 0, 0, 0, 0, 30, 110, 138, 62, 19, 0]
    # uv: a uniform patch of the existing nose texture, tinted with COLOR_0.
    normal = [0, 0, 1]
    vertices, grid, triangles = [], [], []
    for p, _, _, joints, weights, d in columns:
        x = abs(p[0] * 1000)
        scale = np.clip(-d[1] / 32, 0., 1.)
        if not scale:
            grid.append([len(vertices)] * len(rows))
            vertices.append((p, normal, uv, joints, weights, d, [21, 6, 5, 255]))
            continue
        tongue = ramp(29, 11, x)
        col = []
        for t, red, blush in zip(rows, dark, pink):
            v = t + .13 * ramp(9, 31, x) * np.sin(np.pi*t)
            # Lift the tongue a little in front of the back wall.
            depth = scale * (16 * np.sin(np.pi*v)**.55 - 5*ramp(.57, .8, t)*ramp(.98, .83, t))
            shift = d if t == 1 else d * v - [0, 0, depth]
            color = np.array([red, red*.17, red*.22])
            if blush:
                color += tongue * (np.array([blush, blush*.4, blush*.46]) - color)
            color *= .35 + .65*ramp(0, .7, scale)
            col.append(len(vertices))
            vertices.append((p, normal, uv, joints, weights, shift, np.r_[np.rint(color), 255]))
        grid.append(col)

    for left, right in zip(grid, grid[1:]):
        for a, b, c, d in zip(left, left[1:], right, right[1:]):
            if a != b:
                triangles.append([a, b, c])
            if c != d:
                triangles.append([c, b, d])
    return list(map(np.asarray, zip(*vertices))), np.asarray(triangles, '<u2')


def check_seal(body, faces, delta, inside, lining_faces):
    # After welding coincident points every directed edge must have exactly
    # one reverse. Include morph and skinning in the key so animation cannot
    # pull apart a pair of vertices that touch only at rest.
    keys = np.vstack((np.column_stack((body[0], delta, body[3], body[4])),
                      np.column_stack((inside[0], inside[5], inside[3], inside[4]))))
    _, weld = np.unique(keys, axis=0, return_inverse=True)
    tri = weld.ravel()[np.vstack((faces, lining_faces.astype(int) + len(delta)))]
    other = np.roll(tri, -1, axis=1)
    edges = (tri * len(keys) + other).ravel()
    reverse = (other * len(keys) + tri).ravel()
    if len(np.unique(edges)) != len(edges) or not np.array_equal(np.sort(edges), np.sort(reverse)):
        raise ValueError('Mouth is not sealed')


def share_eye_buffers(g):
    """Both eyes read one buffer where their data are the same (normals: to a rounding error)."""
    left, right = (m['primitives'][0]['attributes'] for m in g.j['meshes'][1:3])
    accessors = g.j['accessors']
    views = g.j['bufferViews']
    duplicate = {}
    for key in ('NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'):
        a, b = (accessors[eye[key]]['bufferView'] for eye in (left, right))
        if not np.allclose(g.acc(left[key]), g.acc(right[key]), atol=1e-4) or views[a]['target'] != views[b]['target']:
            raise ValueError(f'Unexpected eye data for {key}')
        # glTF requires an explicit stride for a view used by several accessors.
        views[a]['byteStride'] = g.acc(left[key]).strides[0]
        duplicate[b] = a
    keep = [i for i in range(len(views)) if i not in duplicate]
    index = {old: new for new, old in enumerate(keep)}
    for ref in accessors + g.j['images']:
        old = ref['bufferView']
        ref['bufferView'] = index[duplicate.get(old, old)]
    g.j['bufferViews'] = [views[i] for i in keep]
    g.views = [g.views[i] for i in keep]


def shape(g):
    mesh = g.j['meshes'][0]
    prim, = mesh['primitives']
    keys = prim['attributes']
    shell = [g.acc(keys[k]) for k in ATTRS]
    body, faces, delta, columns = split(shell, g.acc(prim['indices']).reshape(-1, 3))
    xs = np.array([c[0][0] for c in columns]) * 1000
    if len(xs) < 25 or xs.min() > -45 or xs.max() < 45 or np.diff(xs).max() > 10:
        raise ValueError(f'Unexpected mouth seam: {xs.round(1)}')
    # A paw's large pad has the nose's colour, plain and far wider than the lining needs: the point at its middle.
    palm = np.linalg.norm(shell[0] - [.648, .955, .021], axis=1)
    inside, lining_faces = lining(columns, shell[2][palm.argmin()])
    for i, old in enumerate(shell):
        inside[i] = inside[i].astype(old.dtype)
    inside[5] = (inside[5] / 1000).astype('<f4')
    check_seal(body, faces, delta, inside, lining_faces)

    accessors = g.j['accessors']

    def view(data, **attrs):
        index = len(g.views)
        g.views.append(data.tobytes())
        g.j['bufferViews'].append({'buffer': 0, **attrs})
        return index

    def accessor(data, fmt, target=34962, **attrs):
        index = len(accessors)
        ct = {'f': 5126, 'H': 5123, 'B': 5121}[data.dtype.char]
        accessors.append(dict(bufferView=view(data, target=target), componentType=ct,
                              count=len(data), type=fmt, **attrs))
        return index

    def replace(index, data):
        a = accessors[index]
        a['count'] = len(data)
        g.views[a['bufferView']] = data.tobytes()
        return a['type']

    def bounds(data):
        return dict(min=data.min(0).tolist(), max=data.max(0).tolist())

    # Share the body material. Only the lining needs vertex colors.
    cavity = {'attributes': {}, 'material': prim['material']}
    mesh['primitives'].append(cavity)
    for i, name in enumerate(ATTRS):
        fmt = replace(keys[name], body[i])
        box = bounds(inside[i]) if name == 'POSITION' else {}
        cavity['attributes'][name] = accessor(inside[i], fmt, **box)
    replace(prim['indices'], faces.ravel())
    cavity['indices'] = accessor(lining_faces.ravel(), 'SCALAR', 34963)
    cavity['attributes']['COLOR_0'] = accessor(inside[6].astype('u1'), 'VEC4', normalized=True)
    cavity['targets'] = [{'POSITION': accessor(inside[5], 'VEC3', **bounds(inside[5]))}]

    # Only a small patch of the full body moves, so store just those deltas.
    which = np.flatnonzero(delta.any(1)).astype('<u2')
    target = len(accessors)
    sparse = {'count': len(which),
              'indices': {'bufferView': view(which), 'componentType': 5123},
              'values': {'bufferView': view(delta[which])}}
    accessors.append(dict(count=len(delta), componentType=5126, type='VEC3',
                          **bounds(delta), sparse=sparse))
    prim['targets'] = [{'POSITION': target}]
    mesh['weights'] = [0]
    mesh['extras'] = {'targetNames': ['mouthOpen']}
    print('mouthOpen', len(which), 'moving body vertices, drop (mm)', -delta[:, 1].min() * 1000)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    model = Glb(args.source)
    if model.j['meshes'][0].get('extras', {}).get('targetNames'):
        raise ValueError('This one has a mouth already')
    share_eye_buffers(model)
    shape(model)
    model.save(args.output)
    print(sha256(args.output.read_bytes()).hexdigest(), args.output.stat().st_size)
