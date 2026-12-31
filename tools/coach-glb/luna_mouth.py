"""Luna in bind space with the two mouth morphs used by src/coach/watch/mouth.js."""
import numpy as np
from weld_seam import read

# (mouthOpen, mouthClosed). During a syllable closure = .80 - .20 * open / .8; at a comma she is as in IDLE.
IDLE = (0., 1.)
STATES = (IDLE, (0., .8), (.2, .75), (.4, .7), (.6, .65), (.8, .6))


BASE = ['mouthOpen', 'mouthClosed']
SINGING = ['viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile', 'mouthNarrow']
# Both rigs put mouthOpen and mouthClosed first. Reject unknown or reordered channels.
MOUTH_LAYOUTS = (BASE, BASE + SINGING)


def parts(g):
    mesh = g.j['meshes'][0]
    if mesh.get('extras', {}).get('targetNames') not in MOUTH_LAYOUTS:
        raise ValueError('expected mouthOpen and mouthClosed')
    for part in mesh['primitives']:
        yield g.j['materials'][part['material']]['name'], part


def points(g, part, state=IDLE):
    """Positions in metres. The main Head has sparse deltas, the lip surface dense ones."""
    pos = read(g, part['attributes']['POSITION']).astype(float)
    if len(part.get('targets', [])) != len(g.j['meshes'][0]['extras']['targetNames']):
        raise ValueError('missing mouth targets')
    for weight, target in zip(state, part['targets']):
        if weight:
            pos += weight * read(g, target['POSITION'])
    if not len(pos) or not np.isfinite(pos).all():
        raise ValueError('empty or non-finite mouth geometry')
    return pos


def hits(tri, width, height):
    """Parallel rays at integer (x,y) in projected triangles. Return pixel, triangle, depth and barycentric weights."""
    lo = np.maximum(np.ceil(tri[:, :, :2].min(1)).astype(int), 0)
    hi = np.minimum(np.floor(tri[:, :, :2].max(1)).astype(int), [width-1, height-1])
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
    inside = (det != 0) & (q >= 0) & (f >= 0) & (q+f <= 1)
    depth = a[inside, 2] + q[inside]*s[inside] + f[inside]*r[inside]
    return (j*width+i)[inside], t[inside], depth, q[inside], f[inside]
