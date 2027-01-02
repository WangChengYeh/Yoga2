import io
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

SCRIPT = Path(__file__).resolve().parents[1] / 'photo-to-glb.py'


def fixture():
    image = io.BytesIO()
    Image.new('RGB', (32, 32), (180, 140, 120)).save(image, 'PNG')
    positions = struct.pack('<12f', -1,-1,0, 1,-1,0, 1,1,0, -1,1,0)
    uv = struct.pack('<8f', 0,1, 1,1, 1,0, 0,0)
    idx = struct.pack('<6H', 0,1,2,0,2,3)
    binary = bytearray()
    views = []
    for data in (positions, uv, idx, image.getvalue()):
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary.extend(data)
        binary.extend(b'\0' * (-len(binary) % 4))
    doc = {
        'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0}], 'meshes': [{'primitives': [
            {'attributes': {'POSITION': 0, 'TEXCOORD_0': 1}, 'indices': 2, 'material': 0}]}],
        'buffers': [{'byteLength': len(binary)}], 'bufferViews': views,
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': 4, 'type': 'VEC3', 'min': [-1,-1,0], 'max': [1,1,0]},
            {'bufferView': 1, 'componentType': 5126, 'count': 4, 'type': 'VEC2'},
            {'bufferView': 2, 'componentType': 5123, 'count': 6, 'type': 'SCALAR'}],
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}] * 2,
        'textures': [{'source': 0}], 'images': [{'bufferView': 3, 'mimeType': 'image/png'}]}
    encoded = json.dumps(doc).encode()
    encoded += b' ' * (-len(encoded) % 4)
    return (struct.pack('<IIIII', 0x46546C67, 2, 28+len(encoded)+len(binary), len(encoded), 0x4E4F534A)
            + encoded + struct.pack('<II', len(binary), 0x004E4942) + binary)


def unpack(data):
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20+size]), data[28+size:]


def texture(doc, binary, material):
    index = doc['materials'][material]['pbrMetallicRoughness']['baseColorTexture']['index']
    image = doc['images'][doc['textures'][index]['source']]
    view = doc['bufferViews'][image['bufferView']]
    start = view.get('byteOffset', 0)
    return np.array(Image.open(io.BytesIO(binary[start:start+view['byteLength']])).convert('RGBA'))


class PhotoCLI(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        self.model = self.dir/'input.glb'
        self.model.write_bytes(fixture())
        self.photo = self.dir/'photo.png'
        Image.new('RGB', (16, 16), (40, 120, 210)).save(self.photo)
        self.output = self.dir/'output.glb'

    def run_cli(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), '--model', str(self.model),
                               '--material', '0', '--photo', str(self.photo), '--output',
                               str(self.output), *args], capture_output=True, text=True)

    def test_polygon_feather_and_preservation(self):
        r = self.run_cli('--polygon', '[[.2,.2],[.8,.2],[.8,.8],[.2,.8]]'.replace('[.', '[0.').replace(',.', ',0.'), '--feather', '3')
        self.assertEqual(r.returncode, 0, r.stderr)
        old, oldbin = unpack(self.model.read_bytes())
        new, newbin = unpack(self.output.read_bytes())
        self.assertEqual(old['meshes'], new['meshes'])
        self.assertEqual(old['accessors'], new['accessors'])
        for v in old['bufferViews']:
            a = v['byteOffset']; b = a+v['byteLength']
            self.assertEqual(oldbin[a:b], newbin[a:b])
        painted = texture(new, newbin, 0)
        self.assertEqual(tuple(painted[0, 0, :3]), (180,140,120))
        self.assertEqual(tuple(painted[16, 16, :3]), (40,120,210))
        np.testing.assert_array_equal(texture(new, newbin, 1), texture(old, oldbin, 1))
        self.assertNotEqual(tuple(painted[6, 6, :3]), (40,120,210))

    def test_seed_and_no_overwrite(self):
        r = self.run_cli('--seed', '0.5,0.5', '--feather', '0')
        self.assertEqual(r.returncode, 0, r.stderr)
        saved = self.output.read_bytes()
        self.assertNotEqual(self.run_cli('--seed', '0.5,0.5').returncode, 0)
        self.assertEqual(saved, self.output.read_bytes())

    def test_mask_and_invalid_region(self):
        mask = self.dir/'mask.png'
        im = Image.new('L', (32, 32), 0)
        im.paste(255, (8,8,24,24))
        im.save(mask)
        r = self.run_cli('--mask', str(mask), '--feather', '0')
        self.assertEqual(r.returncode, 0, r.stderr)
        doc, binary = unpack(self.output.read_bytes())
        out = texture(doc, binary, 0)
        self.assertEqual(tuple(out[8,8,:3]), (40,120,210))
        self.assertEqual(tuple(out[7,8,:3]), (180,140,120))
        self.assertNotEqual(self.run_cli('--seed', '2,0').returncode, 0)


if __name__ == '__main__':
    unittest.main()
