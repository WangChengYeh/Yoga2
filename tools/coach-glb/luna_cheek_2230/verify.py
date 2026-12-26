"""Compare the #2230 cheek and hair edit with the shipped #2273 Luna.

Run verify.py shipped.glb candidate.glb. The eight expressions are evaluated
in bind space. These checks do not detect all intersections or replace renders.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luna_chin_2230.lip_cover import check_covers
from luna_chin_2230.verify_head import STATES, check_mouth, poses, require, seam
from seam_paint import islands
from weld_seam import Glb, read

BASE = 'ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7'
SKIN = (0, 1, 15)  # Body, Head and the sheet around the mouth
FRINGE = 17


def fixed_data(before, after, parts):
    # save_compact can repack buffers. Compare logical data, including sparse
    # deltas, rather than relying on byte offsets or the number of moved points.
    def scene(g):
        return {k: v for k, v in g.j.items() if k not in ('accessors', 'buffers', 'bufferViews')}

    require(scene(before) == scene(after), 'scene, rig, primitive or material metadata changed')
    editable = {parts[i]['attributes'][k] for i in (*SKIN, FRINGE) for k in ('POSITION', 'NORMAL')}
    editable.add(parts[FRINGE]['attributes']['COLOR_0'])
    src, dst = before.j['accessors'], after.j['accessors']
    require(len(src) == len(dst), 'accessor count changed')
    for i, (a, b) in enumerate(zip(src, dst)):
        for key in ('type', 'componentType', 'count', 'normalized'):
            require(a.get(key) == b.get(key), f'accessor {i} changed {key}')
        value = read(after, i)
        require(np.isfinite(value).all(), f'non-finite accessor {i}')
        if i not in editable:
            require(np.array_equal(value, read(before, i)), f'unexpected change to accessor {i}')
    print(f"{len(after.j['skins'][0]['joints'])} joints, bind matrices, weights, UVs, indices, "
          "both mouth morphs, accessories and the final LipPatch unchanged.")

    for i, image in enumerate(before.j['images']):
        view = image['bufferView']
        if i not in (1, 3):
            require(before.views[view] == after.views[view], f'unexpected change to image {i}')
            continue
        a, b = before.image(i), after.image(i)
        require((a.size, a.mode) == (b.size, b.mode), f'image {i} dimensions or mode changed')
        # The folded lip patch shares Head's JPEG. The brows share the fringe PNG.
        mask = islands(before, [parts[-1] if i == 1 else parts[3]], *a.size)
        require(np.array_equal(np.asarray(a)[mask], np.asarray(b)[mask]),
                f'lip or brow texels changed on image {i}')
    print('Body and other atlases unchanged. Lip and brow texels preserved on the two edited atlases.')


def check_seam(before, after, parts):
    pairs = seam(before, parts)
    require(len(pairs) == 229 and pairs == seam(after, parts), 'jaw seam pairs changed')
    a, b = np.asarray(pairs).T
    body, head = [poses(after, p) for p in parts[:2]]
    require(np.array_equal(body[:, a], head[:, b]), 'jaw seam opened at rest or in a mouth target')
    for key in ('NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'):
        left, right = [read(after, p['attributes'][key]) for p in parts[:2]]
        require(np.array_equal(left[a], right[b]), f'jaw seam split in {key}')
    print(f'{len(pairs)} welded jaw pairs match in position, normals, colour, skinning and both targets.')
    check_mouth(after, parts[1])
    exposed = check_covers(after)
    print('Exposed lower lip-cover samples by mouthClosed weight:', exposed)
    require(not any(exposed.values()), 'lower lip cover exposed')


def check_geometry(before, after, parts):
    # A new hairstyle can deliberately turn a ribbon through more than 90°.
    # Count those turns separately from reversals of the facial surface.
    skin_turns = np.zeros(len(STATES), int)
    fringe_turns = np.zeros(len(STATES), int)
    collapsed = np.zeros(len(STATES), int)
    for i in (*SKIN, FRINGE):
        part = parts[i]
        src, dst = poses(before, part), poses(after, part)
        attr = part['attributes']
        old_n, new_n = [read(g, attr['NORMAL']) for g in (before, after)]
        low = (src[0, :, 1] < 1.36) | (dst[0, :, 1] < 1.36)
        require(np.array_equal(src[0, low], dst[0, low]) and np.array_equal(old_n[low], new_n[low]),
                f'primitive {i} changed below the neck')
        require(np.allclose(np.linalg.norm(new_n, axis=1), 1), f'primitive {i} has non-unit normals')
        pos = after.j['accessors'][attr['POSITION']]
        # Shipped bounds were calculated before vertices were packed as FLOAT.
        bounds = np.asarray([pos['min'], pos['max']], dtype=np.float32)
        require(np.array_equal(bounds, [dst[0].min(0), dst[0].max(0)]),
                f'primitive {i} position bounds are stale')
        delta = np.linalg.norm(dst[0] - src[0], axis=1) * 1000
        faces = read(before, part['indices']).reshape(-1, 3)
        print(f'Primitive {i}: {len(faces)} triangles, {np.count_nonzero(delta)} vertices moved, '
              f'peak displacement {delta.max():.3f} mm.')

        def normals(points, opened, closed):
            rest, opening, closing = points
            a, b, c = (rest + opened * opening + closed * closing)[faces].transpose(1, 0, 2)
            return np.cross(b - a, c - a)

        for state, weights in enumerate(STATES):
            old, new = normals(src, *weights), normals(dst, *weights)
            turned = np.einsum('ij,ij->i', old, new) < 0
            lost = old.any(axis=1) & ~new.any(axis=1)
            collapsed[state] += lost.sum()
            if i == FRINGE:
                fringe_turns[state] += turned.sum()
            else:
                skin_turns[state] += turned.sum()
            if lost.any() or (i != FRINGE and turned.any()):
                print(f'  {weights}: first suspect face IDs {np.flatnonzero(lost | turned)[:8].tolist()}')

    print('Expressions (mouthOpen, mouthClosed):', STATES)
    print('Body, head and mouth surface reversals:', skin_turns.tolist())
    print('Fringe turns over 90 degrees vs shipped (informational):', fringe_turns.tolist())
    print('Newly collapsed triangles including fringe:', collapsed.tolist())
    require(not (skin_turns.any() or collapsed.any()), 'reversed skin or newly collapsed triangles')


def check(before, after):
    parts = before.j['meshes'][0]['primitives']
    fixed_data(before, after, parts)
    check_seam(before, after, parts)
    check_geometry(before, after, parts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    try:
        require(sha256(args.before.read_bytes()).hexdigest() == BASE, 'expected shipped #2273 as baseline')
        check(Glb(args.before), Glb(args.after))
    except ValueError as error:
        sys.exit(f'FAIL: {error}')
