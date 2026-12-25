"""Soften the mandibular angle as seen from the adjacent cheek."""
import numpy as np
from jaw_normals import ramp


def angle(points):
    x, y, z = points.T
    u = abs(x - 2.946)
    jaw = (ramp(14, 41, u) * ramp(1372, 1399, y) * ramp(1464, 1422, y)
           * ramp(-25, 6, z) * ramp(63, 19, z))
    peak = np.exp(-((y - 1412) / 21)**2 - ((z - 19) / 25)**2)
    side = np.sign(x - 2.946)
    lift = jaw * (5.3 + 2.6 * peak)
    fill = np.exp(-((z - 41) / 16)**2 - ((y - 1411) / 19)**2)
    fill *= ramp(8, 32, u) * ramp(64, 49, z)
    inset = jaw * (1.7 + 1.7 * peak) - 3.15 * fill
    # Ease the turn on the far side from the cheek to the chin pad.
    curve = np.exp(-((u - 29.) / 10)**2 - ((y - 1397) / 13)**2) * ramp(49, 64, z)
    inset += .88 * curve
    lift += .32 * curve
    pad = np.exp(-((u - 18) / 8)**2 - ((y - 1398) / 8)**2) * ramp(56, 69, z)
    hollow = ramp(23, 8, u) * ramp(64, 76, z) * np.exp(-((y - 1411) / 4.8)**2)
    depth = -.5 * jaw + .70 * pad - .41 * hollow
    # Round the shallow dimple lateral to the smile. Taper this field to
    # zero at the lip corners so both expression sheets follow the cheek.
    cheek = ramp(20, 34, u) * ramp(52, 37, u) * ramp(39, 57, z)
    depth += 2.25 * cheek * np.exp(-((y - 1432) / 10.5)**2)
    # Taper the back of the jaw into the throat behind the chin.
    throat = ramp(1365, 1395, y) * ramp(1445, 1404, y) * ramp(-67, -26, z) * ramp(24, 2, z)
    inset += 2.55 * ramp(17, 41, u) * throat
    return np.column_stack([-side * inset, lift - 1.25 * fill, depth])


def fillet(points):
    # In the smile this ridge lies at (-46, 1418, 49). Evaluate the field in
    # closed-mouth coordinates like the other jaw corrections. The images show
    # only this side has the extra turn; leave the opposite cheek unchanged.
    x, y, z = points.T
    weight = np.exp(-((x + 46) / 8)**2 - ((y - 1423) / 8)**2 - ((z - 55) / 13)**2)
    weight *= ramp(-33, -42, x) * ramp(66, 56, z) * ramp(33, 47, z) * ramp(1446, 1432, y)
    return .82 * weight[:, None] * np.array([.8, .6, 0.])


def taper(points):
    """Ease the lower cheek into the neck without touching the collar."""
    x, y, z = points.T
    side = np.sign(x - 2.946)
    u = abs(x - 2.946)
    # Both cheeks rotate down and out with mouthOpen. The right cheek
    # protrudes farther. Feather the inset across both layers of the smile.
    strength = ramp(1388, 1409, y) * ramp(1447, 1420, y)
    jaw = np.where(side > 0, 2.4, 1.68) * ramp(15, 40, u)
    jaw *= ramp(80, 66, z) * ramp(19, 40, z) * strength
    back = ramp(1365, 1408, y) * ramp(1472, 1410, y) * ramp(15, -12, z)
    neck = back * ramp(28, 47, u) * ramp(-89, -53, z) * (1.8 - .4 * side)
    return np.column_stack((-side * (jaw + neck), .04 * jaw, .12 * jaw))
