"""Front silhouette at rest. Report the sharpest change in direction
between adjacent 5 mm high sections immediately below the mouth corners."""
from pathlib import Path
import sys

import numpy as np

from curve import Glb, read


def profile(path):
    model = Glb(path)
    skin = []
    for i in (0, 1, 15):
        p = model.j['meshes'][0]['primitives'][i]
        a = read(model, p['attributes']['POSITION']).astype(float)
        a += read(model, p['targets'][1]['POSITION'])
        skin.append((a * 1000 - [2.9, 0, 0])[read(model, p['indices']).reshape(-1, 3)])
    a = np.concatenate(skin)
    a = a[(a[:, :, 1].max(1) > 1400) & (a[:, :, 1].min(1) <= 1445)]
    widths = []
    heights = np.arange(1405, 1441, .5)
    for y in heights:
        b = a[(a[:, :, 1].max(1) > y) & (a[:, :, 1].min(1) <= y)]
        c = np.roll(b, 1, axis=1)
        along = (c[:, :, 1] > y) & (b[:, :, 1] <= y)
        start, end = b[along], c[along]
        t = (y-start[:, 1]) / (end[:, 1]-start[:, 1])
        ring = start + t[:, None]*(end-start)
        face = ring[ring[:, 2] > 30, 0]
        widths.append([-face.min(), face.max()])
    w = np.array(widths)
    print(path, 'closed frontal widths, mm (skin z > 30)')
    for y, p in zip(heights[::10], w[::10]):
        print('%4.0f  %5.2f %5.2f  total %6.2f' % (y, *p, p.sum()))
    slope = np.degrees(np.arctan((w[10:]-w[:-10])/5))
    turn = np.abs(slope[10:]-slope[:-10])
    cut = (heights[10:-10] >= 1410) & (heights[10:-10] <= 1435)
    print('max 5 mm turn (deg), left and right on screen', turn[cut].max(0).round(2))
    print('max side difference (mm)', round(abs(w[:, 0]-w[:, 1]).max(), 2))


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        profile(Path(arg))
