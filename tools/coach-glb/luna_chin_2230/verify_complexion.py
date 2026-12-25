"""Strictly reproduce both colour accessors from #2222 and the candidate's XYZ."""
import numpy as np

from complexion import colours
from weld_seam import read


def verify_complexion(before, after, parts):
    source = before.j['meshes'][0]['primitives']
    verified = set()
    expected = colours(before, after)
    for i, name in enumerate(('Body', 'Head')):
        p = parts[i]
        q = p['attributes']
        key = q['COLOR_0']
        if (after.j['materials'][p['material']]['name'] != name
                or source[i]['attributes']['COLOR_0'] != key):
            raise ValueError('Unexpected skin accessor or primitive')
        old, new = read(before, key), read(after, key)
        src = read(before, q['POSITION']).astype(float)*1000
        pos = read(after, q['POSITION']).astype(float)
        xyz = 1000*(pos + read(after, p['targets'][1]['POSITION']))
        if old.dtype != np.uint8 or old.shape[1] != 4 or not np.array_equal(expected[i], new):
            raise ValueError(f'{name} colours differ from the specified skin field')
        changed = (old != new).any(axis=1)
        low = np.minimum(src[:, 1], xyz[:, 1]) < 1318
        if (not changed.any() or changed[low].any() or np.any(old > new)
                or not np.array_equal(old[:, 3], new[:, 3])):
            raise ValueError(f'{name} alpha or protected vertices changed')
        if i == 0:
            # Detect lavender fabric by its unchanged Body texels. Protect
            # every incident triangle, including skin-side boundary vertices.
            atlas = np.asarray(before.image(0))
            uv = read(before, q['TEXCOORD_0'])
            u, v = np.floor(uv*atlas.shape[0]).astype(int).T
            r, green, b = atlas[v,u,:3].astype(float).T
            fabric = (b > r+7) & (b > green+4)
            triangles = read(before, p['indices']).reshape(-1, 3)
            protect = triangles[fabric[triangles].any(axis=1)]
            if not len(protect) or changed[protect].any():
                raise ValueError('Unexpected change at an outfit triangle')
        print(f'{name} COLOR_0: {changed.sum()} graded, all RGBA values match exactly')
        verified.add(key)
    return verified
