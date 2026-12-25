"""Check #2348 -> fine hair, including the atlas shared with the eyebrows."""
import argparse
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import jpeglib
import numpy as np

from groom import SOURCE, _surface
from verify import Glb, read, require, check_seam, check_geometry


def verify_head(before, after, head):
    def planes(g, path):
        view = g.j['images'][1]['bufferView']
        path.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(path))
        return jpeg.Y, jpeg.Cb, jpeg.Cr, jpeg.qt

    with TemporaryDirectory() as folder:
        a, b = [planes(g, Path(folder) / name) for g, name in
                ((before, 'before.jpg'), (after, 'after.jpg'))]
    for src, dst in zip(a[1:], b[1:]):
        require(np.array_equal(src, dst), 'chroma or JPEG quantization changed')
    require(np.array_equal(a[0][:, :, 0, 0], b[0][:, :, 0, 0]), 'block mean changed')
    changed = np.any(a[0] != b[0], axis=(2, 3))
    light = np.asarray(before.image(1).convert('L')).reshape(512, 8, 512, 8)
    dark = light.max(axis=(1, 3)) < 100
    p = read(after, head['POSITION']).astype(float) * 1000

    def temple(pts):
        x, y, z = pts.T
        return (abs(x - 2) > 42) & (y > 1506) & (y < 1611) & (z > -84) & (z < 62)

    samples = _surface(after, p, temple(p))
    u, v = samples[temple(samples[:, 2:]), :2].astype(int).T
    region = np.zeros_like(dark)
    region[v // 8, u // 8] = True
    require(changed.any() and not np.any(changed & ~(dark & region)), 'unexpected JPEG edits')
    print(f'{changed.sum()} swept-hair blocks. All block means and chroma coefficients unchanged.')


def check(before, after):
    parts = before.j['meshes'][0]['primitives']
    head, fringe = (parts[i]['attributes'] for i in (1, 17))
    editable = {head['POSITION'], head['NORMAL']}
    editable.update(fringe[k] for k in ('POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0'))

    def scene(g):
        return {k: v for k, v in g.j.items() if k not in ('accessors', 'buffers', 'bufferViews')}

    require(scene(before) == scene(after), 'rig, materials or scene changed')
    for i, (a, b) in enumerate(zip(before.j['accessors'], after.j['accessors'], strict=True)):
        for key in ('type', 'componentType', 'count', 'normalized'):
            require(a.get(key) == b.get(key), f'accessor {i} changed {key}')
        value = read(after, i)
        require(np.isfinite(value).all(), f'non-finite accessor {i}')
        if i not in editable:
            require(np.array_equal(read(before, i), value), f'unexpected change to accessor {i}')

    p, q = (read(g, head['POSITION']) for g in (before, after))
    x, y, z = (1000 * p).T
    shell = (abs(x - 2) > 76) & (y > 1498) & (y < 1578) & (z > -54) & (z < 38)
    require(np.array_equal(p[:, 1:], q[:, 1:]), 'head height or depth changed')
    for key in ('POSITION', 'NORMAL'):
        a, b = (read(g, head[key]) for g in (before, after))
        require(np.array_equal(a[~shell], b[~shell]), f'changed head {key} outside swept hair')

    for i, image in enumerate(before.j['images']):
        if i not in (1, 3):
            view = image['bufferView']
            require(before.views[view] == after.views[view], f'image {i} changed')
    verify_head(before, after, head)
    old, atlas = (np.asarray(g.image(3)) for g in (before, after))
    require(old.shape == atlas.shape == (512, 512, 4), 'fringe atlas format changed')
    require(np.array_equal(old[:146], atlas[:146]), 'brow pixels changed')
    old_color, color = (read(g, fringe['COLOR_0']) for g in (before, after))
    require(np.array_equal(old_color[:, :3], color[:, :3]), 'fringe vertex tint changed')
    # The ribbons are double-sided. Check winding against their own
    # new normals, not the orientation of the old, differently combed locks.
    faces = read(after, parts[17]['indices']).reshape(-1, 3)
    a, b, c = read(after, fringe['POSITION'])[faces].transpose(1, 0, 2)
    cross = np.cross(b - a, c - a)
    normals = read(after, fringe['NORMAL'])[faces].mean(axis=1)
    require(np.all(np.sum(cross * normals, axis=1) > 0), 'inverted fringe face')
    uv = read(after, fringe['TEXCOORD_0']) * 512
    strips = np.split(uv, np.flatnonzero(np.diff(uv[:, 1]) < -256) + 1)
    require(len(strips) == 23, 'expected 23 independent strips')
    for i, strip in enumerate(strips):
        left = 3 + 22 * i
        require(np.array_equal(strip.min(0), [left + .5, 146.5])
                and np.array_equal(strip.max(0), [left + 21.5, 506.5]), f'UV bleed on strip {i}')
        ends = atlas[410:506, left:left + 22]
        pixels = ends[ends[:, :, 3] > 0]
        r, g, b = pixels[:, :3].T
        require(len(pixels) > 0 and np.all((r > g) & (g > b)), f'empty or cool tip on strip {i}')
    print('All 23 UV strips have warm tips. Face, brows, skinning and morphs unchanged.')
    check_seam(before, after, parts)
    check_geometry(before, after, parts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    require(sha256(args.before.read_bytes()).hexdigest() == SOURCE, 'expected #2348 Luna')
    check(Glb(args.before), Glb(args.after))
