"""#2232. Reshape exposed legs in the #2230 GLB without reserializing the model."""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from scipy.interpolate import CubicSpline

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb, prim

BASE = '8234ed3944c0f9641866102291e7e46d8c98d46216ac11d9e51857df62d3b2b4'
LOW, HIGH = 147., 650.


def ease(a, b, value):
    t = np.clip((value-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


# X and Z centres of horizontal sections in the original mesh (mm).
# Use the same field on both sides and retain the original small differences.
centre = CubicSpline(
    [147, 207, 265, 325, 370, 410, 450, 500, 555, 600, 650],
    [[106, -44], [107, -51], [106, -57], [104, -58], [102, -55],
     [98, -47], [92, -37], [86, -28], [88, -27], [91, -27], [94, -22]],
)

# Horizontal expansion on each side; posterior and anterior relief. Preserve
# the Achilles transition and the triangles crossing either shorts hem.
profile = CubicSpline(
    [LOW, 180, 225, 275, 315, 344, 380, 414, 451, 488, 520, 565, 596, HIGH],
    [[0, 0, 0], [-.85, .5, .35], [.18, 2.25, .92], [.37, 5.65, 1.58],
     [.93, 7.62, 2.75], [1.21, 6.75, 2.9], [-.79, 5.27, 2.8],
     [-4.15, 1.05, 2.18], [-1.65, .20, 1.92], [-1.85, .84, 3.4],
     [-1.2, 2.2, 5.55], [.83, 3.15, 6.6], [1.75, 2.88, 4.37], [0, 0, 0]],
    bc_type='clamped',
)


def sculpt(points):
    """Bilateral displacement in mm. Keep each vertex at its original height."""
    x, y, z = points.T
    outward = np.sign(x - .85)
    cx, cz = centre(y).T
    u, v = abs(x-.85) - cx, z - cz
    transverse, posterior, anterior = profile(y).T
    upper = ease(475, 650, y)
    lateral = u/(54 + 17*upper)
    dx = transverse*lateral
    dz = (anterior + (posterior-anterior)*ease(12, -28, v))*v/(57 + 21*upper)

    # Allow the inner and outer heads of the calf to peak at slightly
    # different heights. At the popliteal crease the back stays nearly fixed.
    calf = np.exp(-((y-336)/57)**2)
    dx += .39*calf*lateral**2
    dz -= 1.1*calf*ease(-15, -53, v)*np.sin(-u*.077)

    # The low arm rests against the inside of the calf in triangle pose.
    # Keep the medial head close to its original depth while retaining
    # the visible fullness of the outside head and the shin.
    contact = ease(245, 320, y) * ease(410, 366, y)
    contact *= ease(-7, -42, v) * ease(27, -12, u)
    dz *= 1 - .91*contact

    # A rounded patella over the femoral condyles and a low tendon towards
    # the shin. Its axis follows the original anterior ridge, not the bone.
    s = u - 4.75
    t = y - 454 - .09*s
    front = ease(13, 37, v)
    cap = np.exp(-((s/23)**2 + (t/25)**2)**1.38)
    tendon = np.exp(-((s-1)/15)**2 - ((t+31)/27)**2)
    valleys = np.exp(-((abs(s)-26)/10)**2 - ((t+5)/23)**2)
    dz += front*(7.18*cap + 2.7*tendon - 1.75*valleys)
    # Subtle teardrop of vastus medialis above the inside of each knee.
    quad = np.exp(-((s+29)/20)**2 - ((t-52)/39)**2)
    dz += front*2.55*quad
    dx -= front*1.28*quad
    mask = ease(LOW, 177, y) * ease(HIGH, 617, y)
    # Retain the skin inside the knee, where the calf meets the thigh
    # in deep flexion. Blend out before reaching the visible patella.
    inner = ease(-12, -48, u) * ease(-28, -53, z)
    mask *= 1 - .65*inner * ease(370, 418, y) * ease(490, 448, y)
    return np.column_stack((outward*dx, np.zeros_like(y), dz))*mask[:, None]


def build(source, output, source_digest=BASE):
    payload = bytearray(source.read_bytes())
    if sha256(payload).hexdigest() != source_digest.lower():
        raise ValueError('Expected the specified #2230 model digest')
    g = Glb(source)
    body = prim(g, 'Body')
    attrs = body['attributes']
    pos = g.acc(attrs['POSITION'])
    norm = g.acc(attrs['NORMAL'])
    p = pos.astype(float)*1000
    active = (p[:, 1] > LOW) & (p[:, 1] < HIGH)
    pts = p[active]
    move = sculpt(pts)
    pos[active] = (pts+move)*.001
    # Transform the original smooth normals by the inverse transpose of
    # the deformation gradient. Identical seam vertices get identical deltas.
    jac_t = np.eye(3) + np.stack([
        (sculpt(pts+e*.01)-sculpt(pts-e*.01))/.02 for e in np.eye(3)
    ], axis=1)
    n = np.linalg.solve(jac_t, norm[active, :, None].astype(float))[:, :, 0]
    norm[active] = n/np.linalg.norm(n, axis=1, keepdims=True)

    faces = g.acc(body['indices']).reshape(-1, 3)
    touched = faces[active[faces].any(1)]
    assert p[touched, 1].min() > 122 and p[touched, 1].max() < 685
    assert np.all(np.linalg.det(jac_t) > 0)
    def areas(vertices):
        a, b, c = vertices[touched].transpose(1, 0, 2)
        return np.cross(b-a, c-a)
    old, new = areas(p), areas(pos.astype(float)*1000)
    lengths = np.linalg.norm([old, new], axis=2)
    cos = (old*new).sum(1)/lengths.prod(0)
    assert np.all(cos > 0) and np.all(lengths > 0)
    print('vertices', len(pts), 'max movement mm', round(np.linalg.norm(move, axis=1).max(), 4))
    print('triangles', len(touched), 'minimum normal dot', round(cos.min(), 5),
          'minimum area ratio', round((lengths[1]/lengths[0]).min(), 5))

    # In the pinned source both accessors occupy distinct dense float views.
    # Preserve all other bytes including the original JSON and the textures.
    for name, arr in [('POSITION', pos), ('NORMAL', norm)]:
        a = g.j['accessors'][attrs[name]]
        view = g.j['bufferViews'][a['bufferView']]
        assert view['byteLength'] == arr.nbytes and not view.get('byteStride')
        if 'min' in a:
            assert a['min'] == arr.min(0).tolist() and a['max'] == arr.max(0).tolist()
        start = len(payload)-len(g.bin)+view['byteOffset']
        assert payload[start:start+arr.nbytes] == g.acc(attrs[name]).tobytes()
        payload[start:start+arr.nbytes] = arr.tobytes()
    output.write_bytes(payload)
    print(sha256(payload).hexdigest(), len(payload))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--source-digest', default=BASE, help='SHA-256 for the exact #2230 source')
    opts = parser.parse_args()
    build(opts.source, opts.output, opts.source_digest)
