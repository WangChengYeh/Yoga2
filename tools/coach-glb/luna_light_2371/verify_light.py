"""Prove that only masked cheek RGB changed and check the mouth at eight weights."""

from pathlib import Path
from hashlib import sha256
import sys

import numpy as np

from light import SOURCE, Glb, mask, read, skin
from verify import check_geometry, check_seam, require


def validate(src, dst):
    require(sha256(src.read_bytes()).hexdigest() == SOURCE, 'unexpected base')
    before, after = Glb(src), Glb(dst)
    require(before.j == after.j, 'GLB metadata or rig changed')
    parts = before.j['meshes'][0]['primitives']
    colors = {parts[i]['attributes']['COLOR_0']: parts[i] for i in (1, 15)}
    views = {before.j['accessors'][i]['bufferView'] for i in colors}
    changed = {i for i, view in enumerate(before.views) if view != after.views[i]}
    require(changed == views, f'unexpected changed buffer views {changed}')
    print(f'Only views {sorted(views)} changed out of {len(before.views)}')
    for i in range(len(before.j['accessors'])):
        old, new = read(before, i), read(after, i)
        require(np.isfinite(new).all(), f'non-finite accessor {i}')
        if i not in colors:
            require(np.array_equal(old, new), f'changed accessor {i}')
            continue
        require(np.array_equal(old[:, 3:], new[:, 3:]), 'alpha changed')
        selected = np.any(new != old, axis=1)
        require(np.all(mask(skin(before, colors[i])[selected, :3]) > 0), 'outside cheek')
        require(np.all((new >= 0) & (new <= (255 if new.dtype == np.uint8 else 1))), f'color range {i}')
        print(f'COLOR_0 {i}: {selected.sum()} of {len(old)} vertices')
    check_geometry(before, after, parts)
    check_seam(before, after, parts)


if __name__ == '__main__':
    validate(*map(Path, sys.argv[1:]))
