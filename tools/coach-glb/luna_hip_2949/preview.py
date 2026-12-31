"""Independent hip-spacing experiment. Preserve every point and every joint below the hip."""

from pathlib import Path
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb
from luna_willow.compact import save_compact


def preview(src, dst):
    if src.resolve() == dst.resolve():
        raise ValueError("Choose a separate preview file")
    g = Glb(src)
    skin = g.j["skins"][0]
    acc = g.j["accessors"][skin["inverseBindMatrices"]]
    view = acc["bufferView"]
    inv = (
        np.frombuffer(g.views[view], "<f")
        .reshape(-1, 4, 4)
        .transpose(0, 2, 1)
        .astype(float)
        .copy()
    )
    world = np.linalg.inv(inv)
    nodes = [g.j["nodes"][k] for k in skin["joints"]]
    mid = (world[1, 0, 3] + world[5, 0, 3]) / 2
    for side, i in [(1, 1), (-1, 5)]:
        assert nodes[i]["name"].endswith("UpLeg") and nodes[i + 1]["name"].endswith(
            "Leg"
        )
        # 168 mm between centres in the scaled standing scene.
        world[i, 0, 3] = mid + side * 0.084 / 1.043
        nodes[i]["translation"] = (inv[0] @ world[i])[:3, 3].tolist()
        inv[i] = np.linalg.inv(world[i])
        nodes[i + 1]["translation"] = (inv[i] @ world[i + 1])[:3, 3].tolist()
    g.views[view] = inv.transpose(0, 2, 1).astype("<f").tobytes()
    save_compact(g, dst)


if __name__ == "__main__":
    preview(*map(Path, sys.argv[1:]))
