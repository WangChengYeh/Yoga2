"""Smooth Luna's closed-mouth silhouette beside the lips (#2371, #2567).

    git show 14753d15:public/models/luna-v2.glb > /tmp/luna-before.glb
    python3 tools/coach-glb/luna_contour_2371.py /tmp/luna-before.glb /tmp/luna.glb

Requires NumPy and SciPy. All sculpt coordinates and depths below are in mm.
"""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline

from luna_willow.compact import save_compact
from weld_seam import Glb, read, weld, write_dense, write_sparse

SOURCE = '639516ca843261445a63600d2d903a73c10fc5920e8a5293e231753df188273b'
MIDLINE = 2.9
DISTANCES = [24, 34, 43, 51, 58, 65]
HEIGHTS = np.arange(1406, 1451, 4)

# Z offsets sampled on the closed face, separately for x <= MIDLINE and x > MIDLINE.
# Rows go from chin to cheek, columns from the lip towards the ear. Fitted to
# smooth the projected edge over 40–52 degrees on both sides, including the
# transition below the corner when the jaw opens. Keep the fitted controls
# here so a rebuild needs neither reference renders nor an iterative solver.
DEPTH = np.array([
    [
        [ 0.7866, -0.3156, -0.1422,  0.1143,  0.1563,  0.1461],
        [-1.7022,  1.0073,  1.4808,  0.7104,  0.4796,  0.3343],
        [-3.4715, -1.0818,  0.9743,  0.8019,  0.7498,  0.6175],
        [-1.7481, -1.2918,  0.2936,  0.7376,  1.0755,  1.0631],
        [-0.0272, -0.1316,  0.2636,  2.6951,  2.1158,  1.7177],
        [ 2.1906,  1.1102,  1.3870,  2.8043,  1.5855,  3.0620],
        [ 5.3618,  5.2891,  5.2631,  5.5793,  6.6092,  5.0584],
        [ 6.5831,  6.0689,  4.9841,  5.6851,  6.3068,  6.1110],
        [ 5.1162,  4.7341,  4.3215,  4.2884,  4.8881,  5.3798],
        [ 3.1062,  2.9939,  2.9413,  3.0131,  3.4474,  4.1294],
        [ 1.4218,  1.4634,  1.5491,  1.7150,  1.9660,  2.0991],
        [ 0.0126,  0.0923,  0.1790,  0.2477,  0.0718, -0.5088],
    ],
    [
        [-0.0102, -2.7978, -2.2443, -1.3576, -0.8711, -0.5943],
        [-2.8303, -0.7820,  0.0486, -0.5059, -0.3977, -0.3297],
        [-4.2081, -2.0394, -0.8822, -0.2082, -0.0268,  0.0420],
        [-2.8020, -1.3962, -0.3190,  0.2531,  0.5033,  0.5777],
        [ 0.0521,  0.3543,  0.2345,  1.7343,  1.4556,  1.5003],
        [ 2.6835,  1.8805,  2.3685,  3.9471,  2.4144,  3.1750],
        [ 5.7869,  5.6077,  5.0820,  6.4839,  6.9899,  5.1903],
        [ 6.4107,  6.1592,  4.9842,  5.9957,  6.8475,  6.2716],
        [ 4.9561,  4.6746,  4.2837,  4.2956,  5.4193,  6.0579],
        [ 2.9985,  2.9209,  2.9344,  3.1341,  3.8768,  4.6741],
        [ 1.3339,  1.3582,  1.4276,  1.5575,  1.9461,  2.1936],
        [-0.0786, -0.0625, -0.0878, -0.2272, -0.6396, -1.2379],
    ],
])


def ramp(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def basis(knots, values):
    spline = CubicSpline(knots, np.eye(len(knots)), bc_type='natural')
    return spline(np.clip(values, knots[0], knots[-1]))


def displacement(closed):
    x, y, z = closed.T
    u = np.abs(x - MIDLINE)
    # Stay off the central lips and profile. The blend can reach closer
    # to the midline below the mouth, where the second bump was visible.
    chin = ramp(1425, 1414, y)
    weight = (ramp(23 - 9 * chin, 35 - 6 * chin, u) * ramp(66, 56, u)
              * ramp(43, 54, z) * ramp(1400, 1411, y) * ramp(1457, 1441, y))
    active = weight > 0
    rows = basis(HEIGHTS, y[active])
    columns = basis(DISTANCES, u[active])
    weights = (weight[active, None] * rows)[:, :, None] * columns[:, None, :]
    controls = DEPTH[(x[active] > MIDLINE).astype(int)]
    dz = np.zeros(len(x))
    dz[active] = (weights * controls).sum(axis=(1, 2))
    return dz


def build(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected the pre-#2567 Luna from #2522 (639516ca).')
    glb = Glb(src)
    mesh = glb.j['meshes'][0]
    closed = mesh['extras']['targetNames'].index('mouthClosed')
    # Body seam, head, lower face and lip cover share the same field.
    # Otherwise the edge of the lip cover can break through during speech.
    for index in (0, 1, 15, 20):
        part = mesh['primitives'][index]
        target = part['targets'][closed]['POSITION']
        delta = read(glb, target).copy()
        base = read(glb, part['attributes']['POSITION']).astype(float)
        dz = displacement(base * 1000 + delta.astype(float) * 1000)
        delta[:, 2] += dz / 1000
        write = write_sparse if 'sparse' in glb.j['accessors'][target] else write_dense
        write(glb, target, delta)
        print(f'Primitive {index}: {np.count_nonzero(dz)} vertices, {dz.min():.3f} to {dz.max():.3f} mm')
    if weld(glb) != (229, 0.0):
        raise ValueError('Unexpected jaw seam')
    save_compact(glb, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
