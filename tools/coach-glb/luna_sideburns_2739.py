"""Recomb only the Head colour atlas of the released Luna (#2739).

    git show 30c878d8:public/models/luna-v2.glb > /tmp/before.glb
    python3 tools/coach-glb/luna_sideburns_2739.py /tmp/before.glb /tmp/luna.glb

Requires numpy, scipy, Pillow and jpeglib (tested with 1.0.2).
"""
import argparse
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import jpeglib
import numpy as np
from scipy.fft import dctn
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates

from glb_edit import Glb, prim
from luna_chin_2230.strands import _surface
from luna_willow.compact import save_compact
from weld_seam import read

SOURCE = '8abc614f3b18257a216c24c7ddac777d1cc455131574b4266e52d84fc48b77b7'


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def locks(y, z, left):
    # Comb in head coordinates (mm), from temple up and over the ear.
    # Changing the slope and length by layer breaks up parallel lines.
    h = y - 1516
    t = h + (.43 - .009 * h) * z + .003 * z**2
    t += .53 * np.sin(.36 * h + .15 * z) + .23 * np.cos(.82 * t - .18 * z)
    rng = np.random.default_rng(2739 + int(left))
    light = np.zeros_like(t)
    for width, length, slope, gain in [(.86, 6, .07, 3.9), (.42, 7, -.09, 5.2),
                                       (.26, 8, .09, 9.3), (.18, 5, -.13, 10.5),
                                       (.16, 3, .04, 9.1), (.17, .65, .03, 6.5)]:
        grid = rng.standard_normal((640, 128))
        lane = t + slope * z + .2 * np.sin(.5 * z + .45 * t + slope * 21)
        light += gain * map_coordinates(grid, [320 + lane / width, 64 + z / length],
                                        order=1, mode='nearest')
    return np.clip(light, -24, 33)


def comb(atlas, surface, left):
    # Work across UV islands. In particular the right side has several
    # narrow triangles between the temple and the hair above the ear.
    u, v, x, y, z = surface.T
    side = x if left else -x
    select = (side > 65) & (y > 1491) & (y < 1545) & (z > -32) & (z < 40)
    u, v = surface[select, :2].astype(int).T
    x, y, z = surface[select, 2:].T
    rgb = atlas[v, u].astype(float)
    shade = rgb @ [.299, .587, .114]

    # Estimate the skin-to-hair gradient on a 1/6 mm grid in profile.
    # Normalize for the varying texel density and never blur the ear into it.
    coords = np.array([6 * (y - 1490), 6 * (z + 33)])
    ij = tuple(np.rint(coords).astype(int))
    def smooth(values):
        field = np.zeros((340, 450))
        np.add.at(field, ij, values)
        return map_coordinates(gaussian_filter(field, 7), coords, order=1)

    area = ramp(1498, 1505, y) * ramp(1539, 1526, y)
    area *= ramp(-11, -3, z) * ramp(33, 23, z)
    samples = ramp(-12, -8, z) * ramp(1495, 1499, y)
    tone = smooth(shade * samples) / np.maximum(smooth(samples), 1.e-8)
    strength = area * ramp(170, 92, tone) * ramp(6, 24, tone)
    if not left:
        # A second Head primitive uses u >= 1674 for the bun. Fade
        # out before its first JPEG block, including mipmap padding.
        strength *= ramp(1658, 1633, u)
    fibre = locks(y, z, left)
    target = tone + fibre * ramp(164, 74, tone)
    delta = np.repeat(((target - shade) * strength)[:, None], 3, axis=1)

    if left:
        # Correct both charts of the sliver at (294,3620) and (3377,2757).
        strip = ramp(-27, -23, z) * ramp(-6, -13, z)
        strip *= ramp(1508, 1511, y) * ramp(1526, 1519, y) * ramp(85, 88, x)
        hair = np.array([36., 26., 24.]) + (.84 * fibre)[:, None]
        delta += (hair - rgb - delta) * strip[:, None]
    return u, v, delta


def write_detail(jpeg, atlas, surface):
    # Give the renderer a few texels of padding at sampling boundaries.
    # Exclude actual surface texels belonging to other parts of the head.
    u, v, delta = map(np.concatenate, zip(comb(atlas, surface, True), comb(atlas, surface, False)))
    keep = np.any(delta != 0, axis=1)
    u, v, delta = u[keep], v[keep], delta[keep]
    coverage = np.zeros(atlas.shape[:2], bool)
    coverage[tuple(surface[:, :2].astype(int).T[::-1])] = True
    # Group by 16x16 JPEG MCU. Preserve the coefficients of all other blocks.
    tiles = np.zeros((256, 256), bool)
    for offset in (-4, 0, 4):
        for step in (-4, 0, 4):
            tiles[(v + offset) // 16, (u + step) // 16] = True
    row, col = np.nonzero(tiles)
    j, k = np.mgrid[:16, :16]
    yy = row[:, None, None] * 16 + j
    xx = col[:, None, None] * 16 + k
    change = np.zeros((*yy.shape, 3))
    ids = np.zeros_like(tiles, int)
    ids[row, col] = np.arange(len(row))
    change[ids[v // 16, u // 16], v % 16, u % 16] = delta
    gap = ~coverage[yy, xx]
    distance, closest = cKDTree(np.c_[u, v]).query(np.c_[xx[gap], yy[gap]])
    change[gap] = delta[closest] * ramp(4, 1, distance)[:, None]

    def add(blocks, quant, diff, i, j):
        coeff = dctn(diff, axes=(-2, -1), norm='ortho')
        blocks[i, j] += np.rint(coeff / quant).astype(np.int16)

    dy = change @ [.299, .587, .114]
    for a in (0, 1):
        for b in (0, 1):
            add(jpeg.Y, jpeg.qt[0], dy[:, a*8:a*8+8, b*8:b*8+8], row*2+a, col*2+b)
    for channel, diff in [(jpeg.Cb, .564 * (change[..., 2] - dy)),
                          (jpeg.Cr, .713 * (change[..., 0] - dy))]:
        add(channel, jpeg.qt[1], diff.reshape(-1, 8, 2, 8, 2).mean((2, 4)), row, col)


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected the 8abc614f release of Luna')
    g = Glb(source)
    head = prim(g, 'Head')
    p = read(g, head['attributes']['POSITION']).astype(float) * 1000
    x, y, z = p.T
    samples = _surface(g, p, (abs(x) > 51) & (y > 1470) & (y < 1590) & (z > -48) & (z < 66))
    atlas = np.asarray(g.image(1))
    view = g.j['images'][1]['bufferView']
    with TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / 'source.jpg', Path(tmp) / 'head.jpg'
        src.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(src))
        write_detail(jpeg, atlas, samples)
        jpeg.write_dct(str(dst), flags=['+OPTIMIZE_CODING'])
        g.views[view] = dst.read_bytes()
    save_compact(g, output)
    print(sha256(output.read_bytes()).hexdigest(), output, output.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
