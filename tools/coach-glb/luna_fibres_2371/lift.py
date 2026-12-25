"""Round the underside of the chin while keeping the new width."""

from pathlib import Path
from hashlib import sha256
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_cheek_2230"))
from finish import Glb, save_compact, transport, ramp
from weld_seam import weld


def lift(p):
    x, y, z = p.T
    u = abs(x - 2.9)
    dy = (
        (0.20 + 0.24 * ramp(1, 13, u))
        * ramp(34, 18, u)
        * ramp(1374, 1385, y)
        * ramp(1411, 1394, y)
        * ramp(24, 47, z)
        * ramp(85, 68, z)
    )
    return np.column_stack((np.zeros_like(x), dy, np.zeros_like(x)))


def main(src, dst):
    assert (
        sha256(src.read_bytes()).hexdigest()
        == "165045151d6821ca5d5084da97968bcde77674b07f449ee4646be9621c45974c"
    )
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    for i in (0, 1, 15):
        transport(g, parts[i], lift, False)
    if weld(g) != (229, 0):
        raise ValueError("The jaw seam must match in every pose")
    parts.append(patch)
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
