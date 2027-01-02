"""Check #3088's byte boundaries independently of the rebuild, and compare sections."""
import hashlib
import json
from pathlib import Path
import struct
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import Model


def verify(before, after):
    src = before.read_bytes()
    dst = bytearray(after.read_bytes())
    assert hashlib.sha256(src).hexdigest() == "886f5e1f4d6e521ef0d8bf11b42153716f24603e72b7d0e00803176284022d55"
    length = struct.unpack_from("<I", src, 12)[0]
    doc = json.loads(src[20:20+length])
    for primitive, key, count in [(0, "POSITION", 152), (15, "NORMAL", 83)]:
        item = doc["meshes"][0]["primitives"][primitive]
        attr = doc["accessors"][item["attributes"][key]]
        offset = 28 + length + doc["bufferViews"][attr["bufferView"]].get("byteOffset", 0) + attr.get("byteOffset", 0)
        def values(b):
            return np.frombuffer(b, "<f4", attr["count"] * 3, offset).reshape(-1, 3)
        a, b = values(src), values(dst)
        moved = np.any(a != b, axis=1)
        assert moved.sum() == count and np.isfinite(b).all()
        if key == "POSITION":
            assert np.max(np.linalg.norm(a-b, axis=1)) < .006
            assert np.all((a[moved,1] > .62) & (a[moved,1] < .82))
            assert np.max(np.abs(a[moved,0])) < .13
        else:
            assert np.allclose(np.linalg.norm(b[moved], axis=1), 1, atol=1e-6)
        b[:] = a
    # All remaining bytes including the seven mouth targets must match exactly.
    assert dst == src
    for f in (before, after):
        model = Model(f)
        values_mm = [model.torso(h)["girth"] for h in (1152, 1020, 830)]
        print(f.name, values_mm)
        assert np.round(values_mm).tolist() == [899, 625, 900]


if __name__ == '__main__':
    verify(*map(Path, sys.argv[1:]))
