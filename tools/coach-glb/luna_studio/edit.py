"""Rework Luna on the shipped mesh without replacing the rig or expression targets."""

import sys, ctypes as ct, subprocess, tempfile, hashlib
from pathlib import Path
import numpy as np
from PIL import Image

D = Path(__file__).resolve().parent
sys.path.insert(0, str(D.parent))
from glb_edit import Glb
from lip_patch import target

src, dest = sys.argv[1:3]
g = Glb(src)
j = g.j
ps = j["meshes"][0]["primitives"]
if j["materials"][-1]["name"] == "LipPatch":
    assert (
        hashlib.sha256(Path(src).read_bytes()).hexdigest()
        == "ddac7c353c056a0dfe3d73753ca8a36929b78f1119d7061e72e0099a5f861c06"
    )
    assert ps[-1]["material"] == len(j["materials"]) - 1
    patch = ps.pop()
    j["materials"].pop()
    # Only the final, appended lip sheet owns these accessors.
    first = min(patch["attributes"].values())
    first_view = j["accessors"][first]["bufferView"]
    del j["accessors"][first:]
    del j["bufferViews"][first_view:]
    del g.views[first_view:]


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def deform(v):
    X, Y, Z = v.T * 1000
    x = X - 2.5
    y = Y - 1500
    z = Z
    r = abs(x)
    s = np.tanh(x / 13)

    def G(a, b, c, d):
        return np.exp(-(((r - a) / c) ** 2) - ((y - b) / d) ** 2)

    face = ramp(4, 57, z)
    dx = -s * (1.75 * G(55, -58, 32, 34) + 1.1 * G(24, -87, 24, 18)) * ramp(-8, 32, z)
    dy = (2 * G(0, -106, 30, 14) + 1.4 * G(39, -81, 22, 21)) * face
    dz = (
        -1.8 * G(0, -88, 36, 22)
        - 2 * G(0, 1, 16, 13)
        + 1.2 * G(0, -42, 14, 10)
        + 1.1 * G(30, 0, 16, 10)
    ) * face
    dx -= (
        s
        * 6.5
        * ramp(62, 94, r)
        * ramp(25, -5, z)
        * ramp(-65, -35, z)
        * ramp(-68, -38, y)
        * ramp(35, 8, y)
    )
    # Round and lower the chignon, with a gradual transition at its root.
    bun = ramp(-88, -137, z)
    dy -= bun * (21 + 0.10 * (y - 57))
    dz += bun * 4
    keep = 1 - ramp(51, 32, r) * ramp(-43, -57, y) * ramp(-97, -81, y) * face
    return v + np.column_stack([dx, dy, dz]) * 0.001 * keep[:, None]


front, side = [
    np.array(Image.open(D / name).convert("RGBA")) for name in ["front.png", "side.png"]
]
with tempfile.TemporaryDirectory() as td:
    so = Path(td) / "project.so"
    subprocess.run(
        [
            "c++",
            "-O3",
            "-std=c++17",
            "-shared",
            "-fPIC",
            str(D / "project.cpp"),
            "-o",
            str(so),
        ],
        check=True,
    )
    lib = ct.CDLL(str(so))
p = ps[1]
a = p["attributes"]
tex = np.array(g.image(1).convert("RGBA"))
orig = tex.copy()
W = len(tex)
assert tex.shape == (4096, 4096, 4)
pos = g.acc(a["POSITION"]) + target(g, p, 1)
verts = np.ascontiguousarray(
    np.column_stack([g.acc(a["TEXCOORD_0"]) * W - 0.5, pos * 1000]), "f"
)
f = np.ascontiguousarray(g.acc(p["indices"]).reshape(-1, 3), "i")
score = np.full((W, W), 10, "f")
lib.bake(
    len(f),
    *[ct.c_void_p(t.ctypes.data) for t in (verts, f, tex, front, score, orig)],
    W,
    ct.c_void_p(side.ctypes.data)
)
g.set_image(1, Image.fromarray(tex).convert("RGB"))
tex = np.array(g.image(0).convert("RGBA"))
W = len(tex)
assert tex.shape == (W, W, 4)
orig = tex.copy()
verts = np.ascontiguousarray(
    np.column_stack([g.acc(2) * W - 0.5, g.acc(0) * 1000]), "f"
)
f = np.ascontiguousarray(g.acc(ps[0]["indices"]).reshape(-1, 3), "i")
score = np.full((W, W), 10, "f")
lib.bake(
    len(f),
    *[ct.c_void_p(t.ctypes.data) for t in (verts, f, tex, front, score, orig)],
    W,
    ct.c_void_p(side.ctypes.data)
)
g.set_image(0, Image.fromarray(tex).convert("RGB"))
for p in ps:
    a = p["attributes"]
    v = g.acc(a["POSITION"])
    N = g.acc(a["NORMAL"])
    m = v[:, 1] > 1.32
    R = v[m].astype(float)
    J = np.stack(
        [(deform(R + e) - deform(R - e)) / 0.00002 for e in np.eye(3) * 0.00001], 1
    )
    assert np.linalg.det(J).min() > 0
    nn = np.linalg.solve(J, N[m, :, None])[:, :, 0]
    N[m] = nn / np.maximum(np.linalg.norm(nn, axis=1)[:, None], 1e-12)
    v[m] = deform(R)
    g.set_acc(a["POSITION"], v)
    g.set_acc(a["NORMAL"], N)
for i in (2, 3):
    j["materials"][i]["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.04
j["materials"][1]["pbrMetallicRoughness"]["roughnessFactor"] = 0.83
# Ease the shallow creases of the top while preserving the arm rings, waist and collar.
from scipy.sparse import coo_matrix, diags

body = ps[0]
at = body["attributes"]
P = g.acc(at["POSITION"])
N = g.acc(at["NORMAL"])
u, ix = np.unique(P, axis=0, return_inverse=True)
ix = ix.ravel()
faces = ix[g.acc(body["indices"]).reshape(-1, 3)]
a = faces.ravel()
b = faces[:, [1, 2, 0]].ravel()
L = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(u),) * 2).tocsr()
L = L + L.T
i, k = L.nonzero()
L.data[:] = 1 / np.maximum(0.003, np.linalg.norm(u[i] - u[k], axis=1)) ** 1.25
L = diags(1 / np.maximum(1, L.sum(1).A1)) @ L
x, y, z = u.T
weight = (
    ramp(1.05, 1.10, y)
    * ramp(1.259, 1.181, y)
    * ramp(0.188, 0.133, abs(x))
    * ramp(0.014, 0.063, z)
)
q = u.copy()
for _ in range(9):
    q += 0.45 * weight[:, None] * (L @ q - q)
q = u + (q - u) / np.sqrt(1 + (np.linalg.norm(q - u, axis=1)[:, None] / 0.007) ** 2)


def face_normals(v):
    a, b, c = v[faces].transpose(1, 0, 2)
    return np.cross(b - a, c - a)


for _ in range(16):
    bad = (face_normals(u) * face_normals(q)).sum(1) < 0
    if not bad.any():
        break
    ids = np.unique(faces[bad])
    q[ids] = (u[ids] + q[ids]) / 2
assert not bad.any()
# Filter normals in the same neighbourhood to remove the shading line.
base = N[np.unique(P, axis=0, return_index=True)[1]].copy()
for _ in range(10):
    base += 0.52 * weight[:, None] * (L @ base - base)
base /= np.maximum(np.linalg.norm(base, axis=1)[:, None], 1e-10)
move = weight[ix] > 0
N[move] = base[ix[move]]
g.set_acc(at["POSITION"], q[ix])
g.set_acc(at["NORMAL"], N)
print("top max displacement (mm)", np.linalg.norm(q - u, axis=1).max() * 1000)
g.save(dest)
