"""Reseat the outer LipPatch at full closure. Keep the original fold and lip line."""
from pathlib import Path
import sys

import numpy as np

from depth import X, sample
from finish import Glb, ramp, read, save_compact, write_dense
from round_face import MID


def closed(g, part):
    return 1000 * (read(g, part['attributes']['POSITION']).astype(float)
                   + read(g, part['targets'][1]['POSITION']))


def refit(g):
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    assert g.j['materials'][patch['material']]['name'] == 'LipPatch'
    x, y, z = closed(g, patch).T
    u = abs(x - MID)
    tri = np.vstack([closed(g, p)[read(g, p['indices']).reshape(-1, 3)]
                     for p in (parts[1], parts[15])])
    heights, rows = np.unique(y, return_inverse=True)
    profiles = sample(tri - [MID, 0, 0], heights)
    front = np.array([np.interp(r - MID, X, profiles[i]) for i, r in zip(rows, x)])
    # Tuck the outer margin underneath the closed cheek. The centre and
    # corners of the painted lip line remain at their original coordinates.
    sink = np.maximum(z - front + .45, 0) * ramp(23, 29, u)
    assert np.isfinite(sink).all()
    target = patch['targets'][1]['POSITION']
    move = read(g, target)
    move[:, 2] -= sink / 1000
    write_dense(g, target, move)
    parts.append(patch)
    print('Reseated', np.count_nonzero(sink), 'points, max', sink.max(), 'mm')


if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:])
    model = Glb(src)
    refit(model)
    save_compact(model, dst)
