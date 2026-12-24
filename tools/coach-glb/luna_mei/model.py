"""Rebuild the Mei release from the shipped Willow mesh and the Lin sculpt."""
import argparse
import hashlib
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from glb_edit import Glb
from luna_willow.compact import save_compact
from weld_seam import read, write_dense, write_sparse
from sculpt import sculpt

WILLOW = 'e3ef2c1402b6a133617e1f60d76d19b426d5b8ca2e4b7e65fb772078d6cc1f76'


def load_portrait(g):
    """Apply authored vertex samples. Never replace faces, weights or joints."""
    mesh = g.j['meshes'][0]
    names = mesh['extras']['targetNames']
    with np.load(HERE / 'lin.npz', allow_pickle=False) as layers:
        for index, part in enumerate(mesh['primitives']):
            attributes = {name: slot for name, slot in part['attributes'].items()
                          if name in ('POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0')}
            for name, target in zip(names, part['targets']):
                attributes[name] = target['POSITION']
            for name, slot in attributes.items():
                key = f'p{index}_{name}'
                if key not in layers:
                    continue
                data = read(g, slot).copy()
                data[layers[key + '_rows']] = layers[key]
                write = write_sparse if 'sparse' in g.j['accessors'][slot] else write_dense
                write(g, slot, data)

    for name, file in [('texture_1', 'head.jpg'), ('Iris', 'iris.png')]:
        image = next(i for i in g.j['images'] if i['name'] == name)
        g.views[image['bufferView']] = (HERE / file).read_bytes()


def build(source, output):
    if hashlib.sha256(source.read_bytes()).hexdigest() != WILLOW:
        raise ValueError('Expected Luna Willow. See README.md for the source commit.')
    g = Glb(source)
    load_portrait(g)
    sculpt(g)
    save_compact(g, output)
    print(hashlib.sha256(output.read_bytes()).hexdigest(), output.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
