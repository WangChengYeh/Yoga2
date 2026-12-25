"""Check the painted area behind Luna's teeth from below (#1534), at rest and speaking.

    python3 tools/coach-glb/teeth_rays.py model.glb
"""
import sys
import numpy as np
from luna_mouth import IDLE, STATES, hits, parts, points
from weld_seam import Glb, read

WIDTH, HEIGHT = 41, 45


def mouth(g, state):
    triangles, tags, uv = [], [], []
    for name, part in parts(g):
        pos = points(g, part, state)
        indices = read(g, part['indices']).reshape(-1, 3)
        centers = pos[indices].mean(1)
        x, y, z = centers.T
        indices = indices[(y > 1.25) & (y < 1.50) & (abs(x) < .09) & (z > 0)]
        if name in ('Teeth', 'TeethPhoto'):
            a, b, c = pos[indices].transpose(1, 0, 2)
            if not np.any(np.cross(b-a, c-a)):
                raise ValueError(f'empty {name} surface in the mouth')
        if name == 'Head' and pos[:, 1].max() < 1.5:
            name = 'lips'
        triangles.append(pos[indices])
        tags.extend([name] * len(indices))
        uv.append(read(g, part['attributes']['TEXCOORD_0'])[indices])
    return np.concatenate(triangles), np.asarray(tags), np.concatenate(uv)


def first(triangles, tags, uv, image, side, up, closed):
    # Project onto the original grid of rays through z=.09. Every ray goes
    # towards decreasing z, so its first hit has the largest z.
    a, b = np.radians([side, up])
    x, y, z = triangles.transpose(2, 0, 1)
    px = (x + (z-.09) * np.tan(a) + .04) / .002
    py = (y + (z-.09) * np.tan(b)/np.cos(a) - 1.395) / .00125
    pixels, t, depth, u, v = hits(np.stack((px, py, z), axis=2), WIDTH, HEIGHT)
    front = np.full(WIDTH * HEIGHT, -np.inf)
    np.maximum.at(front, pixels, depth)
    visible = depth == front[pixels]
    skin = visible & np.isin(tags[t], ['Head', 'lips'])
    weights = np.column_stack((1-u-v, u, v))[skin]
    coords = (uv[t[skin]] * weights[:, :, None]).sum(1)
    h, w = image.shape[:2]
    i, j = np.clip((coords * [w, h]).astype(int), 0, [w-1, h-1]).T
    rgb = image[j, i]
    # The original recessed backing must never show. On the new lip surface
    # dark red is also lipstick. Only the oral lining (luna_mira/speech.py,
    # the 4096 px atlas) should disappear when the lips close.
    backing = (tags[t[skin]] == 'Head') & (rgb.mean(1) < 70) & (rgb[:, 0] < 110)
    lining = (np.abs(coords * 4096 - [2815.5, 2944.5]) <= [6, 11]).all(1)
    dark = backing | (closed & lining)
    teeth = np.isin(tags[t], ['Teeth', 'TeethPhoto'])
    return int(dark.sum()), int((visible & teeth).sum()), int(skin.sum())


def check(g):
    materials = {m['name']: m for m in g.j['materials']}
    tex = materials['Head']['pbrMetallicRoughness']['baseColorTexture']['index']
    image = np.asarray(g.image(g.j['textures'][tex]['source']).convert('RGB'))
    names = [name for name, _ in parts(g)]
    for name in ('Teeth', 'TeethPhoto'):
        if names.count(name) < 2:  # the original pieces and the extra dental arch
            raise ValueError(f'missing {name} primitive')
    total = 0
    for state in STATES:
        tri, tags, uv = mouth(g, state)
        counts = [first(tri, tags, uv, image, side, up, state == IDLE)
                  for side in (0, 15, 30) for up in (20, 35, 50)]
        dark, teeth, skin = np.sum(counts, axis=0)
        print(f'mouthOpen {state[0]:g} mouthClosed {state[1]:g}: dark {dark}, teeth {teeth}, skin {skin}')
        if not skin:
            raise ValueError('no face hits')
        if state == IDLE and teeth:
            raise ValueError('visible teeth at rest')
        if state != IDLE and not teeth:
            raise ValueError('no visible teeth during speech')
        total += dark
    print('TOTAL', total)
    return total


if __name__ == '__main__':
    try:
        sys.exit(int(check(Glb(sys.argv[1])) > 0))
    except ValueError as error:
        sys.exit(f'FAIL: {error}')
