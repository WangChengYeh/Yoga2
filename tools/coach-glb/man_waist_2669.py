"""Keep Ah Zhong's tank hem on the waist through hip flexion (#2669).

    git show b91b8683:public/coaches/man.glb > /tmp/man-before.glb
    python3 tools/coach-glb/man_waist_2669.py /tmp/man-before.glb /tmp/man.glb

Only the skin weights change. The source hash pins the rig, buffer layout
and the metre-based garment measurements below. Requires NumPy.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct

import numpy as np

SOURCE = '6930b31b614e7ef756302da936d504a9162a09a2c5b1a9a674250b2c7cb2f8a0'


def fade(start, stop, x):
    t = np.clip((x - start) / (stop - start), 0, 1)
    return t * t * (3 - 2 * t)


def waist_share(name, positions):
    x, y, z = positions.T
    if name == 'Clothes-tank':
        # The visible hem is at 1.015 m. Ease back to the original torso
        # weights above the waistband, well short of the arm openings.
        return fade(1.19, 1.13, y)

    # Moving just the tank uncovers skin at the small of the back.
    # Move the top of the shorts and the skin directly under the waistband
    # together. The middle of the front panel needs slightly more support
    # in a squat. Leave both leg openings and the seat free to bend.
    front = .032 * fade(.156, .018, np.abs(x)) * fade(-.033, .060, z)
    return fade(.923 - front, 1.011 - .43 * front, y)


def build(source, output):
    data = bytearray(source.read_bytes())
    if sha256(data).hexdigest() != SOURCE:
        raise ValueError('Expected the man.glb with SHA-256 starting 6930b31b')
    size, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20 + size])
    binary = 28 + size

    def array(index):
        accessor = doc['accessors'][index]
        view = doc['bufferViews'][accessor['bufferView']]
        dtype = np.dtype({5121: 'u1', 5126: '<f4'}[accessor['componentType']])
        width = {'VEC3': 3, 'VEC4': 4}[accessor['type']]
        offset = binary + view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        stride = view.get('byteStride', width * dtype.itemsize)
        return np.ndarray((accessor['count'], width), dtype=dtype, buffer=data,
                          offset=offset, strides=(stride, dtype.itemsize))

    bones = [doc['nodes'][i]['name'].split(':')[-1] for i in doc['skins'][0]['joints']]
    hips = bones.index('Hips')
    thighs = [bones.index(side + 'UpLeg') for side in ('Left', 'Right')]
    parts = {doc['materials'][p['material']]['name']: p['attributes']
             for mesh in doc['meshes'] for p in mesh['primitives']}
    for name in ('Clothes-tank', 'Clothes-shorts', 'Body'):
        part = parts[name]
        positions = array(part['POSITION'])
        joints = array(part['JOINTS_0'])
        weights = array(part['WEIGHTS_0'])
        share = waist_share(name, positions)
        leg = np.isin(joints, thighs)
        affected = (share > 0) & (leg & (weights > 0)).any(axis=1)
        for i in np.flatnonzero(affected):
            # Use an existing slot. At the upper end of the tank's blend,
            # the remaining non-leg influences can all be spine joints.
            pelvic = np.flatnonzero(joints[i] == hips)
            target = pelvic[0] if len(pelvic) else np.argmax(weights[i] * ~leg[i])
            moved = weights[i, leg[i]].sum() * share[i]
            weights[i, leg[i]] *= 1 - share[i]
            weights[i, target] += moved
            weights[i] /= weights[i].sum()
        if not np.allclose(weights.sum(axis=1), 1, atol=1e-6, rtol=0) or np.any(weights < 0):
            raise ValueError(f'Invalid skin weights on {name}')
        if name == 'Clothes-tank' and np.any(weights[leg & (positions[:, 1:2] < 1.1)]):
            raise ValueError('Thigh still influences the hem')
        print(f'{name}: {affected.sum()} vertices')
    output.write_bytes(data)
    print(sha256(data).hexdigest(), output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
