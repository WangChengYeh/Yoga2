"""Paint only Luna's two kneecaps on the original Body atlas, before sculpting."""
from pathlib import Path
import sys

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'luna_mei_2179'))
sys.path.insert(1, str(root))
from glb_edit import Glb, prim
from luna_mei_2179.model import patch_jpeg


def _ease(a, b, x):
    t = np.clip((x - a)/(b - a), 0, 1)
    return t*t*(3 - 2*t)


def _frame(points):
    # Match the patella centres used by sculpt(), in original model mm.
    x, y, z = points.T
    cx, cz = CubicSpline(
        [147, 207, 265, 325, 370, 410, 450, 500, 555, 600, 650],
        [[106, -44], [107, -51], [106, -57], [104, -58], [102, -55],
         [98, -47], [92, -37], [86, -28], [88, -27], [91, -27], [94, -22]],
    )(y).T
    s = abs(x - .85) - cx - 4.75
    return s, y - 454 - .09*s, z - cz


def _relief(points):
    s, t, v = _frame(points)
    # A high, soft light. The medial and lateral recesses taper off at
    # different heights. Leave a narrow highlight over the tendon below.
    dome = np.exp(-((s + 1.5)/17)**2 - ((t - 6)/16)**2)
    medial = np.exp(-((s + 25 - .12*t)/11.5)**2 - ((t + 3)/24)**2)
    lateral = np.exp(-((s - 25 - .09*t)/12)**2 - ((t + 7)/22)**2)
    lower = np.exp(-(s/25)**2 - ((t + 23 - .012*s**2)/10)**2)
    tendon = np.exp(-((s - 1)/10)**2 - ((t + 35)/19)**2)
    upper = np.exp(-(s/27)**2 - ((t - 28 + .009*s**2)/10)**2)
    light = 10*dome - 14*medial - 12*lateral - 14*lower + 5*tendon - 5*upper
    light *= _ease(13, 37, v) * _ease(55, 36, abs(s)) * _ease(72, 46, abs(t))
    return light


def _coverage(g):
    """Rasterize the front knee triangles. Mark blocks used outside the legs."""
    body = prim(g, 'Body')
    attrs = body['attributes']
    xyz = g.acc(attrs['POSITION']).astype(float)*1000
    uv = g.acc(attrs['TEXCOORD_0']).astype(float)*3960 - .5
    faces = g.acc(body['indices']).reshape(-1, 3)
    y, z = xyz[faces, 1], xyz[faces, 2]
    skin = (y.min(1) > 300) & (y.max(1) < 600)
    # Include a filtering margin around every non-leg face, using its
    # bounding box so even subpixel triangles are protected.
    charts = uv[faces[~skin]]
    lo = np.floor((charts.min(1) - 2)/8).astype(int).clip(0, 494)
    hi = np.floor((charts.max(1) + 2)/8).astype(int).clip(0, 494) + 1
    counts = np.zeros((496, 496), np.int32)
    for a, b, sign in ((lo, lo, 1), (hi, lo, -1), (lo, hi, -1), (hi, hi, 1)):
        np.add.at(counts, (b[:, 1], a[:, 0]), sign)
    protected = counts.cumsum(0).cumsum(1)[:-1, :-1] > 0
    samples = []
    for face in faces[skin & (z.max(1) > -49)]:
        tri = uv[face]
        x0, y0 = np.ceil(tri.min(0)).astype(int)
        x1, y1 = np.floor(tri.max(0)).astype(int)
        basis = tri[1:] - tri[0]
        if x0 > x1 or y0 > y1 or abs(np.linalg.det(basis)) < 1e-8:
            continue
        j, i = np.mgrid[y0:y1+1, x0:x1+1]
        pixels = np.c_[i.ravel(), j.ravel()]
        w = (pixels - tri[0]) @ np.linalg.inv(basis)
        w = np.c_[1 - w.sum(1), w]
        hit = w.min(1) >= -1e-8
        samples.append(np.c_[pixels[hit], w[hit] @ xyz[face]])
    return np.concatenate(samples), protected


def _target(g):
    image = g.j['images'][0]
    if image['mimeType'] != 'image/jpeg' or g.image(0).size != (3960, 3960):
        raise ValueError('Expected Luna’s Body atlas')
    samples, protected = _coverage(g)
    uv, xyz = samples[:, :2].astype(int), samples[:, 2:]
    # Extend the same relief into four texels of UV gutter. Only sample
    # regions that map back to a knee and do not touch any non-leg chart.
    light = _relief(xyz)
    touched = abs(light) >= .5
    blocks = np.unique(uv[touched]//8, axis=0)
    du, dv = np.meshgrid(np.arange(8), np.arange(8))
    pixels = (blocks[:, None, :]*8 + np.c_[du.ravel(), dv.ravel()]).reshape(-1, 2)
    distance, closest = cKDTree(uv).query(pixels)
    col, row = pixels.T
    delta = np.rint(light[closest] * _ease(5, 2, distance)).astype(int)
    use = (delta != 0) & ~protected[row//8, col//8]
    col, row = col[use], row[use]
    out = np.array(g.image(0))
    source = out[row, col].astype(int)
    if not np.all(source[:, 0] > source[:, 2] + 20):
        raise ValueError('Unexpected fabric or non-skin colour in the knee mask')
    out[row, col] = np.clip(source + delta[use, None], 0, 255)
    mask = np.zeros((495, 495), bool)
    mask[row//8, col//8] = True
    if not mask.any() or (mask & protected).any():
        raise ValueError('Invalid knee block mask')
    return image['bufferView'], out, mask


def paint_knees(g, blocks):
    """Use the 3960px JPEG block tool from luna_mei_2179/blocks.cpp."""
    key, target, _ = _target(g)
    g.views[key] = patch_jpeg(g.views[key], target, blocks)


def verify_knees(before, after, blocks):
    """Rebuild from the source, then audit both encoded bytes and decoded pixels."""
    if before.j['images'] != after.j['images']:
        raise ValueError('Changed image references')
    for image in before.j['images'][1:]:
        view = image['bufferView']
        if before.views[view] != after.views[view]:
            raise ValueError('Another atlas changed')
    key, target, mask = _target(before)
    expected = patch_jpeg(before.views[key], target, blocks)
    if after.views[key] != expected:
        raise ValueError('Body JPEG differs from the two specified knee edits')
    del target
    different = np.any(np.asarray(before.image(0)) != np.asarray(after.image(0)), axis=2)
    actual = different.reshape(495, 8, 495, 8).any(axis=(1, 3))
    if not actual.any() or (actual & ~mask).any():
        raise ValueError('Empty texture edit or pixels changed outside the authorized blocks')
    print(f'Knee JPEG: {different.sum()} changed pixels in {actual.sum()} of '
          f'{mask.sum()} allowed blocks. All other pixels and images are unchanged.')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('result', type=Path)
    parser.add_argument('blocks', type=Path)
    args = parser.parse_args()
    verify_knees(Glb(args.source), Glb(args.result), args.blocks.resolve())
