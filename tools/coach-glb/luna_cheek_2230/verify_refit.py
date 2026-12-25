"""Reject changes outside the approved closed sheet margin."""
from pathlib import Path
import sys

import numpy as np

from refit import closed, MID
from finish import Glb, read


def check(before, after):
    mesh = before.j['meshes'][0]
    patch = mesh['primitives'][-1]
    assert before.j['materials'][patch['material']]['name'] == 'LipPatch'
    key = patch['targets'][mesh['extras']['targetNames'].index('mouthClosed')]['POSITION']
    view = before.j['accessors'][key]['bufferView']
    for i, buf in enumerate(before.views):
        if i != view:
            assert buf == after.views[i], i
    for i in range(len(before.j['accessors'])):
        if i != key:
            assert np.array_equal(read(before, i), read(after, i)), i
    a = before.j['accessors'][key]
    b = after.j['accessors'][key]
    for bound in ('min', 'max'):
        assert np.array_equal(b[bound], getattr(read(after,key), bound)(axis=0))
        a[bound] = b[bound]
    assert before.j == after.j
    p = closed(before, patch)
    q = closed(after, patch)
    assert np.isfinite(q).all() and np.array_equal(p[:, :2], q[:, :2])
    assert np.all(q[:, 2] <= p[:, 2])
    edge = p[:, 2] > q[:, 2]
    assert np.all(abs(p[edge, 0]-MID) > 23)
    print('Only LipPatch mouthClosed Z changed:', edge.sum(), 'points,',
          np.max(p[:, 2]-q[:, 2]), 'mm maximum setback')


if __name__ == '__main__':
    check(*[Glb(Path(s)) for s in sys.argv[1:]])
