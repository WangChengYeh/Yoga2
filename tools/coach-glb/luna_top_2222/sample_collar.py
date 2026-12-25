"""Raw sRGB samples on the skin inside the collar, for check-collar.mjs."""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb
from neckline import _pixels, _distance


def sample(path):
    g = Glb(path)
    data = _pixels(g)
    col, row = data[:, :2].astype(int).T
    x, y, z = data[:, 2:].T
    front = (abs(x - 2) < 83) & (y > 1260) & (y < 1350) & (z > -31) & (z < 66)
    dist = _distance(x[front], y[front], z[front])
    inside = (dist < -1.5) & (dist > -25)
    pixels = np.unique(np.ravel_multi_index((row[front][inside], col[front][inside]), (3960, 3960)))
    return np.asarray(g.image(0)).reshape(-1, 3)[pixels]


if __name__ == '__main__':
    sys.stdout.buffer.write(sample(sys.argv[1]).tobytes())
