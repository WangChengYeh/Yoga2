"""Compare #2466 and this version using the rendered skin and all mouth data."""
from pathlib import Path
import sys

import numpy as np

from curve import Glb, read
from verify import check_seam, check_geometry, require, poses, STATES


def validate(before, after):
    parts = before.j['meshes'][0]['primitives']
    editable = {parts[i]['attributes'][k] for i in (0, 1, 15) for k in ('POSITION','NORMAL')}
    editable.add(parts[10]['attributes']['POSITION'])
    require(before.j['meshes'] == after.j['meshes'], 'mesh structure changed')
    for key in ('materials','skins','nodes','images','textures'):
        require(before.j[key] == after.j[key], f'{key} changed')
    require(len(before.j['accessors']) == len(after.j['accessors']), 'accessor count changed')
    for i in range(len(before.j['accessors'])):
        x = read(after, i)
        require(np.isfinite(x).all(), f'non-finite accessor {i}')
        if i not in editable:
            require(np.array_equal(read(before,i), x), f'changed accessor {i}')
    for im in before.j['images']:
        i = im['bufferView']
        require(before.views[i] == after.views[i], f'image {i} changed')
    print('Rig, weights, indices, textures, eyes, both mouth targets and lip patch unchanged')
    part = parts[10]
    src, dst = poses(before, part), poses(after, part)
    require(np.array_equal(src[:,:162],dst[:,:162]),'changed original crown fibres')
    tri = read(before,part['indices']).reshape(-1,3)
    tri = tri[(tri>=162).any(1)]
    def cross(points):
        a,b,c = (points[0]+o*points[1]+k*points[2])[tri].transpose(1,0,2)
        return np.cross(b-a,c-a)
    for o,k in STATES:
        a,b = cross(src), cross(dst)
        require(((a*b).sum(1)>0).all(),f'lash reversed or collapsed at {o}/{k}')
    for q in (src[0],dst[0]):
        rings = q[162:].reshape(42,7,3,3)*1000
        center = rings.mean(2)
        radii = np.linalg.norm(rings-center[:,:,None],axis=-1).mean(2)
        gaps = np.linalg.norm(np.diff(center[:,0].reshape(2,21,3),axis=1),axis=-1)
        chord = np.linalg.norm(center[:,-1]-center[:,0],axis=1)
        print('Lashes, mm: root and tip mean radii, min/max root gap and length',
              np.round([radii[:,0].mean(),radii[:,-1].mean(),gaps.min(),gaps.max(),chord.min(),chord.max()],3))
    check_geometry(before,after,parts)
    check_seam(before,after,parts)


if __name__ == '__main__':
    validate(*(Glb(Path(arg)) for arg in sys.argv[1:]))
