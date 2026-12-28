"""Run from Yoga2 f79daef46 with PYTHONPATH=tools/coach-glb."""

from pathlib import Path
import numpy as np, hashlib
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact

src = Path("public/models/luna-v2.glb")
assert (
    hashlib.sha256(src.read_bytes()).hexdigest()
    == "4c93d3719ba8ad28f5e79324b094a9349a158e11b7487233cc0a26ecd6dd3096"
)
out = Path(__file__).with_name("Luna-1618.glb")
g = Glb(src)


def s(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(P):
    x, y, z = P.T
    px = 450 + 3000 * x
    py = 3000 * (1.75 - y)
    dx = px - 455
    d = dx - 4 * (1 - s(160, 220, abs(dx)))
    a = abs(d)
    v = (
        py
        - 51.1 * (1 - s(530, 692, py))
        - 19.6 * (1 - s(692, 897, py))
        - 12.1 * s(692, 897, py)
        + 55.1 * s(911, 1090, py)
    )
    eye = np.interp(a, [0, 52.5, 152, 224, 256, 280], [0, 47, 149, 199.36, 240, 249.2])
    wt = s(550, 732, py) * (1 - s(764, 875, py)) * (1 - s(256, 280, a))
    u = (a * 0.8905 + (eye - a * 0.89) * wt) * np.sign(d)
    # Blend continuously into unchanged torso, excluding shoulders.
    f = s(1.302, 1.383, y) * (1 - s(0.097, 0.139, abs(x)))
    return P + np.column_stack(((u - 3000 * x) * f / 3000, (py - v) * f / 3000, x * 0))


def normals(P, N):
    J = np.stack(
        [(warp(P + h) - warp(P - h)) / 0.00002 for h in np.eye(3) * 0.00001], axis=1
    )
    assert np.linalg.det(J).min() > 0
    T = np.linalg.solve(J, N[:, :, None])[:, :, 0]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    T[P[:, 1] <= 1.302] = N[P[:, 1] <= 1.302]
    return T


old = Glb(src)
for p in g.j["meshes"][0]["primitives"]:
    a = p["attributes"]
    P = read(old, a["POSITION"]).astype(float)
    Q = warp(P)
    write_dense(g, a["POSITION"], Q.astype("f"))
    closed = P + read(old, p["targets"][1]["POSITION"])
    write_dense(g, a["NORMAL"], normals(closed, read(old, a["NORMAL"])).astype("f"))
    for t in p["targets"]:
        i = t["POSITION"]
        delta = read(old, i)
        if not delta.any():
            continue
        (write_sparse if "sparse" in g.j["accessors"][i] else write_dense)(
            g, i, (warp(P + delta) - Q).astype("f")
        )
save_compact(g, out)
h = Glb(out)
for k in ("skins", "nodes", "materials", "textures", "images"):
    assert h.j[k] == old.j[k]
for i in h.j["images"]:
    assert h.views[i["bufferView"]] == old.views[i["bufferView"]]
for p in h.j["meshes"][0]["primitives"]:
    a = p["attributes"]
    P = read(old, a["POSITION"])
    for i in [p["indices"], a["TEXCOORD_0"], a["JOINTS_0"], a["WEIGHTS_0"]]:
        assert np.array_equal(read(old, i), read(h, i))
    assert np.array_equal(P[P[:, 1] <= 1.302], read(h, a["POSITION"])[P[:, 1] <= 1.302])
    for t in p["targets"]:
        q = read(h, a["POSITION"]) + read(h, t["POSITION"])
        assert (
            np.isfinite(q).all()
            and np.max(abs(q - warp(P.astype(float) + read(old, t["POSITION"]))))
            < 0.000001
        )
print("verified", out.stat().st_size)
