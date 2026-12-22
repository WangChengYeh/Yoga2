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
    # Rotate around the skull, fading to zero at the ear and neckline.
    h, k = y - 6, z + 41
    bun = ramp(-83, -131, z) * ramp(119, 77, r) * ramp(-110, -55, y)
    h = h - bun * (46 + 0.42 * (h - 38))
    angle = (
        0.46
        * ramp(44, 88, np.hypot(h, k))
        * ramp(-1.4, -0.32, np.arctan2(h, -k))
        * ramp(1.68, 0.67, np.arctan2(h, -k))
        * ramp(115, 73, r)
    )
    c, t = np.cos(angle), np.sin(angle)
    dy += h * c + k * t + 6 - y
    dz += k * (c - 1) - h * t
    dx -= 0.22 * x * bun
    dz += (
        24
        * ramp(-43, -127, z + dz)
        * ramp(35, -68, y + dy)
        * ramp(115, 73, r)
        * ramp(-166, -115, y)
    )
    dz += (
        ramp(-69, -123, z + dz)
        * ramp(107, 66, r)
        * (
            18 * np.exp(-(((y + dy - 43) / 39) ** 2))
            + 11 * ramp(-31, -79, y + dy) * ramp(-155, -100, y)
        )
    )
    keep = 1 - ramp(51, 32, r) * ramp(-43, -57, y) * ramp(-97, -81, y) * face
    delta = np.column_stack([dx, dy, dz]) * keep[:, None]
    # Soften the brow, nasal tip and chin in profile. Round the underside of the jaw.
    delta[:, 2] += face * (
        3.6 * G(0, 51, 57, 31)
        - 1.6 * G(0, 12, 30, 15)
        - 3.5 * G(0, -44, 14, 13)
        - 2.5 * G(0, -100, 34, 20) * ramp(-84, -100, y)
    )
    delta[:, 1] += face * (
        2.3 * G(0, -44, 15, 11) + -2.5 * G(0, -106, 32, 14) * ramp(-84, -100, y)
    )
    delta[:, 1] += 5 * np.exp(-(((z - 39) / 25) ** 2)) * G(0, -115, 61, 23)
    # Centre the head over the shoulders, ease the nape into the upper back.
    delta[:, 2] -= 9 * ramp(-200, -76, y) * ramp(128, 83, r)
    delta[:, 2] += 1 * G(0, -135, 42, 16) * ramp(-34, -63, z)
    delta[:, 1] -= 3.6 * G(183, -221, 43, 38)
    # Slight flexion and adduction beyond the knuckles.
    tips = ramp(674, 785, r)
    delta[:, 1] -= 5 * tips
    delta[:, 2] -= 0.18 * (z + 90) * tips
    return v + delta * 0.001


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
    m = v[:, 1] > 1.13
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
j["materials"][1]["pbrMetallicRoughness"]["roughnessFactor"] = 0.96
# Ease the shallow creases of the top while preserving the arm rings, waist and collar.
from scipy.sparse import coo_matrix, diags

# Relax the hairline behind the knot across UV seams, preserving the face and neck.
head = ps[1]
ha = head["attributes"]
hp = g.acc(ha["POSITION"])
hn = g.acc(ha["NORMAL"])
hu, first, hi = np.unique(hp, axis=0, return_index=True, return_inverse=True)
hi = hi.ravel()
hf = hi[g.acc(head["indices"]).reshape(-1, 3)]
hl = coo_matrix(
    (np.ones(hf.size), (hf.ravel(), hf[:, [1, 2, 0]].ravel())), shape=(len(hu),) * 2
).tocsr()
hl = hl + hl.T
hl = diags(1 / np.maximum(1, hl.sum(1).A1)) @ hl
hw = ramp(-0.08, -0.111, hu[:, 2]) * ramp(1.403, 1.442, hu[:, 1])
hq = hu.copy()
hbase = hn[first].copy()
for _ in range(28):
    hq += 0.47 * hw[:, None] * (hl @ hq - hq)
    hbase += 0.47 * hw[:, None] * (hl @ hbase - hbase)
hbase /= np.maximum(np.linalg.norm(hbase, axis=1)[:, None], 1e-10)
hmove = hw[hi] > 0
hn[hmove] = hbase[hi[hmove]]
g.set_acc(ha["POSITION"], hq[hi])
g.set_acc(ha["NORMAL"], hn)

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
