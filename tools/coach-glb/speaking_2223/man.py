"""Issue 2223. Add mouthOpen to the original male coach GLB.

Geometry calculations use millimetres in the neutral bind pose, +Z forward.
"""
import argparse
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from glb_edit import Glb
from jaw import smooth, turn


BASE = "66e6f36432b65f32692e5b4e3d400a9c1b9eebf42a8e7ff4e6c8cd8c0690b69a"
HINGE = {"pivot": np.array([0, 1685, 56]), "angle": np.deg2rad(5.65)}


def roll(p):
    return turn(p, HINGE) - p


def lip_weights(p, faces):
    # The two lips already separate at the opening. Determine their sides
    # by connectivity (not height, since the rims overlap near each corner).
    v, i = np.unique(p, axis=0, return_inverse=True)
    f = i.ravel()[faces]
    a = f.ravel()
    b = f[:, [1, 2, 0]].ravel()
    mask = np.maximum(abs(v[a, 0]), abs(v[b, 0])) < 23
    graph = csr_matrix((np.ones(mask.sum()), (a[mask], b[mask])), shape=(len(v), len(v)))
    labels = connected_components(graph, directed=False)[1][i.ravel()]
    x, y, _ = p.T
    w = smooth(y, 1645.6, 1634.5)
    lower = labels == labels[102]
    upper = labels == labels[78]
    if upper[102]:
        raise ValueError("Upper and lower lip seeds must belong to different rims")
    w[lower] = 1 - (abs(x[lower]) / 24.5) ** 1.85 * smooth(y[lower], 1635, 1644)
    w[upper] = 0
    return w


def jaw_weights(p):
    x, y, z = p.T
    return (smooth(y, 1645.6, 1634.5) * smooth(y, 1593, 1606) *
            smooth(abs(x), 69, 34) * smooth(z, 85, 125))


def aperture():
    # A shallow, recessed inner surface unfurls behind the parted lips.
    x, t = np.meshgrid(np.linspace(-24., 24., 49), np.linspace(0, 1, 9))
    n = x.shape[1]
    i = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    triangles = np.vstack([np.c_[i, i + n, i + 1], np.c_[i + 1, i + n, i + n + 1]])
    x, t = x.ravel(), t.ravel()
    u = abs(x)
    # Sampled along the underside of the original upper lip. Fold the lining
    # just inside that rim at rest. Unfold down and back into the lower lip,
    # with the centre recessed to suggest depth as the jaw drops.
    line = [0, 3, 8, 11, 15.5, 18, 20.7, 22, 24]
    depth = np.interp(u, line, [151.3, 151.4, 150.4, 149.2, 147., 144.7, 143., 142.4, 141.])
    top = np.interp(u, line, [1644., 1643.95, 1644.2, 1644.1, 1644., 1644.4, 1645.1, 1645.4, 1645.7])
    rest = np.c_[x, top + 1.2 - .035 * t, depth - .35]
    floor = np.c_[x, top - 4.05, depth - 1.95]
    end = floor + roll(floor) * (1 - (u / 24.5) ** 1.85)[:, None]
    opened = rest + t[:, None] * (end - rest)
    opened[:, 2] -= np.sin(np.pi * t) * 1.83
    colors = np.interp(t, [0, .22, .49, .65, .74, .82, 1],
                       [.025, .012, .018, .057, .117, .104, .024])
    colors *= 1 - .75 * smooth(u, 8, 23)
    tint = colors[:, None] * [1.0, .48, .51]
    return rest, opened - rest, triangles, tint


def inner_lining(g, lips):
    # A separate primitive keeps the existing lip shader and UVs identical.
    # The inside borrows texture and rigid head weights from the inner lip.
    rest, motion, faces, tint = aperture()
    attrs = {'POSITION': accessor(g, rest / 1000),
             'NORMAL': accessor(g, np.tile([0., 0., 1.], (len(rest), 1))),
             'COLOR_0': accessor(g, tint)}
    for key in ('JOINTS_0', 'WEIGHTS_0', 'TEXCOORD_0'):
        sample = g.acc(lips['attributes'][key])[164]
        attrs[key] = accessor(g, np.tile(sample, (len(rest), 1)), 5121 if key == 'JOINTS_0' else 5126)
    return {'material': lips['material'], 'attributes': attrs,
            'indices': accessor(g, faces.reshape(-1, 1), 5123),
            'targets': [{'POSITION': accessor(g, motion / 1000)}]}


def accessor(g, values, component=5126):
    # photo_coach.py reads all accessors directly, including the morph target.
    a = np.ascontiguousarray(values, dtype={5126: '<f4', 5121: 'u1', 5123: '<u2'}[component])
    kind = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1]]
    g.j['bufferViews'].append({'buffer': 0, 'target': 34963 if kind == 'SCALAR' else 34962})
    g.views.append(a.tobytes())
    g.j['accessors'].append({'bufferView': len(g.views) - 1, 'componentType': component,
                             'count': len(a), 'type': kind, 'min': a.min(0).tolist(),
                             'max': a.max(0).tolist()})
    return len(g.j['accessors']) - 1


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != BASE:
        raise ValueError("Expected the original male coach GLB")
    g = Glb(source)
    mesh = g.j['meshes'][5]
    body, lips = mesh['primitives'][:2]

    def positions(prim):
        return g.acc(prim['attributes']['POSITION']).astype(float) * 1000

    p, q = positions(body), positions(lips)
    lower = lip_weights(q, g.acc(lips['indices']).reshape(-1, 3))
    weights = jaw_weights(p)
    # Carry the exact same displacement across the welded skin/lip boundary.
    seam = {tuple(v): w for v, w in zip(q, lower)}
    for i, v in enumerate(p):
        weights[i] = seam.get(tuple(v), weights[i])

    for prim in mesh['primitives']:
        if prim is body:
            motion = roll(p) * weights[:, None]
        elif prim is lips:
            motion = roll(q) * lower[:, None]
        else:
            motion = np.zeros_like(positions(prim))
        prim['targets'] = [{'POSITION': accessor(g, motion / 1000)}]
    mesh['primitives'].append(inner_lining(g, lips))
    mesh['weights'] = [0]
    mesh.setdefault('extras', {})['targetNames'] = ['mouthOpen']
    g.save(output)
    size = output.stat().st_size
    if size > 7_022_000:
        raise ValueError(f"Output too large for #2223: {size} bytes")
    print(output, size, sha256(output.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
