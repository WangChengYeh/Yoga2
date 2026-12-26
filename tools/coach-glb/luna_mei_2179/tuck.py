"""Keep the two hidden sides of the tongue root inside the turning neck (#2179)."""
import numpy as np

from weld_seam import read, write_dense


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tuck(g):
    """Inset only the outer root. Keep the visible tongue and speech deltas."""
    part = g.j['meshes'][0]['primitives'][9]
    if g.j['materials'][part['material']]['name'] != 'Tongue':
        raise ValueError('Expected the Mei tongue')
    key = part['attributes']['POSITION']
    position = read(g, key).copy()
    x, y, z = position.astype(float).T * 1000
    # The tongue follows the head while the skin blends head and neck motion.
    # The spots under the jaw and behind the ear are separate intersections.
    jaw = ramp(14, 1, z) * ramp(-16, -8, z) * ramp(1418, 1406, y)
    neck = ramp(-32, -58, z) * ramp(1380, 1395, y) * ramp(16, 28, abs(x - 2.4))
    mid = x - 2.4
    pull = 5.6 * jaw * ramp(19, 30, abs(mid)) + 3.2 * neck
    position[:, 0] -= np.sign(mid) * pull / 1000
    position[:, 2] += 3.2 * neck / 1000
    write_dense(g, key, position)
