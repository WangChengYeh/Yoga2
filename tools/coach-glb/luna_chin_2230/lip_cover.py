"""Check the whole LipPatch against the front of the face, including the separate lower jaw."""
from pathlib import Path
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luna_mouth import STATES, hits, parts, points
from weld_seam import Glb, read

LIMIT_MM = .3


def projected_depth(vertices, triangles):
    """Closest triangle in the mouth region, 3 samples per mm, including the corners and lip line."""
    x, y, z = vertices.T
    projected = np.column_stack((3*x + 189.5, 5549.5 - 3*y - 1200, z))
    pixels, _, depth, _, _ = hits(projected[triangles], 381, 204)
    result = np.full(381 * 204, -np.inf)
    np.maximum.at(result, pixels, depth)
    return result


def check_covers(g):
    layers = [(name, p, read(g, p['indices']).reshape(-1, 3))
              for name, p in parts(g) if name in ('Body', 'Head', 'LipPatch')]
    if sum(name == 'LipPatch' for name, *_ in layers) != 1:
        raise ValueError('expected one LipPatch')
    counts = {}
    for state in STATES:
        skin = []
        for name, p, triangles in layers:
            depth = projected_depth(1000 * points(g, p, state), triangles)
            if name == 'LipPatch':
                patch = depth
            else:
                skin.append(depth)
        # Head includes the lip-to-chin surface. Its natural relief above the
        # other Head primitives is not a protrusion of the closing sheet.
        face = np.maximum.reduce(skin)
        on = np.isfinite(patch)
        if not on.any() or not np.isfinite(face[on]).all():
            raise ValueError(f'{state}: missing LipPatch or underlying face samples')
        counts[state] = int(np.count_nonzero(patch[on] - face[on] >= LIMIT_MM))
    return counts


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('Usage: python3 lip_cover.py model.glb [other.glb ...]')
    failed = False
    for file in sys.argv[1:]:
        counts = check_covers(Glb(file))
        print(file, '(mouthOpen, mouthClosed):', counts)
        if any(counts.values()):
            failed = True
            print(f'FAIL: LipPatch protrudes by at least {LIMIT_MM} mm.')
    sys.exit(int(failed))
