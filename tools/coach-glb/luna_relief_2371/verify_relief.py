"""Check preservation in eight expressions and sample both cheek sections."""

import sys
from pathlib import Path
from hashlib import sha256

import numpy as np

from shape import Glb, MID, SOURCE, read
from depth import X, row
from verify import fixed_data, check_geometry, check_seam, require


def report(g, verify=False):
    parts = g.j["meshes"][0]["primitives"]

    def triangles(p):
        xyz = read(g, p["attributes"]["POSITION"]).astype(float) * 1000 - [MID, 0, 0]
        return xyz[read(g, p["indices"]).reshape(-1, 3)]

    tri = np.concatenate([triangles(parts[i]) for i in (0, 1, 15)])
    for y in [1395, 1400, 1410, 1418, 1426, 1433, 1450, 1465]:
        profile, _ = row(tri, y)
        if y < 1433:
            # Visible jaw width in depth, exclude the neck and back.
            on = X[profile > 35]
            print(y, "front skin span (z > 35 mm)", np.ptp(on))
            continue
        left, right = profile[::-1], profile
        inside = (X >= 30) & (X <= 55)
        print(y, "max abs(L-R), 30-55 mm: %.3f mm" % abs(left[inside] - right[inside]).max())
        for side in [left, right]:
            print(
                "  " + ", ".join("%.3f" % k for k in side[inside][::10]),
                "largest step: %.3f mm" % np.diff(side[inside]).max(),
            )
        if verify:
            require(
                np.isfinite(profile[inside]).all() and abs(left[inside] - right[inside]).max() < 0.5,
                "cheek asymmetry",
            )
            for side in (left, right):
                require(np.diff(side[inside]).max() < 0, "reverse slope")


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    require(sha256(src.read_bytes()).hexdigest() == SOURCE, "expected #2377")
    before, after = Glb(src), Glb(dst)
    parts = before.j["meshes"][0]["primitives"]
    fixed_data(before, after, parts)
    check_seam(before, after, parts)
    check_geometry(before, after, parts)
    allowed = {parts[i]["attributes"][k] for i in (0, 1, 15) for k in ("POSITION", "NORMAL")}
    for i in range(len(before.j["accessors"])):
        if i not in allowed:
            require(np.array_equal(read(before, i), read(after, i)), f"accessor {i} changed")
    for im in before.j["images"]:
        key = im["bufferView"]
        require(before.views[key] == after.views[key], "changed image")
    report(before)
    report(after, verify=True)
