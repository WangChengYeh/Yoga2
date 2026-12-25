"""Compare generated Luna with the face PR. Coordinates here are mm."""

from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import numpy as np
import jpeglib
from finish_luna import Glb, read, _CHARTS, calf


def sections(g):
    part = g.j["meshes"][0]["primitives"][0]
    p = 1000 * read(g, part["attributes"]["POSITION"]).astype(float)
    tri = read(g, part["indices"]).reshape(-1, 3)
    a, b = p[tri.ravel()], p[np.roll(tri, -1, axis=1).ravel()]

    def width(h):
        on = (a[:, 1] < h) != (b[:, 1] < h)
        t = (h - a[on, 1]) / (b[on, 1] - a[on, 1])
        x = a[on, 0] + (b[on, 0] - a[on, 0]) * t
        return [[v.min(), v.max()] for v in [abs(x[x < 0]), x[x > 0]]]

    ends = np.array([width(h) for h in (110, 330, 450)])
    center = ends.mean(2)
    ref = center[0] + (center[2] - center[0]) * (330 - 110) / (450 - 110)
    print(
        "330 mm: lateral deviation from the line at 110/450 on both sides", np.round(center[1] - ref, 3)
    )
    return center[1] - ref


def texture(a, b):
    with TemporaryDirectory() as td:
        for i, img in enumerate(a.j["images"]):
            v = img["bufferView"]
            if i > 1:
                assert a.views[v] == b.views[v]
                continue
            pair = []
            for j, m in enumerate([a, b]):
                path = Path(td) / f"{i}-{j}.jpg"
                path.write_bytes(m.views[v])
                pair.append(jpeglib.read_dct(str(path)))
            x, y = pair
            assert np.array_equal(x.qt, y.qt)
            mask = np.zeros(x.Y.shape[:2], dtype=bool)
            for u0, u1, v0, v1 in _CHARTS:
                mask[v0 // 8 : (v1 + 7) // 8, u0 // 8 : (u1 + 7) // 8] = True
            if i == 1:
                l = np.asarray(a.image(1).convert("L"))
                mask = l.reshape(512, 8, 512, 8).max((1, 3)) < 97
            for plane in ["Y", "Cb", "Cr"]:
                changed = (getattr(x, plane) != getattr(y, plane)).any((2, 3))
                if i == 1 and plane != "Y":
                    assert not changed.any()
                else:
                    assert not changed[~mask].any()
                print("Body" if i == 0 else "Head", plane, changed.sum(), "changed coefficient blocks")


def check(src, dst):
    a, b = Glb(src), Glb(dst)
    for k in ["meshes", "skins", "nodes", "animations", "materials", "images", "textures"]:
        assert a.j.get(k) == b.j.get(k), k
    body = a.j["meshes"][0]["primitives"][0]
    pos, norm = (body["attributes"][s] for s in ("POSITION", "NORMAL"))
    assert len(a.j["accessors"]) == len(b.j["accessors"])
    for i in range(len(a.j["accessors"])):
        if i not in [pos, norm]:
            assert np.array_equal(read(a, i), read(b, i)), i
    p, q = [1000 * read(m, pos).astype(float) for m in (a, b)]
    assert np.max(abs(q - p - calf(p))) < 0.00003
    mask = (p[:, 1] <= 120) | (p[:, 1] >= 445)
    assert np.array_equal(p[mask], q[mask])
    assert np.array_equal(read(a, norm)[mask], read(b, norm)[mask])
    tri = read(a, body["indices"]).reshape(-1, 3)
    tri = tri[(~mask[tri]).any(1)]

    def area(v):
        u, w, r = v[tri].transpose(1, 0, 2)
        return np.cross(w - u, r - u)

    x, y = area(p), area(q)
    ok = (x * x).sum(1) > 1e-14
    ratio = (x[ok] * y[ok]).sum(1) / (x[ok] * x[ok]).sum(1)
    print("Minimum signed projected area ratio", round(ratio.min(), 4))
    assert (ratio > 0).all()
    print("All other vertex data, skeleton, expressions, geometry above knee and below ankle unchanged")
    assert np.all(abs(sections(a)) > abs(sections(b)))
    texture(a, b)


if __name__ == "__main__":
    check(*map(Path, sys.argv[1:]))
