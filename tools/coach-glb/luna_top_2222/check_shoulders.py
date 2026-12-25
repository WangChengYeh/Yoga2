"""Measure the two painted edges on the resting body, independently of the spline."""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb


def measure(file):
    raw = subprocess.check_output(['node', str(Path(__file__).with_name('back-uv.mjs')), file])
    samples = np.frombuffer(raw, np.float32, offset=3960**2).reshape(-1, 4)
    pixels, x, y, z = samples.T
    r, _, b = np.asarray(Glb(file).image(0)).reshape(-1, 3)[pixels.astype(int)].astype(float).T
    # Find cloth samples touching skin using the original lavender / skin contrast.
    cloth = b - r > -8
    width = abs(x - 1.1)
    along = y - 1300 + .79 * np.maximum(z + 92, 0)
    rear = ((along >= -33) & (along <= 60) & (width > 55) & (width < 126)
            & (z < -10) & (y > 1210))
    skin = cKDTree(samples[rear & ~cloth, 1:])
    ids = np.flatnonzero(rear & cloth)
    edge = ids[skin.query(samples[ids, 1:])[0] < .85]
    sides = []
    for sign in (-1, 1):
        half = edge[x[edge] * sign > 0]
        row = []
        for station in range(-24, 53, 4):
            band = half[abs(along[half] - station) < 2]
            if not len(band):
                raise ValueError(f'No edge at {station} on side {sign}')
            row.append(np.median(width[band]))
        sides.append(row)
    gap = abs(np.subtract(*sides))
    bend = abs(np.diff(sides, n=2, axis=1)).max()
    print(file, 'left/right mean, max, maximum second difference (mm)', gap.mean(), gap.max(), bend)
    return gap.mean(), gap.max(), bend


if __name__ == '__main__':
    before, after = (measure(f) for f in sys.argv[1:])
    if not all(b < a for a, b in zip(before, after)):
        raise ValueError('Expected more symmetric and smoother shoulders than #2218')
