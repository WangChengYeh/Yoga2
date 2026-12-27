"""Tuck Ah Zhong's tank into the front waistband in deep hip flexion (#2669).

    git show 30c878d8:public/coaches/man.glb > /tmp/man-before.glb
    python3 tools/coach-glb/man_front_2669.py /tmp/man-before.glb /tmp/man.glb

Use the released mesh after man_waist_2669.py. All coordinates are metres.
"""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np

from glb_edit import Glb
from weld_seam import write_dense

SOURCE = '654eceec42be3a40f56cf3d4ea95b27451cb19b385722849ce00eab8de6f3253'


def fade(start, end, x):
    t = np.clip((x - start) / (end - start), 0., 1.)
    return t * t * (3 - 2 * t)


def front(radius, z):
    # Only the centre front. Leave the side seams and seat alone.
    return fade(.060, .098, z) * fade(.115, .055, radius)


def profile(radius, y):
    # The two garments share a smooth cross-section despite different
    # edge loops. The easing at the sides blends into the authored shape.
    return .1312 + .105 * (y - 1.022) - 2.60 * radius**2


def tank(p, joints, weights, hips, thighs):
    x, y, z = p.astype(float).T
    r = np.abs(x)
    panel = front(r, z) * fade(1.105, 1.070, y)
    p[:, 2] += panel * (profile(r, y) - z)

    # A little tension across the whole front pulls the lower edge inside
    # the waistband. Average both thighs so a lunge doesn't lift one corner.
    tension = panel * (.036 - .002 * fade(1.028, 1.066, y))
    for i in np.flatnonzero(tension):
        if joints[i, 0] != hips or weights[i, 0] < tension[i]:
            raise ValueError('Expected a hip anchor at the hem')
        weights[i, 0] -= tension[i]
        for thigh in thighs:
            slots = np.flatnonzero(joints[i] == thigh)
            if not len(slots):
                if weights[i, 3] != 0:
                    raise ValueError('No unused influence for the other thigh')
                joints[i, 3] = thigh
            slot = slots[0] if len(slots) else 3
            weights[i, slot] += tension[i] * .5


def shorts(p, joints, weights, hips, thighs):
    x, y, z = p.astype(float).T
    r = np.abs(x)
    panel = front(r, z)
    # Bring the front three loops up behind the tank. More clearance
    # near the top makes contact advance upwards as the hips bend.
    arch = (r / .060)**2
    target = np.select([y > 1.036 + .003 * arch, y > 1.012 + .001 * arch],
                       [1.068, 1.043], default=1.007)
    belt = panel * fade(.984, .993, y)
    p[:, 1] += belt * (target - y)
    height = p[:, 1].astype(float)
    gap = .0028 + .0034 * (height - 1.019) / .045
    p[:, 2] += belt * (profile(r, height) - gap - z)

    # Anchor the waistband to the hips and taper into the original
    # fly. Preserve the left/right balance and the leg openings.
    ease = fade(.973, .991, y) + .40 * fade(.950, .968, y) * fade(.990, .974, y)
    leg = np.isin(joints, thighs)
    share = (weights * leg).sum(axis=1)
    moved = share * panel * ease
    for i in np.flatnonzero(moved):
        slot = np.flatnonzero(joints[i] == hips)[0]
        weights[i, slot] += moved[i]
        weights[i, leg[i]] *= np.float32(1. - moved[i] / share[i])


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected man.glb starting with SHA-256 654eceec')
    model = Glb(source)
    bones = [model.j['nodes'][n]['name'].split(':')[-1] for n in model.j['skins'][0]['joints']]
    hips = bones.index('Hips')
    thighs = [bones.index(side + 'UpLeg') for side in ('Left', 'Right')]
    parts = {model.j['materials'][p['material']]['name']: p['attributes']
             for mesh in model.j['meshes'] for p in mesh['primitives']}
    for name, adjust in [('Clothes-tank', tank), ('Clothes-shorts', shorts)]:
        attrs = parts[name]
        keys = ('POSITION', 'JOINTS_0', 'WEIGHTS_0')
        pos, joints, weights = (model.acc(attrs[k]) for k in keys)
        adjust(pos, joints, weights, hips, thighs)
        if np.any(weights < 0) or not np.allclose(weights.sum(axis=1), 1, rtol=0, atol=1e-6):
            raise ValueError(f'Invalid weights on {name}')
        for key, values in zip(keys, (pos, joints, weights)):
            write_dense(model, attrs[key], values)
    model.save(output)
    print(sha256(output.read_bytes()).hexdigest(), output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
