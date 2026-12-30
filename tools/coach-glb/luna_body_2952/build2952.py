"""Run from Yoga2 root with Luna #2958 and Body Lab."""

from pathlib import Path
import numpy as np, sys, hashlib

base = Path("tools/coach-glb").resolve()
sys.path[:0] = [str(base / "luna_hip_2949"), str(base)]
from build import transport, smooth
from weld_seam import Glb, prim, read
from luna_willow.compact import save_compact
from tempfile import TemporaryDirectory

sys.path.insert(0, str(base / "body-lab"))
from measure import Model
from scipy.optimize import brentq


def shoulder(src, dst, ratio, wrist_mm):
    g = Glb(src)
    skin = g.j["skins"][0]
    view = g.j["accessors"][skin["inverseBindMatrices"]]["bufferView"]
    inv = (
        np.frombuffer(g.views[view], "<f")
        .reshape(-1, 4, 4)
        .transpose(0, 2, 1)
        .astype(float)
    )
    world = np.linalg.inv(inv)
    head = 0.16654233634471893
    offset = (world[13, 0, 3] - world[34, 0, 3] - ratio * head) / 2
    print("inward mm", offset * 1000)
    for side, i in [(1, 13), (-1, 34)]:
        node = g.j["nodes"][skin["joints"][i]]
        assert node["name"] in ("LeftArm", "RightArm")
        # Translate the entire chain, keeping limb lengths and orientations.
        stack = [skin["joints"][i]]
        while stack:
            k = stack.pop()
            j = skin["joints"].index(k)
            world[j, 0, 3] -= side * offset
            inv[j] = np.linalg.inv(world[j])
            stack.extend(g.j["nodes"][k].get("children", []))
        node["translation"] = (inv[i - 1] @ world[i])[:3, 3].tolist()
    g.views[view] = inv.transpose(0, 2, 1).astype("<f").tobytes()
    q = prim(g, "Body")
    pos, nor = [q["attributes"][k] for k in ("POSITION", "NORMAL")]
    p = read(g, pos).astype(float) * 1000
    x, y, z = p.T
    a = abs(x)
    # Blend across the clavicle, translate the cap and arm rigidly.
    t = smooth(65, 140, a) * np.maximum(
        smooth(1190, 1238, y), smooth(175, 215, a) * smooth(1030, 1110, y)
    )
    t *= 1 - smooth(1340, 1379, y)
    t *= 1 - smooth(42, 64, z) * smooth(212, 175, a)
    r = p.copy()
    r[:, 0] -= np.sign(x) * offset * 1000 * t
    # Keep the resting hand clear of the hip. Bind Y points outwards after lowering the arm.
    r[:, 1] += wrist_mm * smooth(435, 602, a)
    assert np.all(r[(y <= 1190) & (a < 175)] == p[(y <= 1190) & (a < 175)])
    assert np.all(r[(z >= 65) & (a < 175)] == p[(z >= 65) & (a < 175)])
    n = read(g, nor).copy()
    transport(p, r, read(g, q["indices"]).reshape(-1, 3), n)
    g.set_acc(nor, n)
    out = (r / 1000).astype("<f")
    g.set_acc(pos, out)
    g.j["accessors"][pos].update(min=out.min(0).tolist(), max=out.max(0).tolist())
    save_compact(g, dst)


def bust(src, dst):
    g = Glb(src)
    q = prim(g, "Body")
    pos, nor = [q["attributes"][k] for k in ("POSITION", "NORMAL")]
    p = read(g, pos).astype(float) * 1000
    tri = read(g, q["indices"]).reshape(-1, 3)
    x, y, z = p.T
    a = abs(x)
    # Leave the projected front and back, the tips and the underbust curve in place.
    w = smooth(1113, 1166, y) * smooth(1258, 1188, y) * smooth(235, 175, a)
    w *= smooth(28, 155, a) * (1 - smooth(75, 119, z) * smooth(145, 90, a))
    # Freeze triangles crossing the original underbust sampling plane.
    levels = y[tri]
    assert levels[(levels.min(1) <= 1088) & (levels.max(1) >= 1088)].max() < 1113
    m = Model(src)
    apex = max((m.torso(k) for k in range(1120, 1201, 2)), key=lambda t: t["front"])[
        "level"
    ]

    def moved(d):
        r = p.copy()
        r[:, 0] -= np.sign(x) * d * w
        return r

    def error(d):
        m.tri = moved(d)[tri]
        return m.torso(apex)["girth"] - 900

    d = brentq(error, 0, 19)
    r = moved(d)
    print(apex, d, w.max() * d)
    assert np.array_equal(p[:, 1:], r[:, 1:])
    n = read(g, nor).copy()
    transport(p, r, tri, n)
    g.set_acc(nor, n)
    out = (r / 1000).astype("<f")
    g.set_acc(pos, out)
    g.j["accessors"][pos].update(min=out.min(0).tolist(), max=out.max(0).tolist())
    save_compact(g, dst)


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    assert src.resolve() != dst.resolve()
    assert (
        hashlib.sha256(src.read_bytes()).hexdigest()
        == "37b327dbb109fdc4f1a48ece0d884075d0b199bb55331318a1134ab7c5e2fcbd"
    )
    with TemporaryDirectory() as tmp:
        mid = Path(tmp) / "shoulder.glb"
        # Reproduce the shoulder trial from the approved 1.86 base.
        base186 = Path(tmp) / "b90.glb"
        shoulder(src, mid, 1.86, 2.4)
        bust(mid, base186)
        shoulder(base186, dst, 1.90, 0.0)
