#!/usr/bin/env python3
"""Bake a photo into an embedded GLB base-color texture using a UV region."""
import argparse
import base64
import copy
import io
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def read_glb(path):
    data = Path(path).read_bytes()
    if len(data) < 28 or struct.unpack_from('<III', data) != (0x46546C67, 2, len(data)):
        raise ValueError('Expected a complete GLB 2.0 file')
    chunks = []
    offset = 12
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValueError('Truncated chunk header')
        size, kind = struct.unpack_from('<II', data, offset)
        offset += 8
        if size % 4 or offset + size > len(data):
            raise ValueError('Invalid chunk length')
        chunks.append((kind, data[offset:offset + size]))
        offset += size
    if len(chunks) != 2 or [k for k, _ in chunks] != [0x4E4F534A, 0x004E4942]:
        raise ValueError('Expected one JSON chunk and one embedded BIN chunk')
    doc = json.loads(chunks[0][1])
    if len(doc.get('buffers', [])) != 1 or doc['buffers'][0].get('uri'):
        raise ValueError('Expected one embedded buffer')
    return doc, chunks[1][1]


def image_bytes(doc, binary, index):
    image = doc['images'][index]
    if 'bufferView' in image:
        view = doc['bufferViews'][image['bufferView']]
        start = view.get('byteOffset', 0)
        if view.get('buffer', 0) != 0 or start + view['byteLength'] > len(binary):
            raise ValueError('Invalid image buffer view')
        return binary[start:start + view['byteLength']]
    uri = image.get('uri', '')
    if uri.startswith('data:') and ';base64,' in uri:
        return base64.b64decode(uri.split(',', 1)[1], validate=True)
    raise ValueError('External images are not supported')


def srgb(linear):
    a = np.clip(np.asarray(linear), 0, 1)
    return np.where(a <= .0031308, 12.92*a, 1.055*np.power(a, 1/2.4)-.055)


def linear(s):
    return np.where(s <= .04045, s/12.92, ((s+.055)/1.055)**2.4)


def material_image(doc, binary, index, size):
    material = doc['materials'][index]
    pbr = material.get('pbrMetallicRoughness', {})
    info = pbr.get('baseColorTexture')
    factor = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1]), dtype=float)
    texture = None
    if info:
        if info.get('texCoord', 0) != 0 or 'KHR_texture_transform' in info.get('extensions', {}):
            raise ValueError('Only untransformed TEXCOORD_0 is supported')
        texture = doc['textures'][info['index']]
        if 'source' not in texture or texture.get('extensions'):
            raise ValueError('Compressed or extended texture sources are unsupported')
        with Image.open(io.BytesIO(image_bytes(doc, binary, texture['source']))) as im:
            base = np.array(im.convert('RGBA'), dtype=np.uint8)
        rgb = srgb(linear(base[..., :3].astype(float)/255)*factor[:3])
        base[..., :3] = np.rint(rgb*255).astype(np.uint8)
    else:
        base = np.empty((size, size, 4), dtype=np.uint8)
        base[..., :3] = np.rint(srgb(factor[:3])*255).astype(np.uint8)
        base[..., 3] = 255
    return base, texture, info


def region_mask(args, base):
    h, w = base.shape[:2]
    if args.mask:
        with Image.open(args.mask) as im:
            return np.array(im.convert('L').resize((w, h), Image.Resampling.NEAREST)) >= 128
    if args.polygon:
        points = json.loads(args.polygon)
        if len(points) < 3 or any(len(p) != 2 or not all(0 <= v <= 1 for v in p) for p in points):
            raise ValueError('Polygon requires at least three normalized UV pairs')
        im = Image.new('L', (w, h))
        ImageDraw.Draw(im).polygon([(round(u*(w-1)), round(v*(h-1))) for u, v in points], fill=255)
        return np.asarray(im) > 0
    u, v = map(float, args.seed.split(','))
    if not (0 <= u <= 1 and 0 <= v <= 1):
        raise ValueError('Seed must be normalized u,v')
    x, y = round(u*(w-1)), round(v*(h-1))
    ref = base[y, x, :3].astype(np.int32)
    delta = base[..., :3].astype(np.int32)-ref
    eligible = np.sum(delta*delta, axis=2) <= args.tolerance**2
    labels, _ = ndimage.label(eligible)
    return labels == labels[y, x]


def bake(base, photo_path, mask, args):
    ys, xs = np.nonzero(mask)
    if not len(xs):
        raise ValueError('Selection is empty')
    x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
    selected = mask[y0:y1, x0:x1]
    h, w = selected.shape
    # Padding makes image borders valid selection boundaries too.
    dist = ndimage.distance_transform_edt(np.pad(selected, 1))[1:-1, 1:-1]
    if args.feather:
        opacity = np.clip((dist-1)/args.feather, 0, 1)
        opacity = opacity*opacity*(3-2*opacity)
    else:
        opacity = selected.astype(float)
    with Image.open(photo_path) as im:
        photo = im.convert('RGBA')
    pw, ph = photo.size
    # Cover the selected bounding box while preserving the photo aspect ratio.
    scale = max(w/pw, h/ph)*args.scale
    angle = math.radians(args.rotate)
    c, s = math.cos(angle), math.sin(angle)
    cx, cy = w/2 + args.x*w, h/2 + args.y*h
    affine = (c/scale, s/scale, pw/2-(c*cx+s*cy)/scale,
              -s/scale, c/scale, ph/2-(-s*cx+c*cy)/scale)
    projected = np.array(photo.transform((w, h), Image.Transform.AFFINE, affine,
                         resample=Image.Resampling.BICUBIC, fillcolor=(0, 0, 0, 0))).astype(float)
    a = (opacity * selected * (projected[..., 3]/255) * args.strength)[..., None]
    out = base.copy()
    patch = out[y0:y1, x0:x1, :3]
    patch[:] = np.rint(patch*(1-a)+projected[..., :3]*a).clip(0, 255).astype(np.uint8)
    return out


def write_glb(doc, binary, base, index, texture, info, output, force):
    png = io.BytesIO()
    Image.fromarray(base).save(png, format='PNG')
    image = png.getvalue()
    binary += b'\0' * (-len(binary) % 4)
    start = len(binary)
    binary += image
    views = doc.setdefault('bufferViews', [])
    views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(image)})
    images = doc.setdefault('images', [])
    images.append({'bufferView': len(views)-1, 'mimeType': 'image/png'})
    textures = doc.setdefault('textures', [])
    new_texture = copy.deepcopy(texture) if texture else {}
    new_texture['source'] = len(images)-1
    textures.append(new_texture)
    pbr = doc['materials'][index].setdefault('pbrMetallicRoughness', {})
    new_info = copy.deepcopy(info) if info else {}
    new_info['index'] = len(textures)-1
    pbr['baseColorTexture'] = new_info
    pbr['baseColorFactor'] = [1, 1, 1, pbr.get('baseColorFactor', [1, 1, 1, 1])[3]]
    doc['buffers'][0]['byteLength'] = len(binary)
    encoded = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary += b'\0' * (-len(binary) % 4)
    total = 28 + len(encoded) + len(binary)
    if total > 0xffffffff:
        raise ValueError('Output exceeds GLB size limit')
    with Path(output).open('wb' if force else 'xb') as f:
        f.write(struct.pack('<IIIII', 0x46546C67, 2, total, len(encoded), 0x4E4F534A))
        f.write(encoded)
        f.write(struct.pack('<II', len(binary), 0x004E4942))
        f.write(binary)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--model', required=True)
    p.add_argument('--list-materials', action='store_true')
    p.add_argument('--material', type=int)
    p.add_argument('--photo')
    p.add_argument('--output')
    g = p.add_mutually_exclusive_group()
    g.add_argument('--mask', help='Grayscale UV mask, white selects pixels')
    g.add_argument('--polygon', help='JSON array of normalized UV pairs, top-left origin')
    g.add_argument('--seed', help='Normalized u,v for connected color selection')
    p.add_argument('--tolerance', type=float, default=24, help='RGB distance for seed selection')
    p.add_argument('--feather', type=float, default=32, help='Inward feather in texture pixels')
    p.add_argument('--scale', type=float, default=1)
    p.add_argument('--rotate', type=float, default=0)
    p.add_argument('--x', type=float, default=0, help='Horizontal offset as fraction of selection width')
    p.add_argument('--y', type=float, default=0, help='Vertical offset as fraction of selection height')
    p.add_argument('--strength', type=float, default=1)
    p.add_argument('--blank-size', type=int, default=2048)
    p.add_argument('--force', action='store_true')
    args = p.parse_args()
    try:
        doc, binary = read_glb(args.model)
        mats = doc.get('materials', [])
        if args.list_materials:
            for i, m in enumerate(mats):
                print(i, m.get('name', '(unnamed)'))
            return
        if not args.photo or not args.output or not (args.mask or args.polygon or args.seed):
            p.error('--photo, --output and one of --mask/--polygon/--seed are required')
        if Path(args.output).resolve() == Path(args.model).resolve():
            p.error('Output must differ from source model')
        if args.material is None:
            if len(mats) != 1:
                p.error('Specify --material; use --list-materials to inspect indices')
            args.material = 0
        if not 0 <= args.material < len(mats):
            p.error('Invalid material index')
        if not all(math.isfinite(v) for v in (args.scale, args.feather, args.strength, args.tolerance, args.rotate, args.x, args.y)):
            p.error('Numeric parameters must be finite')
        if args.scale <= 0 or args.feather < 0 or not 0 <= args.strength <= 1 or args.tolerance < 0:
            p.error('Invalid scale, feather, strength or tolerance')
        if not 1 <= args.blank_size <= 4096:
            p.error('--blank-size must be between 1 and 4096')
        primitives = [p for m in doc.get('meshes', []) for p in m.get('primitives', [])
                      if p.get('material') == args.material]
        if not primitives or any('TEXCOORD_0' not in p.get('attributes', {}) for p in primitives):
            p.error('Selected material must be used by primitives with TEXCOORD_0')
        base, texture, info = material_image(doc, binary, args.material, args.blank_size)
        mask = region_mask(args, base)
        result = bake(base, args.photo, mask, args)
        write_glb(doc, binary, result, args.material, texture, info, args.output, args.force)
        print(f'Saved {args.output}; selected {int(mask.sum())} UV pixels')
    except (ValueError, OSError, KeyError, IndexError, TypeError) as e:
        print(f'Error: {e}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
