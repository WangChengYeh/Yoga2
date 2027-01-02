#!/usr/bin/env python3
"""Automatically repair skin texture UV rims and padding in an embedded GLB."""
import argparse
import io
import json
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from glb_io import read_glb, image_bytes


DTYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def accessor(doc, binary, index):
    a = doc['accessors'][index]
    if 'sparse' in a or 'bufferView' not in a:
        raise ValueError('Sparse or missing accessor data is unsupported')
    v = doc['bufferViews'][a['bufferView']]
    if v.get('buffer', 0) != 0 or v.get('extensions'):
        raise ValueError('Compressed or external buffer views are unsupported')
    dtype = np.dtype(DTYPES[a['componentType']])
    count, components = a['count'], COMPONENTS[a['type']]
    stride = v.get('byteStride', components*dtype.itemsize)
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    end = start + (count-1)*stride + components*dtype.itemsize if count else start
    if stride < components*dtype.itemsize or end > v.get('byteOffset', 0)+v['byteLength'] or end > len(binary):
        raise ValueError('Invalid accessor bounds')
    result = np.ndarray((count, components), dtype=dtype, buffer=binary,
                        offset=start, strides=(stride, dtype.itemsize)).copy()
    if a.get('normalized') and dtype.kind == 'u':
        result = result.astype(float)/np.iinfo(dtype).max
    return result


def uv_mask(doc, binary, material, width, height):
    image = Image.new('L', (width, height), 0)
    draw = ImageDraw.Draw(image)
    count = 0
    for mesh in doc.get('meshes', []):
        for p in mesh['primitives']:
            if p.get('material') != material:
                continue
            if p.get('mode', 4) != 4 or p.get('extensions', {}).get('KHR_draco_mesh_compression'):
                raise ValueError('Only uncompressed triangle primitives are supported')
            if 'TEXCOORD_0' not in p['attributes']:
                raise ValueError('Material has a primitive without TEXCOORD_0')
            uv = accessor(doc, binary, p['attributes']['TEXCOORD_0']).astype(float)
            if not np.isfinite(uv).all() or np.any(uv < 0) or np.any(uv > 1):
                raise ValueError('UV coordinates must be finite and within 0..1')
            indices = (accessor(doc, binary, p['indices']).reshape(-1).astype(int)
                       if 'indices' in p else np.arange(len(uv)))
            if len(indices) % 3 or np.any(indices >= len(uv)) or np.any(indices < 0):
                raise ValueError('Invalid triangle indices')
            points = uv * [width-1, height-1]
            for tri in indices.reshape(-1, 3):
                draw.polygon([tuple(x) for x in points[tri]], fill=255)
            count += len(indices)//3
    if not count:
        raise ValueError('Material has no triangles')
    return np.asarray(image) > 0


def repair(pixels, mask, rim, pad):
    if not mask.any():
        raise ValueError('Empty UV coverage')
    out = pixels.copy()
    if rim:
        # Pad the mask so atlas borders are treated as island boundaries.
        depth = ndimage.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]
        core = mask & (depth > rim)
        edge = mask & ~core
        if core.any() and edge.any():
            labels, _ = ndimage.label(mask)
            near = ndimage.distance_transform_edt(~core, return_distances=False, return_indices=True)
            yy, xx = near
            take = edge & (labels[yy, xx] == labels)
            out[take, :3] = pixels[yy[take], xx[take], :3]
            del near, yy, xx, labels, take
        del depth, core, edge
    if pad:
        distance, near = ndimage.distance_transform_edt(~mask, return_indices=True)
        take = (~mask) & (distance <= pad)
        yy, xx = near
        out[take] = out[yy[take], xx[take]]
    return out


def append_texture(doc, binary, material, pixels, texture):
    png = io.BytesIO()
    Image.fromarray(pixels).save(png, format='PNG')
    binary += b'\0' * (-len(binary) % 4)
    start = len(binary)
    payload = png.getvalue()
    binary += payload
    views = doc.setdefault('bufferViews', [])
    views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(payload)})
    images = doc.setdefault('images', [])
    images.append({'bufferView': len(views)-1, 'mimeType': 'image/png'})
    textures = doc.setdefault('textures', [])
    textures.append({**texture, 'source': len(images)-1})
    doc['materials'][material]['pbrMetallicRoughness']['baseColorTexture']['index'] = len(textures)-1
    return binary


def save(doc, binary, destination, force):
    doc['buffers'][0]['byteLength'] = len(binary)
    encoded = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary += b'\0' * (-len(binary) % 4)
    total = 28 + len(encoded) + len(binary)
    if total > 0xffffffff:
        raise ValueError('GLB exceeds size limit')
    with Path(destination).open('wb' if force else 'xb') as f:
        f.write(struct.pack('<IIIII', 0x46546C67, 2, total, len(encoded), 0x4E4F534A))
        f.write(encoded)
        f.write(struct.pack('<II', len(binary), 0x004E4942))
        f.write(binary)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('input')
    p.add_argument('output')
    p.add_argument('--materials', help='Comma-separated material indices; default selects skin names, then eligible opaque textures')
    p.add_argument('--rim', type=int, default=2, help='Inner rim width in texture pixels')
    p.add_argument('--pad', type=int, default=12, help='Outer padding width in texture pixels')
    p.add_argument('--force', action='store_true')
    args = p.parse_args()
    try:
        if Path(args.input).resolve() == Path(args.output).resolve():
            raise ValueError('Input and output must differ')
        if not 0 <= args.rim <= 32 or not 0 <= args.pad <= 128:
            raise ValueError('Rim must be 0..32 and pad 0..128')
        doc, binary = read_glb(args.input)
        mats = doc.get('materials', [])
        if args.materials:
            indices = list(dict.fromkeys(int(i) for i in args.materials.split(',')))
        else:
            names = {'body', 'head', 'skin', 'face'}
            used = {p.get('material') for mesh in doc.get('meshes', []) for p in mesh['primitives']
                    if 'TEXCOORD_0' in p.get('attributes', {})}
            indices = [i for i, m in enumerate(mats) if i in used and m.get('name', '').strip().lower() in names]
            if not indices:
                indices = [i for i, m in enumerate(mats) if i in used
                           and m.get('alphaMode', 'OPAQUE') == 'OPAQUE'
                           and m.get('pbrMetallicRoughness', {}).get('baseColorTexture')]
        if not indices or any(i < 0 or i >= len(mats) for i in indices):
            raise ValueError('No eligible textured UV materials; specify valid --materials indices')
        report = []
        for index in indices:
            info = mats[index].get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if not info or info.get('texCoord', 0) != 0 or info.get('extensions'):
                raise ValueError(f'Material {index} requires an untransformed base-color TEXCOORD_0 texture')
            texture = doc['textures'][info['index']]
            if 'source' not in texture or texture.get('extensions'):
                raise ValueError(f'Material {index} uses an unsupported texture')
            with Image.open(io.BytesIO(image_bytes(doc, binary, texture['source']))) as im:
                pixels = np.array(im.convert('RGBA'))
            h, w = pixels.shape[:2]
            if w*h > 20000000:
                raise ValueError('Texture exceeds 20 million pixels')
            mask = uv_mask(doc, binary, index, w, h)
            result = repair(pixels, mask, args.rim, args.pad)
            changed = int(np.any(result != pixels, axis=2).sum())
            binary = append_texture(doc, binary, index, result, texture)
            report.append({'material': index, 'name': mats[index].get('name'), 'changedPixels': changed})
        save(doc, binary, args.output, args.force)
        print(json.dumps({'output': args.output, 'materials': report}, ensure_ascii=False))
    except (ValueError, OSError, KeyError, IndexError, TypeError) as e:
        print(f'Error: {e}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
