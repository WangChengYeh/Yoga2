"""Validate the second stage against the already groomed GLB."""
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

from depth import model, sample, X
from round_face import INPUT, MID
from verify import Glb, read, require, check_geometry, check_seam, poses, STATES


def check(before, after):
    parts = before.j['meshes'][0]['primitives']
    extra = (2, 11, 12, 13, 14, 16)  # lashes, globes, corneas, moving smile
    edited = (0, 1, 15, *extra)
    attrs = {parts[i]['attributes'][k] for i in edited for k in ('POSITION', 'NORMAL')}

    def scene(g):
        return {k: v for k, v in g.j.items() if k not in ('accessors', 'buffers', 'bufferViews')}

    require(scene(before) == scene(after), 'scene, materials, rig or topology changed')
    for image in before.j['images']:
        view = image['bufferView']
        require(before.views[view] == after.views[view], 'changed atlas')
    require(len(before.j['accessors']) == len(after.j['accessors']), 'accessor count changed')
    for i, a in enumerate(before.j['accessors']):
        for k in ('type', 'componentType', 'count', 'normalized'):
            require(a.get(k) == after.j['accessors'][i].get(k), f'accessor {i} changed {k}')
        v = read(after, i)
        require(np.isfinite(v).all(), f'non-finite values in accessor {i}')
        if i not in attrs:
            require(np.array_equal(read(before, i), v), f'unexpected changes in accessor {i}')

    head = parts[1]['attributes']
    x, y, z = (read(before, head['POSITION'])*1000).T
    # Exclude the crown, temples, hairline and back of the head.
    fixed = (y >= 1526) | ((y >= 1495) & (abs(x-MID) > 71)) | (z < -27)
    for key in ('POSITION', 'NORMAL'):
        require(np.array_equal(read(before, head[key])[fixed], read(after, head[key])[fixed]),
                f'unexpected change outside the face in {key}')
    print('Atlases, hair, rig, indices, UVs, weights, mouth targets and final LipPatch preserved.')
    check_seam(before, after, parts)
    check_geometry(before, after, parts)
    for i in extra:
        part = parts[i]
        f = read(after, part['indices']).reshape(-1, 3)
        n = read(after, part['attributes']['NORMAL'])
        require(np.allclose(np.linalg.norm(n, axis=1), 1), f'primitive {i} normals')
        old, new = [poses(g, part) for g in (before, after)]
        for opened, closed in STATES:
            def cross(p):
                a, b, c = (p[0]+opened*p[1]+closed*p[2])[f].transpose(1, 0, 2)
                return np.cross(b-a, c-a)
            a, b = cross(old), cross(new)
            require(((a*b).sum(1) >= 0).all() and not (a.any(1) & ~b.any(1)).any(),
                    f'primitive {i} reversed or collapsed at {opened}, {closed}')
    print('Lashes, eyes and smile sheet checked in all eight expressions.')


def check_sections(path):
    # Independent of the fit to the three pictures. Check both sides, so
    # averaging two profiles cannot conceal an outward bump on one side.
    eye, upper, mouth = sample(model(path)[0], [1500, 1450, 1433])
    for side in (1, -1):
        z = eye[::side]
        require(abs(z[X == 30][0]-z[X == 20][0]) < 2, 'inner corner too deep')
        for row in (upper, mouth):
            z = row[::side][(X >= 30) & (X <= 50)]
            require(np.all(np.diff(z) <= 0), 'outward bump in the 30–50 mm band')
            require(z[0]-z[-1] > 11, 'flat cheek')


if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:])
    require(sha256(src.read_bytes()).hexdigest() == INPUT, 'expected groomed #2348')
    check(Glb(src), Glb(dst))
    check_sections(dst)
