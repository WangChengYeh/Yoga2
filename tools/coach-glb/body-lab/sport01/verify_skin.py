"""Reject unplanned weight changes both within and outside the fitted rows."""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from same_but import E, read, sport01_weights


def weights(path):
    glb = E.Glb(path)
    attrs = glb.j['meshes'][0]['primitives'][0]['attributes']
    return read(glb, attrs['WEIGHTS_0'])


if __name__ == '__main__':
    before, after = map(weights, sys.argv[1:])
    assert sport01_weights(before, after)
    rows = json.loads(Path(__file__).with_name('weights.json').read_text())
    allowed = {row[0] for row in json.loads(Path('public/coaches/luna-petal.json').read_text())}
    assert {row[0] for row in rows} <= allowed
    for i in (rows[0][0], next(j for j in range(len(after)) if j not in allowed)):
        edited = after.copy()
        edited[i, 0] += .0001
        assert not sport01_weights(before, edited)
    assert not sport01_weights(before, before)
    assert np.all((before == 0) == (after == 0))
    print('Verified fitted rows, preserved bone support and rejected both mutations')
