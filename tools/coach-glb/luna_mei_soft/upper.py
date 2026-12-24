"""Continuous depth field for the orbital rim, lids and cheek. Distances in mm."""
import numpy as np
from scipy.interpolate import CubicSpline

from weld_seam import read, write_dense


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Two cheek depth profiles at the inner and outer edge of the orbit.
# Clamp both ends to zero slope where the field meets the original face.
HEIGHTS = [1439, 1450, 1460, 1470, 1477, 1483, 1488, 1493, 1499, 1504, 1510, 1516, 1523, 1532, 1542]
OUTER = CubicSpline(HEIGHTS, [0, -.3, -1.3, -1.7, .15, 3.2, 5.65, 6.2, 5.02, 3.55,
                              3.1, 2.5, 1.55, .5, 0], bc_type='clamped')
INNER = CubicSpline(HEIGHTS, [0, -.1, -.95, -2.4, -2.25, -.55, 1.1, 1.3, .4, .2,
                              .3, .2, 0, 0, 0], bc_type='clamped')


def shift(xyz):
    x, y, z = xyz.T
    u = abs(x - 3.2)
    h = np.clip(y, HEIGHTS[0], HEIGHTS[-1])
    orbit = (smooth(4, 22, u) * smooth(55, 36, u)
             * smooth(1485, 1497, y) * smooth(1522, 1507, y))
    cheek = smooth(14, 40, u) * smooth(74, 57, u)
    r = smooth(37, 57, u)
    return (cheek * ((1 - r) * INNER(h) + r * OUTER(h)) - 3.6 * orbit) * smooth(29, 52, z)


def refine(g):
    parts = g.j['meshes'][0]['primitives']
    # The lids, brows, lashes, globes and corneas follow the same field.
    for i in (1, 2, 3, 11, 12, 13, 14):
        attrs = parts[i]['attributes']
        pos = read(g, attrs['POSITION']).copy()
        n = read(g, attrs['NORMAL']).copy()
        xyz = pos.astype(float) * 1000
        delta = shift(xyz)
        k = delta != 0
        xyz = xyz[k]
        pos[k, 2] += delta[k] * .001
        # Inverse transpose of (x, y, z + shift). Blend the skin correction
        # with Mei's authored soft normals to avoid creases in side lighting.
        grad = np.column_stack([(shift(xyz + d) - shift(xyz - d)) / .02
                                for d in np.eye(3) * .01])
        strength = .5 if i == 1 else 1
        updated = n[k] - strength * grad * (n[k, 2] / (1 + grad[:, 2]))[:, None]
        n[k] = updated / np.linalg.norm(updated, axis=1, keepdims=True).clip(min=1e-8)
        write_dense(g, attrs['POSITION'], pos)
        write_dense(g, attrs['NORMAL'], n)
