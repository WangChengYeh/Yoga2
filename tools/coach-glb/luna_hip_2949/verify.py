"""Verify invariants not covered by the fixed-topology comparison in same_but."""

from pathlib import Path
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, prim, read, open_edge


def verify(src, dst):
    a, b = Glb(src), Glb(dst)
    for key in ("nodes", "skins", "meshes", "materials", "images", "textures"):
        assert a.j[key] == b.j[key], key
    body = prim(a, "Body")
    attrs = body["attributes"]
    allowed = {
        a.j["accessors"][i]["bufferView"] for i in [*attrs.values(), body["indices"]]
    }
    allowed.add(a.j["images"][0]["bufferView"])
    assert len(a.views) == len(b.views)
    assert all(
        x == y for i, (x, y) in enumerate(zip(a.views, b.views)) if i not in allowed
    )
    pa, ea = open_edge(a, body)
    pb, eb = open_edge(b, body)
    assert np.array_equal(pa[ea], pb[eb])
    assert len(pb) >= len(pa)
    mask = (pa[:, 1] > 1.0) & (abs(pa[:, 0]) < 0.6)
    for i in attrs.values():
        x, y = read(a, i), read(b, i)
        assert len(y) == len(pb) and np.isfinite(y).all()
        assert np.array_equal(x[mask], y[: len(x)][mask])
    for target in body["targets"]:
        for i in target.values():
            x, y = read(a, i), read(b, i)
            assert np.array_equal(x, y[: len(x)]) and not y[len(x) :].any()
            assert np.array_equal(pa[x.any(1)], pb[: len(x)][x.any(1)])
    f = read(b, body["indices"]).reshape(-1, 3)
    assert f.max() < len(pb) and f.size == read(a, body["indices"]).size
    assert len(np.unique(f)) == len(pb)
    j, w = read(b, attrs["JOINTS_0"]), read(b, attrs["WEIGHTS_0"])
    assert (
        j.max() < len(b.j["skins"][0]["joints"])
        and w.min() >= 0
        and np.allclose(w.sum(1), 1, atol=1e-5)
    )
    for sign, toe in [(1, 4), (-1, 8)]:
        take = (pb[:, 0] * sign > 0) & (pb[:, 1] < 0.09) & (pb[:, 2] > 0.112)
        assert take.any() and (w * (j == toe)).sum(1)[take].min() > 0.999
    print(
        "Body vertices",
        len(pa),
        len(pb),
        "triangles",
        len(f),
        "boundary copies",
        len(eb),
        "unchanged. Rig, head, upper torso, morph displacements and all other views verified.",
    )


if __name__ == "__main__":
    verify(*map(Path, sys.argv[1:]))
