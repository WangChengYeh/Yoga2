"""Shape the visible mandibular curve in the closed-mouth pose (millimetres)."""
import numpy as np
from jaw_normals import ramp


def round_chin(points):
    x, y, z = points.T
    u = np.abs(x - 2.946)
    direction = np.sign(x - 2.946)
    # On each side lift and taper the flat corner, keeping the chin pad full.
    band = ramp(1374, 1394, y) * ramp(1441, 1405, y)
    turn = np.exp(-((u - 41) / 13.6)**2)
    depth = ramp(14, 44, z) * ramp(82, 62, z)
    dy = 3.65 * band * turn * depth
    dx = -direction * 2.35 * band * turn * depth
    pad = ramp(20, 34, u) * ramp(48, 39, u) * ramp(48, 63, z)
    dz = 2.10 * pad * band
    # Blend the ridge beneath the centre of the chin.
    edge = np.exp(-((y - 1389) / 12)**2 - ((z - 60) / 13)**2) * ramp(29, 4, u)
    dy += .35 * edge
    dz -= .35 * edge
    return np.column_stack([dx, dy, dz])


def lower_face(points):
    x, y, z = points.T
    u = abs(x - 2.946)
    side = np.sign(x - 2.946)
    # Narrow the sides of the jaw and soften the transition into the temples.
    band = ramp(1384, 1421, y) * ramp(1528, 1503, y)
    inset = ((3.75 - .50 * ramp(1420, 1462, y)) * band
             * ramp(40, 63, u) * ramp(-80, -43, z) * ramp(66, 32, z))
    change = round_chin(points)
    change[:, 0] -= side * inset
    change[:, 2] += .25 * inset * ramp(3, 40, z)
    return change
