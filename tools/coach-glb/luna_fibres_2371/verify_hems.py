"""Run #2179's radial sampler with double-precision plane intersections."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luna_mei_2179 import check_cuffs

if __name__ == "__main__":
    ring = check_cuffs.ring

    def precise(p, uv, faces, y, side):
        return ring(p.astype(float), uv, faces, y, side)

    check_cuffs.ring = precise
    for path in sys.argv[1:]:
        print(path)
        check_cuffs.check(path)
