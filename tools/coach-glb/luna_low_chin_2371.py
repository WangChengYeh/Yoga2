"""Blend the two corners of Luna's chin as seen from below (#2371).

    git show bb7e91ce:public/models/luna-v2.glb > /tmp/luna-0.20.89.glb
    python3 tools/coach-glb/luna_low_chin_2371.py /tmp/luna-0.20.89.glb /tmp/luna.glb

NumPy and SciPy. Measurements and control displacements are in millimetres.
"""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline

from luna_willow.compact import save_compact
from weld_seam import Glb, read, weld, write_sparse

SOURCE = '5b4f7b09ba1b0b246d87514ba76563ac07320029aa63a42c8329827759e817ec'
ALONG = np.arange(1, 31, 3.5)
DEPTH = np.arange(-28, 0, 4.5)

# Two sculpt grids, for the far jaw in low.mjs left and right respectively.
# Rows follow the jaw, columns run through the fold from back to front.
# Each triple is a displacement in model XYZ, fitted to round the transition
# between cheek and chin at multiple elevations and speech weights, while
# keeping the level silhouettes in place. No runtime camera dependency.
OFFSETS = np.array([
    [
        [
            [-0.4603, -0.0413, -0.1851], [-0.0988, -0.4720, -0.2344], [-0.2804, -0.1265,  0.2394],
            [-0.0791, -0.0242,  0.0292], [ 0.0893,  0.0560, -0.1618],
            [ 0.0524,  0.0214, -0.1030], [ 0.0301, -0.0007, -0.0619],
        ],
        [
            [-0.4875,  1.1633, -0.3346], [ 0.0764,  0.0127,  0.0633], [-0.1312,  0.0242, -0.1039],
            [-0.0308,  0.0329,  0.0257], [-0.0137, -0.0085, -0.0859],
            [ 0.0093, -0.0215, -0.0531], [ 0.0205, -0.0071, -0.0585],
        ],
        [
            [-0.1989,  0.1673, -1.5313], [-0.3003,  0.2607, -0.5286], [-0.1733,  0.0911, -0.1307],
            [-0.0946, -0.0895, -0.1502], [-0.0276,  0.0677,  0.0111],
            [ 0.0094, -0.0484, -0.0648], [ 0.0358,  0.0114, -0.0774],
        ],
        [
            [ 0.0504, -0.0556, -0.2411], [-0.0634, -0.0012, -1.3204], [-0.1703, -0.0997, -0.3688],
            [-0.2793, -0.0333, -0.2455], [-0.0502, -0.0110, -0.0837],
            [-0.0018,  0.0104,  0.0037], [-0.0065, -0.0136, -0.0174],
        ],
        [
            [-0.0999, -0.1729, -0.3772], [-0.1001,  0.1569,  0.1857], [-0.5739, -0.0578,  0.8332],
            [-0.8856, -0.6353, -0.1601], [-0.1577, -0.1514,  0.0815],
            [-0.0529, -0.2411, -0.0164], [ 0.0646,  0.0002,  0.0428],
        ],
        [
            [ 0.0908,  0.0101, -0.1415], [-0.0383,  0.0235,  0.2232], [-0.4353,  0.4256,  1.6098],
            [-1.1221, -0.6059,  1.3014], [-1.0452, -1.4181,  0.4676],
            [-0.4830, -0.8771,  0.3295], [ 0.0200, -0.1089, -0.0496],
        ],
        [
            [-0.2660, -0.1967, -0.0609], [-0.0116, -0.0256,  0.0801], [ 0.0154,  0.0044,  0.3760],
            [-0.1078,  0.0116,  1.2396], [-0.4789, -0.7723,  1.7806],
            [-0.2147, -1.2343,  0.2966], [ 0.1568, -0.5662, -0.0870],
        ],
        [
            [-0.1369, -0.0955, -0.0156], [ 0.0479,  0.0307,  0.0206], [ 0.0380, -0.0398,  0.2011],
            [ 0.1135, -0.0877,  0.3466], [-0.1618,  0.0252,  0.5760],
            [ 0.0588, -1.0819,  0.1984], [-0.3728, -1.4956,  0.0357],
        ],
        [
            [-0.0713, -0.0463,  0.0160], [-0.0409, -0.0297, -0.0061], [ 0.1457,  0.1440, -0.0670],
            [ 0.0255, -0.0035, -0.1108], [ 0.0629, -0.0674, -0.0140],
            [ 0.0859, -0.3302,  0.1196], [-0.3452, -1.1638,  0.1708],
        ],
    ],
    [
        [
            [-0.2145,  0.0338,  0.2604], [ 0.4086, -0.7936, -0.4625], [ 0.5284, -0.6733, -0.2745],
            [ 0.1497, -0.5204, -0.5004], [ 0.0460, -0.2231, -0.2850],
            [ 0.0105, -0.1154, -0.1947], [-0.0059, -0.0422, -0.1062],
        ],
        [
            [ 0.1456,  0.6127, -0.1546], [ 0.0144,  0.0984,  0.0227], [-0.1624, -0.0640,  0.0939],
            [-0.0360,  0.1838,  0.1034], [ 0.1319, -0.1686, -0.1648],
            [ 0.0293, -0.1836, -0.2182], [-0.0269,  0.0157, -0.0820],
        ],
        [
            [ 0.1359,  0.1655, -0.4968], [ 0.4312,  0.0494, -0.6331], [ 0.4476,  0.0249, -0.5483],
            [ 0.0491, -0.6140, -0.2968], [-0.0348,  0.1128,  0.0638],
            [-0.0006, -0.0214, -0.0920], [-0.0803,  0.1348, -0.0445],
        ],
        [
            [-0.0143,  0.0666,  0.6466], [ 0.0726, -0.0659, -1.7504], [ 0.2083,  0.0600, -1.2959],
            [ 0.3176, -0.3869, -0.4589], [ 0.0579, -0.0694, -0.0878],
            [-0.0014, -0.0454, -0.0114], [-0.0399,  0.0784,  0.0291],
        ],
        [
            [-0.0371, -0.0234,  0.1330], [ 0.3925,  0.2869, -0.0690], [ 0.4812,  0.1584,  0.0365],
            [ 0.9391, -0.8092, -0.5370], [ 0.1273, -0.2091,  0.0036],
            [ 0.0954, -0.0817, -0.0155], [ 0.0008, -0.0000, -0.0003],
        ],
        [
            [ 0.4377, -0.0625,  0.0447], [ 0.2966,  0.2839,  0.0294], [ 0.0971, -0.0493,  1.2569],
            [-0.1366, -2.1373,  1.2321], [ 1.4941, -1.2454,  0.8653],
            [ 0.4695, -0.5853,  0.5367], [-0.1029, -0.0538,  0.1138],
        ],
        [
            [ 0.5558, -0.1364, -0.0201], [ 0.2346,  0.0761,  0.1805], [-0.1707, -0.1119,  0.3661],
            [-0.6443, -1.1609,  1.3645], [ 0.3176, -2.2894,  2.1054],
            [ 0.3024, -0.9407,  1.2035], [-0.0793, -0.3483,  0.5477],
        ],
        [
            [ 0.3319, -0.0454, -0.0166], [ 0.0646,  0.1175,  0.0032], [ 0.0258,  0.0141,  0.0021],
            [ 0.0583,  0.1028,  0.3024], [-0.0581, -0.3312,  1.0638],
            [ 0.0629, -1.1044,  1.7567], [ 0.2105, -0.6253,  1.1431],
        ],
        [
            [ 0.2426, -0.0683, -0.0337], [ 0.2667, -0.2235, -0.0943], [-0.2357,  0.0169, -0.1703],
            [-0.2118, -0.3297, -0.0199], [-0.1528, -0.0901,  0.5039],
            [-0.1041, -0.2794,  1.3036], [ 0.2724, -0.5459,  1.4325],
        ],
    ],
])


def fade(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def basis(knots, value):
    spline = CubicSpline(knots, np.eye(len(knots)), bc_type='natural')
    return spline(np.clip(value, knots[0], knots[-1]))


def jaw_frame(points):
    """Follow the far contour diagonally, with either side mirrored to the left."""
    # The low.mjs target is 340 mm above the camera and 750 mm away horizontally.
    local = points - [3, 1460, 65]
    local[:, 0] = -np.abs(local[:, 0])
    pitch = np.arctan2(340, 750)
    yaw = np.deg2rad(40)
    c, s = np.cos(yaw), np.sin(yaw)
    up, forward = np.sin(pitch), np.cos(pitch)
    right = np.array([c, 0, -s])
    down = np.array([-up * s, -forward, -up * c])
    depth = np.array([forward * s, -up, forward * c])
    # Rotate the sampling axes 45 degrees so the grid stays well-conditioned
    # even where the jaw turns from nearly vertical to nearly horizontal.
    across, along, distance = (local @ np.column_stack((
        (right - down) / np.sqrt(2), (right + down) / np.sqrt(2), depth
    ))).T
    radius = np.hypot(750, 340)
    return across * radius / (radius - distance), along * radius / (radius - distance), distance


def sculpt(points):
    x, y, z = points.T
    u, v, d = jaw_frame(points)
    # Taper at both ends of the fold and through its depth. Stay clear of
    # the central chin, the upper cheek and the back of the neck.
    weight = (fade(-49, -54.5, u) * fade(-4, 5, v) * fade(34, 26, v)
              * fade(-34, -23, d) * fade(4, -5, d) * fade(24, 35, np.abs(x - 3))
              * fade(34, 47, z) * fade(1436, 1428, y))
    active = (weight > 0) & (y > 1393)
    rows = weight[active, None] * basis(ALONG, v[active])
    cols = basis(DEPTH, d[active])
    weights = rows[:, :, None] * cols[:, None, :]
    grids = OFFSETS[(x[active] > 3).astype(int)]
    change = np.zeros_like(points)
    change[active] = np.einsum('ijk,ijkl->il', weights, grids)
    return change


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected the v0.20.89 Luna (5b4f7b09).')
    glb = Glb(source)
    mesh = glb.j['meshes'][0]
    closed = mesh['extras']['targetNames'].index('mouthClosed')
    # The fold crosses the welded Body/Head ring. Leave the separate mouth
    # surface, lip cover, mouthOpen and all rest positions as authored.
    for part in mesh['primitives'][:2]:
        target = part['targets'][closed]['POSITION']
        original = read(glb, target)
        delta = original.copy()
        base = read(glb, part['attributes']['POSITION']).astype(float)
        change = sculpt(base * 1000 + delta.astype(float) * 1000)
        delta += change / 1000
        write_sparse(glb, target, delta)
        shift = np.linalg.norm(delta - original, axis=1) * 1000
        print(f'{np.count_nonzero(shift)} vertices, peak {shift.max():.3f} mm')
    if weld(glb) != (229, 0.0):
        raise ValueError('Unexpected jaw seam')
    save_compact(glb, output)
    print(sha256(output.read_bytes()).hexdigest(), output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
