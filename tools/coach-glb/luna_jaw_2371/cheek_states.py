"""Luna #2371. Compare both sides in the app's six mouth states and the full smile."""

from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_cheek_2230"))
from depth import X, row
from finish import Glb, read


def report(path):
    mesh = Glb(path)
    head = mesh.j["meshes"][0]
    if head["extras"]["targetNames"] != ["mouthOpen", "mouthClosed"]:
        raise ValueError("Expected Luna's two mouth targets")
    points, triangles = [], []
    offset = 0
    for index, name in ((1, "Head"), (15, "Head"), (20, "LipPatch")):
        part = head["primitives"][index]
        if mesh.j["materials"][part["material"]]["name"] != name:
            raise ValueError(f"Expected {name} at {index}")
        layers = [part["attributes"], *part["targets"]]
        xyz = np.stack([read(mesh, a["POSITION"]) for a in layers]).astype(float) * 1000
        xyz[0, :, 0] -= 2.9  # mm, same centre as face_depth.py
        triangles.append(read(mesh, part["indices"]).reshape(-1, 3).astype(int) + offset)
        offset += xyz.shape[1]
        points.append(xyz)
    rest, opening, closure = np.concatenate(points, axis=1)
    indices = np.concatenate(triangles)
    print(path, "max |left-right| mm, every 0.5 mm")
    print("open closed     nose      lip    mouth   mouth (40-55)")
    # Rest, speech samples from src/coach/watch/mouth.js, unweighted smile.
    for a, b in ((0, 1), (0, .8), (.2, .75), (.4, .7), (.6, .65), (.8, .6), (0, 0)):
        surface = (rest + a * opening + b * closure)[indices]
        values = []
        for y in (1465, 1450, 1433):
            z, _ = row(surface, y)
            gap = np.abs(z - z[::-1])
            for start in ((30, 40) if y == 1433 else (30,)):
                section = gap[(X >= start) & (X <= 55)]
                if not np.isfinite(section).all():
                    raise ValueError(f"Missing cheek at {y} mm")
                values.append(section.max())
        print(f"{a:4.1f} {b:6.2f}", *(f"{v:8.3f}" for v in values))


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        report(Path(filename))
