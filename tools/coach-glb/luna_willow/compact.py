"""Write a GLB with one copy of repeated dense vertex data, without extensions."""
import json
import struct
from pathlib import Path


def save_compact(g, dst):
    # The rigid head parts all need the same weights, joint numbers and
    # stationary morphs. Keep distinct views with their exact lengths so
    # existing readers can load each independently, sharing only file bytes.
    views = g.j['bufferViews']
    data = bytearray()
    packed = []
    for i in sorted(range(len(views)), key=lambda i: -len(g.views[i])):
        blob = g.views[i]
        offset = next((at for other, at in packed if other.startswith(blob)), None)
        if offset is None:
            data.extend(b'\0' * (-len(data) % 4))
            offset = len(data)
            data.extend(blob)
            packed.append((blob, offset))
        views[i].update(byteOffset=offset, byteLength=len(blob))

    data.extend(b'\0' * (-len(data) % 4))
    g.j['buffers'][0]['byteLength'] = len(data)
    metadata = json.dumps(g.j, separators=(',', ':')).encode()
    metadata += b' ' * (-len(metadata) % 4)
    with Path(dst).open('wb') as f:
        f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(metadata) + len(data),
                            len(metadata), 0x4E4F534A))
        f.write(metadata)
        f.write(struct.pack('<I4s', len(data), b'BIN\0'))
        f.write(data)
    # Check the full binary contents of every individual view, including
    # skinning weights, speech deltas and image payloads, upon reloading.
    if type(g)(dst).views != g.views:
        raise ValueError('Packed GLB failed byte-for-byte verification')
