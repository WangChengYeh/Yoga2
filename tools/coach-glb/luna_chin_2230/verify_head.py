"""Check a #2230 candidate against #2222. Usage: verify_head.py before.glb after.glb.

Compare each triangle with the source at the same expression, in bind space.
A negative dot product of geometric face normals flags a possible inversion,
even for tiny faces. This does not test self-intersection or replace a pose review.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, read  # includes dense and sparse morph accessors

BASE = '5ab123154695d9107ee82234fadb079c37b7102ee781db2636cea69b7114f6a7'
# mouthOpen, mouthClosed. Include idle, smile, transitions, the app's .8 peak
# and the entire sculpt at 1. Also test a line starting with both shapes active.
STATES = [(0, 1), (0, .5), (0, .21), (0, 0), (.4, .5), (.4, 0), (.8, 0), (1, 0)]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fixed_data(before, after, parts):
    # Buffer packing may change. Check references, node transforms, joints,
    # inverse bind matrices, topology, attributes and morph deltas by value.
    def metadata(g):
        return {k: v for k, v in g.j.items() if k not in ('buffers', 'bufferViews', 'accessors')}

    require(metadata(before) == metadata(after), 'scene, rig, mesh or material metadata changed')
    changed_images = []
    for i, image in enumerate(before.j['images']):
        view = image['bufferView']
        if before.views[view] != after.views[view]:
            changed_images.append(i)
    require(set(changed_images) <= {1, 3}, 'an image outside the head or hair changed')
    print('Changed image indices:', changed_images, '(body/clothing atlas 0 unchanged)')

    # Only the fringe (17) can change vertex colour, and only the closed
    # lip cover (20) can change its closed-position target. Preserve mouthOpen.
    editable = {parts[17]['attributes']['COLOR_0'], parts[20]['targets'][1]['POSITION']}
    for part in parts:
        editable.update(part['attributes'][key] for key in ('POSITION', 'NORMAL'))
    a, b = before.j['accessors'], after.j['accessors']
    require(len(a) == len(b), 'accessor count changed')
    for i, (old, new) in enumerate(zip(a, b)):
        for key in ('type', 'count', 'componentType', 'normalized'):
            require(old.get(key) == new.get(key), f'accessor {i} changed {key}')
        value = read(after, i)
        require(np.isfinite(value).all(), f'non-finite data in accessor {i}')
        if i not in editable:
            require(np.array_equal(read(before, i), value), f'unexpected change to accessor {i}')
    count = len(before.j['skins'][0]['joints'])
    print(f'{count} joints, bind matrices, weights, UVs, indices and mouthOpen deltas unchanged')


def poses(g, part):
    return np.stack([read(g, key['POSITION']) for key in [part['attributes'], *part['targets']]]).astype(float)


def seam(g, parts):
    body, head = [poses(g, part) for part in parts[:2]]
    indices = {tuple(p): i for i, p in enumerate(head[0])}
    return [(i, indices[tuple(p)]) for i, p in enumerate(body[0]) if tuple(p) in indices]


def check_mouth(g, part):
    # Same jaw checks as tests/mouth.test.js, plus a nonempty closing shape.
    rest, opened, closed = poses(g, part)
    step = np.linalg.norm(opened, axis=1)
    moved = step > .0001
    center = rest[np.abs(rest[:, 0]) < .004]
    nose_y = center[center[:, 2].argmax(), 1]
    require(moved.sum() > 500 and .005 < step.max() < .012, 'jaw motion outside expected range')
    require(opened[:, 1].max() < .001 and rest[moved, 1].max() < nose_y - .02, 'upper face moved')
    require(np.any(closed), 'empty closing shape')
    print(f'Jaw: {moved.sum()} points move >0.1 mm, maximum {step.max()*1000:.3f} mm')


def check(before, after):
    mesh = before.j['meshes'][0]
    require(mesh['extras']['targetNames'] == ['mouthOpen', 'mouthClosed'] and
            mesh['weights'] == [0, 1], 'expected the two #2222 mouth targets')
    parts = mesh['primitives']
    fixed_data(before, after, parts)
    check_mouth(after, parts[1])
    ring = seam(before, parts)
    body, head = [poses(after, p) for p in parts[:2]]
    a, b = np.array(ring).T
    require(np.array_equal(body[:, a], head[:, b]), 'body/head seam separated')
    def split_normals(g):
        normals = [read(g, p['attributes']['NORMAL']) for p in parts[:2]]
        return np.linalg.norm(normals[0][a] - normals[1][b], axis=1)

    gaps = split_normals(after)
    require((gaps <= split_normals(before)).all(), 'body/head shading seam grew')
    print(f'{len(ring)} body/head seam pairs coincide at rest and in both targets. '
          f'{np.count_nonzero(gaps)} shading normal splits remain.')

    lo, hi = np.full(2, np.inf), np.full(2, -np.inf)
    protected = triangles = 0
    first_position = first_normal = np.inf
    inverted = np.zeros(len(STATES), int)
    collapsed = np.zeros(len(STATES), int)
    for i, part in enumerate(parts):
        src, dst = poses(before, part), poses(after, part)
        low = (src[0, :, 1] < 1.318) | (dst[0, :, 1] < 1.318)
        protected += low.sum()
        normal = part['attributes']['NORMAL']
        moved = np.any(src != dst, axis=(0, 2))
        relit = np.any(read(before, normal) != read(after, normal), axis=1)
        require(not (moved[low] | relit[low]).any(), f'primitive {i}: geometry changed below the neck')
        if moved.any():
            first_position = min(first_position, src[0, moved, 1].min())
        if relit.any():
            first_normal = min(first_normal, src[0, relit, 1].min())
        for j, coords in enumerate((src, dst)):
            lo[j] = min(lo[j], coords[0, :, 1].min())
            hi[j] = max(hi[j], coords[0, :, 1].max())
        faces = read(before, part['indices']).reshape(-1, 3)
        triangles += len(faces)
        if np.array_equal(src, dst):
            continue
        for state, (op, cl) in enumerate(STATES):
            def normals(points):
                rest, opening, closing = points
                a, b, c = (rest + op * opening + cl * closing)[faces].transpose(1, 0, 2)
                return np.cross(b - a, c - a)
            old, new = normals(src), normals(dst)
            turned = np.einsum('ij,ij->i', old, new) < 0
            lost = old.any(axis=1) & ~new.any(axis=1)
            inverted[state] += turned.sum()
            collapsed[state] += lost.sum()
            if turned.any() or lost.any():
                ids = np.flatnonzero(turned | lost)
                area = np.linalg.norm(new[ids], axis=1).max() * 5e5  # m² × 1e6 / 2
                name = before.j['materials'][part['material']]['name']
                print(f'primitive {i} {name} ({op},{cl}): {len(ids)} suspect faces, '
                      f'largest new area {area:.7g} mm², first IDs {ids[:8].tolist()}')

    require(lo[0] == lo[1] and hi[0] == hi[1], 'standing height extrema changed')
    print(f'Height {(hi[1]-lo[1])*1000:.6f} mm unchanged. {protected} vertices fixed below 1318 mm.')
    if np.isfinite(first_position):
        print(f'Lowest modified source vertex at {first_position*1000:.3f} mm.')
    if np.isfinite(first_normal):
        print(f'Lowest modified source shading normal at {first_normal*1000:.3f} mm.')
    print(f'{len(parts)} primitives, {triangles} triangles. States (open, closed): {STATES}')
    print('Opposed face normals:', inverted.tolist(), 'new collapses:', collapsed.tolist())
    require(not (inverted.any() or collapsed.any()), 'inspect the suspect triangles above')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    try:
        require(sha256(args.before.read_bytes()).hexdigest() == BASE, 'expected #2222 as the baseline')
        check(Glb(args.before), Glb(args.after))
    except ValueError as error:
        sys.exit(f'FAIL: {error}')
