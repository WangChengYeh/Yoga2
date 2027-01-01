"""Build issue 3092's optional Luna outfit and its two game assets.
uv run --with numpy --with scipy --with pillow --with jpeglib==1.0.2 \
    tools/coach-glb/luna_petal.py coaches/Luna-Petal.glb public/coaches
"""

from pathlib import Path
from hashlib import sha256
import sys
import json
import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator
from glb_edit import Glb, prim, texels, geo_normals
from luna_edges_3009.build import rewrite

BASE = Path(__file__).resolve().parents[2] / "public/models/luna-v2.glb"
SOURCE_SHA = "7b394136313f0ca6d356ad434a863bfd94f04ca2c14d2db8413b1bb539557553"


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def over(bg, fg, alpha):
    return bg + (fg - bg) * alpha[:, None]


def lift(x, y, z):
    # Raise the complete contour, releasing smoothly below the neck and into
    # the straight abdomen. Fix the shoulder, axilla, back and waist.
    return (
        12
        * smooth((y - 1010) / 82)
        * smooth((1305 - y) / 93)
        * smooth((158 - abs(x)) / 45)
        * smooth((z - 25) / 47)
    )


def shape(g):
    p = prim(g, "Body")
    a = p["attributes"]
    P = g.acc(a["POSITION"])
    N = g.acc(a["NORMAL"])
    I = g.acc(p["indices"]).reshape(-1, 3)
    x, y, z = P.astype(float).T * 1000
    w = abs(x)
    # A tapered upper slope and a shorter, rounder return to the ribs below.
    # Front only. The side seam, axilla, shoulders and back are fixed.
    width = (w - 69) / 70
    t = y - 1165
    rad = width**2 + (t / np.where(t < 0, 55, 94)) ** 2
    blend = (
        smooth((z - 27) / 50)
        * smooth((y - 1055) / 55)
        * smooth((1264 - y) / 55)
        * smooth((150 - w) / 38)
    )
    ribs = (
        PchipInterpolator(
            [1055, 1100, 1150, 1200, 1240, 1264], [92, 97, 98, 95, 84, 67]
        )(y)
        - 0.00225 * w**2
    )
    dome = PchipInterpolator(
        [0, 0.24, 0.50, 0.72, 0.9, 1.02, 1.18, 1.4],
        [1, 0.87, 0.70, 0.50, 0.29, 0.12, 0.02, 0],
    )(np.minimum(rad, 1.4))
    Q = P.copy()
    Q[:, 2] += blend * (ribs + 57 * dome * (1 - 0.27 * smooth(t / 78)) - z) * 0.001
    Q[:, 0] += (
        np.sign(x)
        * blend
        * (-2)
        * smooth((w - 72) / 40)
        * np.exp(-(((y - 1150) / 58) ** 2))
        * 0.001
    )
    Q[:, 1] -= (
        blend * 6 * np.exp(-(((y - 1146) / 44) ** 2)) * smooth((w - 5) / 53) * 0.001
    )
    # A single continuous displacement field on both sides of UV seams.
    # The old fold has pairs less than 1 mm apart. Move them together.
    hit = np.any(P != Q, axis=1)
    dist, ids = cKDTree(P * 1000).query(P[hit] * 1000, k=20)
    wgt = np.exp(-0.5 * (dist / 10) ** 2)
    offset = np.sum((Q - P)[ids] * wgt[:, :, None], axis=1) / wgt.sum(1)[:, None]
    Q[hit] = P[hit] + offset
    # Round the outline at the transition onto the chest wall.
    Q[:, 2] -= 0.005 * blend * np.exp(-(((y - 1213) / 27) ** 2))
    Q[:, 2] += 0.001 * blend * np.exp(-(((y - 1147) / 22) ** 2))
    # End the upper shaping above the abdominal transition.
    Q = P + (Q - P) * smooth((y - 1117) / 23)[:, None]
    # A smooth crown without a pointed peak in profile.
    # Stagger the rings on the very sparse front. Preserve UV seam twins.
    px, py, pz = Q.T * 1000
    stay = smooth((py - 1117) / 10) * smooth((pz - 86) / 30)
    Q[:, 1] += (
        0.0105 * stay * np.exp(-(((abs(px) - 64) / 10) ** 2) - ((py - 1128) / 10) ** 2)
    )
    Q[:, 1] -= (
        0.006 * stay * np.exp(-(((abs(px) - 51) / 10) ** 2) - ((py - 1153) / 11) ** 2)
    )
    Q[:, 1] += (
        0.004 * stay * np.exp(-(((abs(px) - 63) / 11) ** 2) - ((py - 1153) / 11) ** 2)
    )
    px, py, pz = Q.T * 1000
    center = abs(px) - 60
    crown = PchipInterpolator(
        [1116, 1121, 1128, 1136, 1146, 1157, 1167, 1178, 1195, 1212, 1228, 1255],
        [108, 119, 128, 134, 139.0, 140, 138.3, 130.0, 117, 106, 96, 75],
    )(py)
    Q[:, 2] += (
        (crown - 0.0071 * center**2 - pz)
        * 0.001
        * smooth((py - 1117) / 8)
        * smooth((1255 - py) / 27)
        * smooth((76 - abs(center)) / 37)
        * smooth((pz - 68) / 35)
    )
    # Reduce fullness above the peak. Keep a gradual slope across the upper chest.
    px, py, pz = Q.T * 1000
    Q[:, 2] -= (
        0.001
        * np.maximum(pz - crown, 0)
        * smooth((py - 1156) / 15)
        * smooth((1250 - py) / 20)
    )
    # Straighten the upper abdomen in profile, maintaining the waist contour
    # across the body and blending into the lower arc at the ribs.
    px, py, pz = Q.astype(float).T * 1000
    depth = PchipInterpolator(
        [965, 990, 1010, 1040, 1080, 1098, 1105, 1112, 1120, 1135],
        [77, 81, 84, 84, 84.2, 85.8, 91, 100, 115, 130],
    )(py)
    rim = smooth((py - 1085) / 30)
    wall = depth - (0.00165 * px**2 + 0.000000066 * px**4) * (1 - 0.55 * rim)
    wall += rim * (
        5 * np.exp(-(((abs(px) - 56) / 27) ** 2)) - 7 * np.exp(-((px / 24) ** 2))
    )
    mask = smooth((py - 965) / 45) * smooth((1133 - py) / 19)
    mask *= smooth((pz - 24) / 43) * smooth((124 - abs(px)) / 36)
    shift = mask * (wall - pz)
    # Keep the two lips of the old garment seam separated.
    near = cKDTree(Q * 1000).query_ball_point(Q[mask > 0] * 1000, 2.0)
    Q[mask > 0, 2] += 0.001 * np.array([shift[ids].mean() for ids in near])
    Q[:, 1] += 0.001 * lift(*(Q.astype(float).T * 1000))
    Q = Q.astype(P.dtype)
    hit = np.any(P != Q, axis=1)
    new = geo_normals(Q, I)
    normal = N.copy()
    normal[hit] = new[hit]
    g.set_acc(a["POSITION"], Q)
    g.set_acc(a["NORMAL"], normal)

    def face(R):
        tri = R[I]
        return np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])

    old, now = face(P), face(Q)
    if np.any((now * old).sum(1) < 0):
        raise ValueError("inverted triangle")
    print(
        "moved",
        hit.sum(),
        "flips",
        np.sum((now * old).sum(1) < 0),
        "max",
        np.max(np.linalg.norm(Q - P, axis=1)),
        flush=True,
    )


def paint(q, rgb):
    x, y, z = q.T
    x = abs(x)
    # Blend the old outfit away in body coordinates only.
    weight = smooth((y - 1035) / 24) * smooth((1350 - y) / 12) * smooth((193 - x) / 33)
    tone = np.interp(y, [1050, 1150, 1230, 1315], [218, 216, 215, 221])
    front = smooth((z - 28) / 45)
    # Invert the height shift for the contour shading and petal centre.
    height = y
    for _ in range(6):
        y = height - lift(x, y, z)
    t = y - 1165 - 0.055 * (x - 65)
    u = x - 65
    r = np.hypot(u / 70, t / 55)
    low = smooth(-t / 52)
    tone += front * (
        6 * np.exp(-((u / 54) ** 2 + ((t - 21) / 51) ** 2))
        - 13 * np.exp(-((x / 20) ** 2) - (t / 49) ** 2)
        - low
        * (
            12 * np.exp(-(((r - 0.94) / 0.116) ** 2)) * np.exp(-(((u - 8) / 45) ** 2))
            + 7 * np.exp(-(((r - 0.88) / 0.31) ** 2))
        )
        - 6 * np.exp(-(((x - 124) / 22) ** 2) - (t / 55) ** 2)
    )
    skin = tone[:, None] - [0, 41, 64]
    result = over(rgb, skin, weight)
    # A circle on the curved surface about a slightly outward-facing centre.
    u = x - 62 + 0.24 * (140 - z) * smooth((x - 62) / 28)
    v = y - 1154 - 0.56 * np.maximum(135 - z, 0) * smooth((1148 - y) / 18)
    r = np.hypot(u, v)
    d = 37 + 1.05 * np.cos(8 * np.arctan2(v, u)) - r
    shade = (14 * np.exp(-abs(d) / 1.6) + 4 * np.exp(-abs(d) / 4)) * front
    result -= shade[:, None]
    rim = smooth((r - 16) / 21)
    glow = 7 * v / 38 + 11 * np.exp(-(((d - 1.3) / 0.8) ** 2))
    glow += (
        44 * np.exp(-(((r - 32) / 2.7) ** 2) - ((v - 20) / 14) ** 2) * smooth(-u / 17)
    )
    glow += 26 * np.exp(-(((u - 5) / 7) ** 2) - ((v - 8) / 10) ** 2)
    colour = [225, 152, 137] + rim[:, None] * [6, 29, 25] + glow[:, None]
    return over(result, colour, smooth(d + 0.5) * front)


def build(dst):
    if (
        dst.resolve() == BASE.resolve()
        or sha256(BASE.read_bytes()).hexdigest() != SOURCE_SHA
    ):
        raise ValueError("Use a separate output and verify the Luna source.")
    g = Glb(BASE)
    shape(g)
    im = np.asarray(g.image(0)).copy()
    ids, xyz = texels(g, prim(g, "Body"), im.shape[:2][::-1])
    mapped = np.zeros(im.shape[:2], bool)
    mapped.flat[ids] = True
    torso = (abs(xyz[:, 0]) < 0.195) & (xyz[:, 1] > 1.025) & (xyz[:, 1] < 1.350)
    ids = ids[torso]
    flat = im.reshape(-1, 3)
    original = flat[ids]
    flat[ids] = np.clip(
        np.rint(paint(xyz[torso] * 1000, original.astype(float))), 0, 255
    ).astype(np.uint8)
    dist, nearest = distance_transform_edt(~mapped, return_indices=True)
    pad = (dist <= 24) & ~mapped
    source = np.ravel_multi_index(nearest[:, pad], mapped.shape)
    changed = np.zeros(len(flat), bool)
    changed[ids] = np.any(flat[ids] != original, axis=1)
    gaps = changed[source]
    flat[np.flatnonzero(pad)[gaps]] = flat[source[gaps]]
    rewrite(g, im, 0)
    g.save(dst)
    print(dst, sha256(dst.read_bytes()).hexdigest())


def export(src, folder):
    # Deliver the exact Body JPEG and changed rows of the two accessors.
    # The application keeps the skeleton, pose corrections and other materials.
    g = Glb(src)
    before = Glb(BASE)
    a = prim(g, "Body")["attributes"]
    P, N = (g.acc(a[k]) for k in ("POSITION", "NORMAL"))
    orig = before.acc(a["POSITION"])
    ids = np.flatnonzero(np.any(P != orig, axis=1))
    rows = [[int(i), *P[i].tolist(), *N[i].tolist()] for i in ids]
    folder.mkdir(parents=True, exist_ok=True)
    for ext, data in [
        ("jpg", g.views[g.j["images"][0]["bufferView"]]),
        ("json", json.dumps(rows, separators=(",", ":")).encode()),
    ]:
        name = folder / ("luna-petal." + ext)
        name.write_bytes(data)
        print(name, len(data), sha256(data).hexdigest()[:12])


if __name__ == "__main__":
    dst = Path(sys.argv[1])
    build(dst)
    if len(sys.argv) > 2:
        export(dst, Path(sys.argv[2]))
