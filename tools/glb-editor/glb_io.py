import base64
import json
from pathlib import Path
import struct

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
