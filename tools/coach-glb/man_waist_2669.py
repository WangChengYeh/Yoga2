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


def leg_share(name, positions, old):
    """Return the combined thigh weight, keeping the original L/R ratio."""
    x, y, z = positions.T
    r = np.abs(x)
    front = fade(.016, .075, z) * fade(.174, .055, r)
    back = fade(0, -.076, z) * fade(.150, .075, r)
    waist = .94 * fade(.936, 1.024, y)
    if name == 'Body':
        # Follow the waistband at the sides. The skin at the front needs
        # to stay with the thighs or it comes through in a deep fold.
        return old * (1 - waist * (1 - front) * (1 - .45 * back))

    # A single height cutoff leaves a ridge below the seat when the app
    # introduces its half-angle hip joints. Average the original shares in
    # a 34 mm Gaussian neighbourhood on the shorts only. Mirrored samples
    # contribute to both sides, including coincident points at UV seams.
    points = np.column_stack((r, y, z)).astype(np.float64)
    delta = points[:, None, :] - points[None, :, :]
    d2 = np.sum(delta * delta, axis=2) / .034**2
    kernel = np.where(d2 <= 2.25**2, np.exp(-.5 * d2), 0)
    smooth = np.sum(kernel * old, axis=1) / np.sum(kernel, axis=1)
    band = fade(.80, .90, y) * fade(1.044, .974, y)
    base = old + (smooth - old) * band

    # Keep the front panel free to fold below the waist. At the side seam
    # the fabric must clear the hem. Retain more leg rotation over the seat.
    panel = waist + (fade(.955, 1.017, y) - waist) * front
    side = .22 * fade(.105, .150, r) * fade(.80, .90, y)
    target = base * (1 - np.maximum(side, panel))
    seat = .60 * back * fade(.904, .964, y) * fade(1.026, .982, y)
    return target + (old - target) * seat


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
        leg = np.isin(joints, thighs)
        old = (weights * leg).sum(axis=1)
        if name == 'Clothes-tank':
            # Keep the visible hem (~1.015 m) on the pelvis. Ease back
            # to the original torso weights well below the arm openings.
            share = fade(1.19, 1.13, positions[:, 1])
            affected = (share > 0) & (old > 0)
            for i in np.flatnonzero(affected):
                pelvic = np.flatnonzero(joints[i] == hips)
                # Near the chest, only spine joints may be available.
                target = pelvic[0] if len(pelvic) else np.argmax(weights[i] * ~leg[i])
                weights[i, leg[i]] *= 1 - share[i]
                weights[i, target] += old[i] * share[i]
                weights[i] /= weights[i].sum()
        else:
            target = leg_share(name, positions, old)
            affected = (old > 0) & (joints == hips).any(axis=1) & (target != old)
            for i in np.flatnonzero(affected):
                pelvic = np.argmax(np.where(joints[i] == hips, weights[i], -1))
                # Fix scalar precision before multiplying float32 weights (NumPy 1.x and 2.x).
                weights[i, leg[i]] *= np.float32(target[i] / old[i])
                weights[i, pelvic] += old[i] - target[i]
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
