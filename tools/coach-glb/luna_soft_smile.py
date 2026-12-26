"""Sculpt Luna's smiling face and hair from the released 0.20.95 mesh.

    git show b91b8683:public/models/luna-v2.glb > /tmp/luna-95.glb
    python3 tools/coach-glb/luna_soft_smile.py /tmp/luna-95.glb /tmp/luna.glb

All distances below are in mm. Requires NumPy and SciPy.
"""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np

from luna_jaw_smile import fade, write_target
from luna_willow.compact import save_compact
from weld_seam import Glb, read, weld, write_dense

SOURCE = 'd49a4ddd18a93662ba945bfce7bfe10062efbcd57503fb8b07d186eb52b84076'


def smile(points):
    x, y, z = points.T
    r = np.abs(x - 3)
    # Relax the ends of the lip seam more than the middle. Ease the
    # separation back out near the canines instead of pinching the tips.
    h = y - (1431.5 + .0115 * r**2)
    arc = fade(52, 68, z) * fade(50, 35, r) * fade(19, 7, np.abs(h))
    corner = fade(12, 35, r)
    shift = np.zeros_like(points)
    shift[:, 0] = -np.sign(x - 3) * 2.65 * fade(16, 37, r)
    shift[:, 1] = (-.68 - 4.9 * corner + np.clip(h, -3, 3) * .32 * fade(16, 26, r) * fade(31, 27, r)
                   - .65 * fade(-2, -9, h) * fade(29, 16, r))
    return shift * arc[:, None]


def chin(points):
    x, y, z = points.T
    r = np.abs(x - 3)
    weight = fade(1381, 1390, y) * fade(1413, 1396, y) * fade(47, 64, z)
    side = fade(0, 15, r) * fade(33, 16, r)
    shift = np.zeros_like(points)
    shift[:, 0] = 1.2 * np.sign(x - 3) * side
    shift[:, 1] = -.60 * fade(27, 8, r)
    shift[:, 2] = -1.75 * side * fade(78, 68, z)
    return shift * weight[:, None]


def hair(points):
    x, y, z = points.T
    r = np.abs(x - 3)
    # Move the front wisps with their roots. Keep the nape in place.
    top = fade(1582, 1644, y) * fade(-86, -38, z) * fade(76, 38, r)
    forehead = fade(1530, 1575, y) * fade(1624, 1588, y) * fade(25, 67, z)
    shift = np.zeros_like(points)
    shift[:, 1] = -3.75 * top - 5.3 * forehead
    shift[:, 0] = -.006 * (x - 3) * fade(1516, 1564, y) * fade(1634, 1592, y) * fade(-95, -40, z)
    return shift


def enamel(glb, part, points):
    # Subtle differences in tooth length and shade, fixed to this arch.
    x, y, _ = points.T
    r = np.abs(x - 3)
    edge = fade(1435, 1429, y - .012 * r**2)
    height = np.interp(x - 3, [-24, -20, -16, -11, -7, 0, 7, 11, 16, 21, 24],
                       [0, .15, -.24, .18, -.73, -.53, -.80, -.38, .08, -.14, 0])
    key = part['attributes']['COLOR_0']
    rgb = read(glb, key).astype(float)
    tone = np.array([1., .75, .65]) - (.09 * (1 - edge) + .08 * fade(7, 25, r))[:, None]
    write_dense(glb, key, (rgb * tone).astype(np.float32))
    return edge * height


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected Luna d49a4ddd from 0.20.95')
    glb = Glb(source)
    mesh = glb.j['meshes'][0]
    opened = mesh['extras']['targetNames'].index('mouthOpen')
    closed = mesh['extras']['targetNames'].index('mouthClosed')
    for i in (0, 1, 15, 16, 17, 18):
        part = mesh['primitives'][i]
        key = part['attributes']['POSITION']
        base = read(glb, key).astype(float)
        points = base * 1000
        change = np.zeros_like(base)
        if i in (0, 1, 15, 16):
            lip = smile(points)
            change = lip + chin(points)
            if i == 16:
                change[:, 1] += enamel(glb, part, points)
            # Counter the smile exactly at full closure, including the
            # shared neck ring on Body and Head. Keep the original speaking width.
            idx = part['targets'][closed]['POSITION']
            delta = read(glb, idx).astype(float)
            delta += base - (base + change / 1000).astype(np.float32)
            write_target(glb, idx, delta)
            if i in (1, 15):
                op = part['targets'][opened]['POSITION']
                speech = read(glb, op).astype(float)
                x, y, _ = points.T
                spread = fade(27, 31, np.abs(x - 3)) * fade(1446, 1443, y)
                speech[:, 0] -= 1.30 * spread * lip[:, 0] / 1000
                write_target(glb, op, speech)
        if i in (1, 17):
            change += hair(points)
        if i == 18:
            # Reveal a little of the bun behind the lowered crown.
            change[:, 1] = 2.2 * fade(1610, 1647, points[:, 1])
        write_dense(glb, key, (base + change / 1000).astype(np.float32))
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
