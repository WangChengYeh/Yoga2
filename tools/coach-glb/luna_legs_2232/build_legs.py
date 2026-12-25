"""Sculpt the exposed legs and shade the patellae of the #2230 GLB."""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from scipy.interpolate import CubicSpline

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb, prim
from leg_atlas import paint_knees
from luna_willow.compact import save_compact

BASE = '6bc962033849de668844cd07dc61ad27ad1d35bccdbc02c772fc736db6886958'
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

# Medial and lateral edge shifts, anterior and posterior depth, in mm.
# Positive medial values fill the inner thigh. Negative lateral values
# narrow the outer edge just below the patella. Ease to zero on the last
# exposed ring before the first triangles adjacent to the shorts.
profile = CubicSpline(
    [LOW, 192, 236, 280, 313, 339, 367, 393, 417, 438, 461, 493, 530, 566, 590, 608, HIGH],
    [[0, 0, 0, 0], [.6, -3.6, 4.3, .8], [2.9, -3.4, 6.4, .7],
     [4.0, -1.7, 8.7, 4.0], [4.35, -.05, 10.9, 7.9], [4.3, .95, 11.3, 8.2],
     [2.8, -1.95, 10.9, 6.5], [1.1, -5.9, 9.4, 3.05],
     [1.85, -9.05, 8.25, .7], [3.9, -8.3, 8.2, .2], [5.55, -6.1, 8.2, .5],
     [5.65, -4.15, 9.15, 1.0], [5.8, -3.1, 10.0, 1.05],
     [7.9, -1.75, 10.7, 2.2], [9.15, .15, 10.2, 2.75],
     [9.35, .6, 9.25, 2.5], [0, 0, 0, 0]],
    bc_type='clamped',
)


def sculpt(points):
    """Bilateral displacement in mm. Keep each vertex at its original height."""
    x, y, z = points.T
    outward = np.sign(x - .85)
    cx, cz = centre(y).T
    u, v = abs(x-.85) - cx, z - cz
    medial, lateral, anterior, posterior = profile(y).T
    upper = ease(475, 650, y)
    reach = u/(54 + 17*upper)
    dx = reach*(medial + (lateral-medial)*ease(-34, 34, u))
    dz = (anterior + (posterior-anterior)*ease(12, -28, v))*v/(57 + 21*upper)

    calf = np.exp(-((y-336)/57)**2)
    dz -= 1.1*calf*ease(-15, -53, v)*np.sin(-u*.077)

    # Avoid pushing the rear inner calf through the hand in triangle
    # pose. Keep the front and outer gastrocnemius rounded.
    contact = ease(228, 285, y)*ease(421, 370, y)
    contact *= ease(-2, -26, v)*ease(27, -12, u)
    dz *= 1 - .91*contact
    dx *= 1 - .93*contact

    # Soft patella projecting between the condyles and a narrower tendon.
    s = u - 4.75
    t = y - 454 - .09*s
    front = ease(13, 37, v)
    cap = np.exp(-((s/23)**2 + (t/25)**2)**1.38)
    tendon = np.exp(-((s-1)/15)**2 - ((t+31)/27)**2)
    valleys = np.exp(-((abs(s)-26)/11)**2 - ((t+5)/23)**2)
    dz += front*(8.4*cap + 2.5*tendon - 1.85*valleys)
    quad = np.exp(-((s+29)/20)**2 - ((t-52)/39)**2)
    dz += front*3.1*quad
    dx -= front*1.45*quad

    # Ease the medial support surface to let the raised toes lie along
    # the thigh without translating the stance in tree pose.
    support = ease(-19, -54, u)*ease(444, 519, y)*ease(652, 608, y)
    support *= ease(65, 26, abs(z + 33))
    support *= 1 - 0.4*ease(550, 610, y)
    dx *= 1 - 0.65*support

    # Allow the moving sole to slide along the inner quadriceps as the
    # foot rises into tree pose. Taper to zero before the shin and hem.
    glide = ease(-24, -52, u)*ease(18, 41, v)
    glide *= ease(494, 544, y)*ease(608, 558, y)
    dz *= 1 - .45*glide

    # Deep flexion compresses the back of the knee. Keep the inner crease
    # near its original shape without flattening the shin or the kneecap.
    inner = ease(-12, -48, u)*ease(-20, -50, z)
    mask = 1 - .84*inner*ease(370, 418, y)*ease(512, 448, y)
    return np.column_stack((outward*dx, np.zeros_like(y), dz))*mask[:, None]


def build(source, output, blocks):
    payload = bytearray(source.read_bytes())
    if sha256(payload).hexdigest() != BASE:
        raise ValueError('Expected the specified #2230 model digest')
    g = Glb(source)
    paint_knees(g, blocks.resolve())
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

    for name, arr in [('POSITION', pos), ('NORMAL', norm)]:
        g.set_acc(attrs[name], arr)
    save_compact(g, output)
    print(sha256(output.read_bytes()).hexdigest(), output.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('blocks', type=Path, help='compiled luna_mei_2179/blocks.cpp')
    opts = parser.parse_args()
    build(opts.source, opts.output, opts.blocks)
