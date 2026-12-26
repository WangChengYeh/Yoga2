"""Ease the outer jaw as the mouth opens, preserving the lip line."""
import numpy as np
from jaw_normals import ramp
from weld_seam import read, write_sparse


def flexed(rest, delta):
    # Work directly in the fully open pose. Ease out before the lip sheets,
    # leave the mouth centre, the throat, and every stationary point alone.
    x, y, z = (rest.astype(float) + delta).T * 1000
    u = abs(x - 2.946)
    lower = np.exp(-((u - 34.5)/7.6)**2 - ((y - 1400)/9.0)**2)
    lower *= ramp(21, 31, u) * ramp(1417, 1407, y) * ramp(35, 50, z) * ramp(73, 63, z)
    outer = np.exp(-((u - 46)/8)**2 - ((y - 1411)/10)**2) * ramp(32, 42, u) * ramp(25, 40, z)
    scale = ramp(.1, 1.9, -delta[:, 1]*1000)
    result = delta.copy()
    result[:, 0] -= np.sign(x - 2.946) * scale * (.85*lower + 1.30*outer) / 1000
    result[:, 1] *= 1 - .49*lower*scale
    return result


def jaw_open(g):
    for p in g.j['meshes'][0]['primitives'][:2]:
        rest = read(g, p['attributes']['POSITION'])
        key = p['targets'][0]['POSITION']
        old = read(g, key)
        new = flexed(rest, old)
        write_sparse(g, key, new)
