"""Ease the transition from the lower cheek to the jaw at closed lips."""

from pathlib import Path
from hashlib import sha256
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_cheek_2230"))
from finish import Glb, save_compact, transport, ramp


def ease(p):
    x, y, z = p.T
    radius = abs(x - 2.9)
    w = ramp(47, 57, radius) * ramp(66, 61, radius) * ramp(39, 49, z)
    dz = -0.34 * w * ramp(1419, 1427, y) * ramp(1434, 1427, y)
    return np.column_stack((np.zeros_like(x), np.zeros_like(x), dz))


def main(src, dst):
    assert (
        sha256(src.read_bytes()).hexdigest()
        == "44ac1edfde93574f1b492736479034daec4867472bf9be2d8d5d0a2cdbbd98b6"
    )
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    for part in (parts[0], parts[1], parts[15]):
        transport(g, part, ease, False)
    parts.append(patch)
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
