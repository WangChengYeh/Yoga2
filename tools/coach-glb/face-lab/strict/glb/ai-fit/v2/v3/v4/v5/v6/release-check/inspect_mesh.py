import sys
from pathlib import Path
import numpy as np
from weld_seam import Glb, read
from luna_mouth import parts, points, IDLE

B = Path("public/models/luna-v2.glb")
for path in (
    B,
    Path(sys.argv[1])
    if len(sys.argv) > 1
    else Path(__file__).with_name("candidate.glb"),
):
    g = Glb(path)
    if path == B:
        old = g
    for k, (n, p) in enumerate(parts(g)):
        a = points(g, p, IDLE) * 1000
        if k < 2 or k in [9, 15, 16, 20]:
            print(k, n, "bbox", a.min(0).round(3), a.max(0).round(3))
            if k == 0:
                o = points(old, p, IDLE) * 1000
                print("body <1302 mm", abs(a[o[:, 1] < 1302] - o[o[:, 1] < 1302]).max())
            t = read(g, p["indices"]).reshape(-1, 3)
            for state in [IDLE, (0, 0)]:

                def cross(g):
                    a, b, c = points(g, p, state)[t].transpose(1, 0, 2) * 1000
                    return np.cross(b - a, c - a)

                x, y = map(cross, [old, g])
                rev = (x * y).sum(1) < 0
                if rev.any():
                    print(
                        "flips",
                        state,
                        rev.sum(),
                        np.percentile(np.linalg.norm(x[rev], axis=1), [0, 50, 100]),
                        np.percentile(np.linalg.norm(y[rev], axis=1), [0, 50, 100]),
                    )
                    print(
                        "sample",
                        points(old, p, state)[t[rev][0]] * 1000,
                        points(g, p, state)[t[rev][0]] * 1000,
                    )
