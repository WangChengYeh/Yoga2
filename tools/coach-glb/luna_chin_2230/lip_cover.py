"""Check the two lip-cover sheets against the underlying jaw on the frontal camera."""
from pathlib import Path
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, read


def projected_depth(points, triangles):
    """Closest triangle depth at 3 vertical and 1.5 horizontal samples per mm."""
    x, y, z = points.T
    # Pixel centres of render_views.mjs near-0. Restrict to the band below the mouth.
    p = np.column_stack(((3*x+189.5)/2, 5549.5-3*y-1296, z))
    tri = p[triangles]
    lo = np.maximum(np.ceil(tri[:, :, :2].min(1)).astype(int), 0)
    hi = np.minimum(np.floor(tri[:, :, :2].max(1)).astype(int), [190, 77])
    w, h = np.maximum(0, hi - lo + 1).T
    count = w*h
    t = np.repeat(np.arange(len(count)), count)
    n = np.arange(len(t)) - (count.cumsum()-count)[t]
    i, j = lo[t, 0] + n % w[t], lo[t, 1] + n // w[t]
    a, b, c = tri[t].transpose(1, 0, 2)
    u, v, s = (b-a).T
    l, m, r = (c-a).T
    det = u*m-v*l
    with np.errstate(divide='ignore', invalid='ignore'):
        q = ((i-a[:, 0])*m - (j-a[:, 1])*l)/det
        f = ((j-a[:, 1])*u - (i-a[:, 0])*v)/det
    inside = (q >= 0) & (f >= 0) & (q+f <= 1)
    result = np.full((78, 191), -100.)
    depth = a[inside, 2] + q[inside]*s[inside] + f[inside]*r[inside]
    np.maximum.at(result, (j[inside], i[inside]), depth)
    return result


def check_covers(g):
    """Return counts of exposed sheet samples at the two lower corners, by expression."""
    parts = g.j['meshes'][0]['primitives']
    layers = []
    for index, name in [(0, 'Body'), (1, 'Head'), (15, 'Head'), (20, 'LipPatch')]:
        p = parts[index]
        if g.j['materials'][p['material']]['name'] != name:
            raise ValueError(f'expected {name} in primitive {index}')
        pos = [read(g, desc['POSITION']).astype(float)*1000
               for desc in (p['attributes'], p['targets'][1])]
        layers.append((*pos, read(g, p['indices']).reshape(-1, 3)))
    mask = np.abs((2*np.arange(191)-189.5)/3 - 2.946) > 22
    counts = {}
    for closed in (0., .21, .5, .75, 1.):
        body, head, face, patch = (projected_depth(v+closed*c, tri) for v, c, tri in layers)
        gap = np.maximum(face, patch) - np.maximum(body, head)
        # A separate sheet ahead of the jaw at its lower edge can show as a step.
        counts[closed] = int((gap[:, mask] > 9).sum())
    return counts


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('Usage: python3 lip_cover.py model.glb [other.glb ...]')
    failed = False
    for file in sys.argv[1:]:
        counts = check_covers(Glb(file))
        print(file, counts)
        if any(counts.values()):
            failed = True
            print('Check the lower edge of the lip cover in the indicated expressions.')
    sys.exit(int(failed))
