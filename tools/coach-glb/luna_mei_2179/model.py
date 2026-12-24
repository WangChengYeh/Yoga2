"""Rebuild the six #2179 edits from Yoga2's unmodified #2207 Luna."""
import argparse
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, JpegImagePlugin

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from glb_edit import Glb
from luna_willow.compact import save_compact
from shorts import shorts
from sleeves import sleeves
from smile import smile
from hair import hair
from tuck import tuck

BASE = 'dc60b4f4dbf741a45b37c9d55c868fda06d241154f4b2bd7a9a9cd6c5e06e304'


def patch_jpeg(data, rgb, blocks):
    """Replace selected blocks, preserving all other JPEG coefficients."""
    im = Image.open(BytesIO(data))
    sampling = JpegImagePlugin.get_sampling(im)
    name = {0: 'Body', 2: 'Head'}[sampling]
    original = np.asarray(im)
    changed = np.any(original != rgb, axis=2)
    h, w = changed.shape
    mask = changed.reshape(h // 8, 8, w // 8, 8).any(axis=(1, 3))
    if not mask.any():
        raise ValueError(f'No edits for {name}')
    print(f'{name}: {changed.sum()} pixels in {mask.sum()} of {mask.size} blocks')
    with tempfile.TemporaryDirectory() as tmp:
        old, new, bits = [Path(tmp) / name for name in ('in.jpg', 'paint.jpg', 'mask.bin')]
        old.write_bytes(data)
        Image.fromarray(rgb).save(new, qtables=im.quantization, subsampling=sampling)
        bits.write_bytes(mask.astype('u1').tobytes())
        result = subprocess.check_output([blocks, old, new, bits])
    decoded = np.asarray(Image.open(BytesIO(result)))
    touched = np.any(original != decoded, axis=2).reshape(h // 8, 8, w // 8, 8)
    if (touched.any(axis=(1, 3)) & ~mask).any():
        raise ValueError('Unexpected change outside edited JPEG blocks')
    return result


def build(source, output, blocks):
    if sha256(source.read_bytes()).hexdigest() != BASE:
        raise ValueError('Expected public/models/luna-v2.glb from #2207')
    g = Glb(source)
    metadata, before = deepcopy(g.j), g.views.copy()
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected the folded lip sheet last')
    image = g.j['images'][0]['bufferView']
    original = np.asarray(g.image(0))
    body = sleeves(original, source)
    painted = shorts(body)
    g.views[image] = patch_jpeg(before[image], painted, blocks)
    smile(g, patch)
    head = g.j['images'][1]['bufferView']
    g.views[head] = patch_jpeg(before[head], hair(g), blocks)
    tuck(g)
    # The welded neck and its seam padding remain intact.
    parts.append(patch)
    allowed = {image, head, g.j['images'][4]['bufferView']}
    allowed.add(g.j['accessors'][parts[1]['attributes']['NORMAL']]['bufferView'])
    for i in (1, 15, 16, 20):
        allowed.add(g.j['accessors'][parts[i]['attributes']['COLOR_0']]['bufferView'])
    for i, name in ((9, 'POSITION'), (18, 'NORMAL')):
        key = parts[i]['attributes'][name]
        acc = g.j['accessors'][key]
        allowed.add(acc['bufferView'])
        for bound in ('min', 'max'):
            metadata['accessors'][key][bound] = acc[bound]
    changed = {i for i, view in enumerate(g.views) if view != before[i]}
    if metadata != g.j or not changed <= allowed:
        raise ValueError(f'Unexpected model edits, changed views {sorted(changed)}')
    print('Changed buffer views:', sorted(changed))
    save_compact(g, output)
    print(sha256(output.read_bytes()).hexdigest(), output.stat().st_size, output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('blocks', type=Path, help='compiled blocks.cpp')
    args = parser.parse_args()
    build(args.source.resolve(), args.output, args.blocks.resolve())
