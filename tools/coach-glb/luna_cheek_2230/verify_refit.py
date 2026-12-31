"""Verify that the only change is the prescribed LipPatch margin setback."""
from copy import deepcopy
from pathlib import Path
import sys

import numpy as np

from refit import closed, MID, refit
from finish import Glb
from luna_mouth import MOUTH_LAYOUTS
from luna_chin_2230.lip_cover import check_covers


def check(before, after):
    mesh = before.j['meshes'][0]
    patch = mesh['primitives'][-1]
    if (before.j['materials'][patch['material']]['name'] != 'LipPatch' or
            mesh['extras']['targetNames'] not in MOUTH_LAYOUTS):
        raise ValueError('expected the closing LipPatch')
    p = closed(before, patch)
    q = closed(after, patch)
    setback = p[:, 2] - q[:, 2]
    edge = setback > 0
    if not edge.any():
        raise ValueError('no LipPatch margin was reseated')
    if (not np.isfinite(q).all() or not np.array_equal(p[:, :2], q[:, :2])
            or (setback < 0).any() or (abs(p[edge, 0]-MID) <= 23).any()):
        raise ValueError('only the outer margin may move backwards')

    # Recompute the prescribed depth from the input cheek. A direction-only
    # test also accepts pushing the entire margin deep inside the head.
    expected = deepcopy(before)
    refit(expected)
    if expected.j != after.j or expected.views != after.views:
        raise ValueError('not the prescribed LipPatch refit or other data changed')
    if any(check_covers(after).values()):
        raise ValueError('LipPatch still protrudes after refitting')
    print('Only LipPatch mouthClosed Z changed:', edge.sum(), 'points,',
          setback.max(), 'mm maximum setback')


if __name__ == '__main__':
    try:
        check(*[Glb(Path(s)) for s in sys.argv[1:]])
    except ValueError as error:
        sys.exit(f'FAIL: {error}')
