"""Non-destructive Pageant + Fitness shape trial for the #2933 Luna."""

from pathlib import Path
import sys
import hashlib
import numpy as np
from measure import Glb, read, parts, points
from weld_seam import write_dense
from luna_willow.compact import save_compact

SOURCE = "ea26e3fe3707034e9ae28d7962efea03ab096acc796b7a1e62bd627debbfadea"


def ease(a, b, t):
    u = np.clip((t - a) / (b - a), 0.0, 1.0)
    return u * u * (3 - 2 * u)


def warp(q):
    x, y, z = q.T
    p = q.copy()
    # Taper towards underarm and neckline, leave back and lower ribs alone.
    chest = (
        ease(1072, 1148, y)
        * ease(1253, 1178, y)
        * ease(184, 125, abs(x))
        * ease(-52, 96, z)
    )
    p[:, 0] -= 0.0215 * x * chest
    p[:, 2] -= 7.0 * chest
    # Keep the shin ridge, ankle and knee. Taper from the fuller rear belly.
    cx = np.sign(x) * 105.0
    w = ease(130, 306, y) * ease(440, 355, y)
    p[:, 0] -= 0.062 * (x - cx) * w
    p[:, 2] -= 0.067 * (z + 37) * w
    return p


def build(src, dest):
    if hashlib.sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Expected the v0.20.140 GLB")
    if dest.exists():
        raise FileExistsError(dest)
    g = Glb(src)
    body = next(p for n, p in parts(g) if n == "Body")
    a = body["attributes"]
    xyz = read(g, a["POSITION"]).astype(float) * 1000
    n = read(g, a["NORMAL"]).astype(float)
    q = warp(xyz)
    # Store the inverse-transpose transport without rebuilding split normals.
    J = np.stack(
        [(warp(xyz + h) - warp(xyz - h)) / 0.02 for h in np.eye(3) * 0.01], axis=1
    )
    assert np.linalg.det(J).min() > 0.8
    idx = np.any(q != xyz, axis=1)
    nn = np.linalg.solve(J[idx], n[idx, :, None])[:, :, 0]
    n[idx] = nn / np.linalg.norm(nn, axis=1)[:, None]
    for attr, value in [("POSITION", q / 1000), ("NORMAL", n)]:
        write_dense(g, a[attr], value.astype("f"))
    save_compact(g, dest)
    before, after = Glb(src), Glb(dest)
    for key in ("skins", "nodes", "materials", "images", "textures", "animations"):
        assert before.j.get(key) == after.j.get(key)
    for im in before.j["images"]:
        v = im["bufferView"]
        assert before.views[v] == after.views[v]
    for (name, p), (other, r) in zip(parts(before), parts(after), strict=True):
        assert name == other
        for attr, i in p["attributes"].items():
            if name == "Body" and attr in ("POSITION", "NORMAL"):
                continue
            assert np.array_equal(read(before, i), read(after, r["attributes"][attr]))
        for t, s in zip(p["targets"], r["targets"], strict=True):
            for k, i in t.items():
                assert np.array_equal(read(before, i), read(after, s[k]))
        assert np.array_equal(read(before, p["indices"]), read(after, r["indices"]))
        if name != "Body":
            continue
        assert np.array_equal(points(before, p)[~idx], points(after, r)[~idx])
        faces = read(before, p["indices"]).reshape(-1, 3)

        def cross(v):
            a, b, c = v[faces].transpose(1, 0, 2)
            return np.cross(b - a, c - a)

        normal = cross(points(before, p))
        candidate = cross(points(after, r))
        assert not np.any(
            (np.linalg.norm(normal, axis=1) > 1e-12)
            & ((normal * candidate).sum(1) <= 0)
        )
    print(
        "Moved vertices", idx.sum(), "max mm", np.max(np.linalg.norm(q - xyz, axis=1))
    )
    print(hashlib.sha256(dest.read_bytes()).hexdigest())


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
