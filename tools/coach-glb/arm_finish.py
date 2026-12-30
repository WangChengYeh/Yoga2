"""Blend Luna's baked elbow shading across charts, in bind-space millimetres.
Run python3 tools/coach-glb/arm_finish.py original.glb candidate.glb.
Requires numpy, scipy, Pillow, c++ and libjpeg (JPEG_PREFIX if nonstandard).
"""
from pathlib import Path
import os
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from glb_edit import Glb
from luna_willow.compact import save_compact
from seam_paint import islands
from weld_seam import prim, read


def samples(positions, uv, faces, *, full=False):
    # Map each texel centre back to the arm, including both sides of UV cuts.
    for face in faces:
        tri = positions[face]
        if not full and (abs(tri[:, 0]).min() < 218 or abs(tri[:, 0]).max() > 600):
            continue
        t = uv[face]
        matrix = (t[1:] - t[0]).T
        if abs(np.linalg.det(matrix)) < 1e-6:
            continue
        x, y = np.ceil(t.min(0)).astype(int)
        u, v = np.floor(t.max(0)).astype(int)
        points = np.mgrid[x:u+1, y:v+1].reshape(2, -1).T
        weights = (points - t[0]) @ np.linalg.inv(matrix).T
        inside = (weights.min(1) >= 0) & (weights.sum(1) <= 1)
        yield points[inside], tri[0] + weights[inside] @ (tri[1:] - tri[0])


def blend(xyz, colors):
    # Normalised convolution on a 2 mm grid. Opposite arms are handled separately.
    grid = (xyz - xyz.min(0)) / 2
    idx = tuple(grid.round().astype(int).T)
    shape = tuple(np.ceil(grid.max(0)).astype(int) + 1)

    def project(values):
        volume = np.zeros(shape, dtype=np.float64)
        np.add.at(volume, idx, values)
        return nd.map_coordinates(nd.gaussian_filter(volume, 3.5, mode='constant'), grid.T, order=1)

    weight = project(1)
    mean = np.column_stack([project(c) / weight for c in colors.T])
    t = np.clip(np.minimum(abs(xyz[:, 0]) - 275, 545 - abs(xyz[:, 0])) / 53, 0, 1)
    gain = t * t * (3 - 2*t)
    return colors + gain[:, None] * (mean - colors), gain


def finish(g):
    body = prim(g, 'Body')
    src = g.image(0)
    rgb = np.asarray(src)
    positions = read(g, body['attributes']['POSITION']).astype(float) * 1000
    uv = read(g, body['attributes']['TEXCOORD_0']) * src.size - .5
    faces = read(g, body['indices']).reshape(-1, 3)
    points, xyz = [np.concatenate(a) for a in zip(*samples(positions, uv, faces))]
    out = rgb.copy()
    mask = np.zeros(rgb.shape[:2], bool)
    for sign in (-1, 1):
        side = xyz[:, 0] * sign > 0
        x, y = points[side].T
        result, gain = blend(xyz[side], rgb[y, x])
        out[y, x] = result.round().astype(np.uint8)
        mask[y, x] = gain > 0
    pack_body(g, body, src, rgb, out, mask)


def pack_body(g, body, src, rgb, out, mask):
    # Mipmaps on mobile also sample just outside each chart.
    covered = islands(g, [body], *src.size) | mask
    for start in range(0, len(rgb), 256):
        band = slice(max(start-12, 0), start+268)
        if mask[band].any():
            d, (i, j) = nd.distance_transform_edt(~covered[band], return_indices=True)
            pad = (d > 0) & (d <= 10) & mask[band][i, j]
            out[band][pad] = out[band][i[pad], j[pad]]
    changed = (out != rgb).any(2).reshape(495, 8, 495, 8).any((1, 3))
    if not changed.any():
        raise ValueError('No elbow samples')
    with TemporaryDirectory() as tmp:
        tool, old, new, blocks = [Path(tmp)/n for n in ('blocks','before.jpg','after.jpg','mask')]
        prefix = Path(os.environ.get('JPEG_PREFIX','/opt/homebrew/opt/jpeg-turbo'))
        cpp = Path(__file__).parent / 'luna_mei_2179/blocks.cpp'
        subprocess.run(['c++', '-std=c++17', cpp, '-I'+str(prefix/'include'), '-L'+str(prefix/'lib'),
                        '-ljpeg', '-o', tool], check=True)
        old.write_bytes(g.views[6])
        Image.fromarray(out).save(new, qtables=src.quantization, subsampling=0)
        blocks.write_bytes(changed.astype(np.uint8).tobytes())
        g.views[6] = subprocess.check_output([tool, old, new, blocks])
    actual = np.asarray(g.image(0))
    assert not ((actual != rgb).any(2) & ~changed.repeat(8,0).repeat(8,1)).any()
    print('Arm texels', mask.sum(), 'Body JPEG blocks', changed.sum())


if __name__ == '__main__':
    source, dest = map(Path, sys.argv[1:])
    if dest.exists():
        raise FileExistsError(dest)
    g = Glb(source)
    if g.j['images'][0]['bufferView'] != 6 or g.image(0).size != (3960,3960):
        raise ValueError('Expected Luna Body atlas')
    finish(g)
    save_compact(g, dest)
