"""Repaint the two upper edges of #2218, with no other GLB edits."""
import argparse
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent / 'luna_mei_2179'))
from glb_edit import Glb
from luna_willow.compact import save_compact
from luna_mei_2179.model import patch_jpeg
from neckline import neckline
from shoulders import shoulders

BASE = 'd1d09cb2f00a1ac69f1289cd05e2345573621ee0db325f12b8d29e37a07d1ede'


def build(source, dest, blocks):
    if sha256(source.read_bytes()).hexdigest() != BASE:
        raise ValueError('Expected the Luna GLB from #2218')
    g = Glb(source)
    meta, before = deepcopy(g.j), g.views.copy()
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected the final lip patch')
    original = np.asarray(g.image(0))
    assert original.shape == (3960, 3960, 3)
    data = subprocess.check_output(['node', str(HERE / 'back-uv.mjs'), str(source)])
    used = np.frombuffer(data, np.uint8, count=3960**2).reshape(3960, 3960)
    coords = np.frombuffer(data, np.float32, offset=used.size).reshape(-1, 4)
    back = shoulders(original, used, coords)
    front = neckline(original, g)
    collar = np.any(front != original, axis=2)
    rear = np.any(back != original, axis=2)
    if (collar & rear).any():
        raise ValueError('Overlapping paint masks')
    print('Edited texels, back and collar:', rear.sum(), collar.sum())
    back[collar] = front[collar]
    view = g.j['images'][0]['bufferView']
    g.views[view] = patch_jpeg(before[view], back, blocks)
    # Keep the welded head and the original folded sheet exactly as shipped.
    parts.append(patch)
    if meta != g.j or before[:view] != g.views[:view] or before[view+1:] != g.views[view+1:]:
        raise ValueError('Only the Body image can change')
    save_compact(g, dest)
    print(sha256(dest.read_bytes()).hexdigest(), dest.stat().st_size, dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('source', 'dest', 'blocks'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    build(args.source.resolve(), args.dest.resolve(), args.blocks.resolve())
