"""Smooth the lower cheek to chin transition in the Mei mesh."""
import numpy as np

from weld_seam import read, write_dense


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bell(t):
    return np.exp(-t * t)


def refine_lower(g, patch):
    """Move corresponding vertices together through the entire speech envelope."""
    parts = g.j['meshes'][0]['primitives']
    for part in [parts[i] for i in (0, 1, 15, 16)] + [patch]:
        key = part['attributes']['POSITION']
        rest = read(g, key).copy()
        closed = rest.astype(float) + read(g, part['targets'][1]['POSITION'])
        x, y, z = closed.T * 1000
        u = np.abs(x - 2.946)

        # The full height change is an exact number of float32 steps for the
        # crowns and the contacting lip rows. The corners rise less than the centre.
        face = smooth(1348, 1380, y) * smooth(1458, 1439, y) * smooth(17, 55, z)
        mouth = smooth(1412, 1424, y)
        lift = 1.953125 * smooth(46, 22, u)
        chin = 1.83 * smooth(49, 13, u)
        dy = (lift * mouth + chin * (1 - mouth)) * face
        # The two sheets of the cheek and chin trade silhouette at an abrupt
        # angle near the jaw. Add volume between them and taper the chin corners.
        zone = face * smooth(1425, 1415, y) * smooth(1387, 1399, y) * smooth(51, 43, u)
        bridge = 3.63 * bell((u - 33.8) / 6.47) * bell((y - 1407) / 7.2)
        taper = 2.97 * bell((u - 25.5) / 8.8) * bell((y - 1402.75) / 7.0)
        radial = (bridge - taper) * zone
        dx = np.sign(x - 2.946) * 0.55 * smooth(0, 15, u) * radial
        dz = 0.84 * radial + 0.53 * bell(u / 14) * bell((y - 1413) / 5) * zone
        shift = np.column_stack((dx, dy, dz)) * 0.001
        if part is patch:
            key = part['targets'][1]['POSITION']
            rest = read(g, key).copy()
        rest += shift
        write_dense(g, key, rest)
