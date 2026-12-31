"""Soften the transition above the jaw hollow near the right edge of the frontal image.
Preserve all seven morph deltas verbatim. Coordinates in millimetres.
"""
from pathlib import Path
import sys
import numpy as np
from luna_mouth import parts, points
from weld_seam import Glb, read, write_dense
from luna_willow.compact import save_compact

def build(src, out):
    model = Glb(src)
    for _, part in list(parts(model))[:2]:
        index = part['attributes']['POSITION']
        base = read(model, index).copy()
        x, y, z = points(model, part).T * 1000
        distance = ((x-43)/4)**2 + ((y-1415)/1.85)**2 + ((z-50)/5)**2
        base[:, 0] -= .00018 * np.maximum(0, np.exp(-distance/2)-.001)
        write_dense(model, index, base)
    save_compact(model, out)

if __name__ == '__main__':
    build(*map(Path, sys.argv[1:]))
