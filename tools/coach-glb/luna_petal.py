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
SOURCE_SHA = "1652456cfae9125178ff8c576df93ebc3706bbb62d830ec654ab66ff3fcd8d0a"
J4_SHA = "7b394136313f0ca6d356ad434a863bfd94f04ca2c14d2db8413b1bb539557553"


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def over(bg, fg, alpha):
    return bg + (fg - bg) * alpha[:, None]


def refine_profile(Q):
    """Fit the 01 side study in millimetres, with a separate abdominal wall."""
    x, y, z = Q.astype(float).T * 1000
    r = abs(x)
    # Bring the lower supporting ring just above the vertical wall.
    support = (
        smooth((y - 1040) / 32)
        * smooth((1100 - y) / 15)
        * smooth((z - 49) / 25)
        * smooth((120 - r) / 28)
    )
    Q[:, 1] += (
        0.001
        * support
        * (
            (3.75 + 0.5 * np.sign(x)) * np.exp(-(((r - 65) / 17) ** 2))
            + 6.6 * np.exp(-(((r - 26) / 11) ** 2))
        )
    )
    # Fit the side silhouette around the unchanged apex. Move the lower
    # fold together to avoid collapsing near-coincident seam vertices.
    # (height, depth correction) in mm, measured from the orthographic
    # turnaround. Start and end with no displacement.
    profile = np.array(
        [
            (1080, 0),
            (1092, -4.5),
            (1100, -7.5),
            (1107, -5.2),
            (1116, -3.1),
            (1121, -2.48),
            (1125, -1.35),
            (1134, -0.55),
            (1141, 0.25),
            (1152, 0),
            (1168, 2.45),
            (1183, 6.3),
            (1201, 8.3),
            (1216, 7.1),
            (1234, 5),
            (1256, 3),
            (1280, 0),
        ]
    )
    dz = PchipInterpolator(*profile.T)(np.clip(y, profile[0, 0], profile[-1, 0]))
    blend = smooth((z - 63) / 36) * smooth((r - 8) / 34) * smooth((132 - r) / 38)
    # Limit the correction to the front of the rib cage.
    Q[:, 2] += 0.001 * blend * dz

    # Blend the sternum into the front of the neck. The last control
    # point is below the chin. No lateral or vertical movement here.
    rise = PchipInterpolator(
        [1245, 1261, 1278, 1295, 1305, 1315, 1326, 1340, 1353, 1364],
        [0, 6.6, 8.2, 17.5, 16.5, 13.5, 12.5, 10.0, 5.2, 0],
    )(np.clip(y, 1245, 1364))
    center = smooth((48 - r) / 36) * smooth((z + 12) / 15)
    Q[:, 2] += 0.001 * rise * center


def round_lower_arc(Q):
    """Round the lower ring in oblique views and straighten the upper abdomen."""
    x, y, z = Q.astype(float).T * 1000
    r = abs(x)
    u = r - 64
    front = smooth((z - 72) / 32) * smooth((y - 1081) / 12)
    front *= smooth((r - 6) / 20) * smooth((135 - r) / 25)
    # Let the lower ring descend towards its centre and rise towards the
    # edges. Apply one displacement to each seam position in rest space.
    lower = np.exp(-(((y - 1104) / 29) ** 2))
    rim = smooth((abs(u) - 6) / 49)
    drop = (10 - 14 * rim) * lower
    Q[:, 1] -= 0.001 * front * drop
    # Widen the tangent at the crown and roll the outer flank into the ribs.
    h = y - front * drop
    dz = PchipInterpolator(
        [1081, 1092, 1100, 1110, 1123, 1136, 1152, 1168, 1184, 1200],
        [0, 1.8, 5.8, 2.9, -0.65, -1.3, -0.35, 1.35, 0.05, 0],
    )(np.clip(h, 1081, 1200))
    Q[:, 2] += (
        0.001
        * front
        * (
            (dz - 1.15 * drop * smooth((1140 - y) / 38)) * (1 - rim)
            - 4.6 * rim * np.exp(-(((y - 1120) / 35) ** 2))
        )
    )
    # Keep the centre meridian straight across the full 70 mm gauge.
    mid = smooth((10 - r) / 7) * smooth((z - 77) / 5)
    mid *= smooth((y - 995) / 9) * smooth((1095 - y) / 8)
    Q[:, 2] += 0.001 * mid * (84 - z)


def fit_fold(Q):
    """Lower the attachment at the ribs while preserving the front abdominal plane."""
    x, y, z = Q.astype(float).T * 1000
    r = abs(x)
    # Shift the lower ring and its two flanks as one continuous surface.
    lateral = smooth((r - 12) / 33) * smooth((125 - r) / 35)
    lower = smooth((y - 1035) / 40) * smooth((1130 - y) / 29)
    support = lower * lateral * smooth((z - 45) / 23)
    shift = PchipInterpolator(
        [58, 75, 82, 95, 108, 122, 135], [3, 3.3, 2.6, 2, 2.0, 0.65, 0]
    )(np.clip(z, 58, 135))
    flank = smooth((abs(r - 65) - 9) / 31)
    drop = support * (shift + 3.6 * flank * smooth((125 - z) / 20))
    Q[:, 1] -= 0.001 * drop
    # Preserve depth at the upper end of the vertical wall. Ease the
    # return to the ribs, including the two closely spaced seam rings.
    dz = PchipInterpolator(
        [58, 75, 80, 95, 105, 113, 122, 135], [0, -2, -4, -1.2, -1.6, -1.3, -0.5, 0]
    )(np.clip(z, 58, 135))
    Q[:, 2] += 0.001 * support * (dz - 2 * flank * smooth((z - 78) / 15))
    # Maintain a gradual tangent on the short fan just above the fold.
    bend = PchipInterpolator(
        [1084, 1092, 1100, 1108, 1116, 1126, 1136],
        [0, -0.44, 0.27, -0.43, -0.55, -0.50, 0],
    )(np.clip(y - drop, 1084, 1136))
    Q[:, 2] += 0.001 * lateral * smooth((z - 80) / 25) * bend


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
    # Sweep a rounder lower arc into the chest wall, with the fullest point
    # above the middle of the profile. Leave the centre line recessed.
    px, py, pz = Q.astype(float).T * 1000
    arc = PchipInterpolator(
        [1040, 1075, 1086, 1092, 1097, 1110, 1130, 1155, 1170, 1190],
        [84, 84, 85, 97, 116, 130, 137, 140, 137, 122],
    )(py)
    edge = abs(px) - 65
    surface = arc - 0.0095 * edge**2
    weight = (
        smooth((py - 1065) / 25) * smooth((1160 - py) / 23) * smooth((pz - 37) / 39)
    )
    weight *= 0.92 * smooth((80 - abs(edge)) / 38) * smooth((117 - abs(px)) / 38)
    Q[:, 2] += 0.001 * (surface - pz) * weight
    # Pull the area below the peak into the curve and soften the return.
    px, py, pz = Q.astype(float).T * 1000
    Q[:, 1] -= (
        0.001
        * (4 + 5 * np.exp(-(((py - 1115) / 18) ** 2)))
        * smooth((py - 1000) / 83)
        * smooth((1300 - py) / 85)
        * smooth((pz - 34) / 48)
        * smooth((150 - abs(px)) / 40)
    )
    # Preserve a vertical abdominal wall under the inner edge of the arc.
    inner = (
        smooth((47 - abs(px)) / 28)
        * smooth((1100 - py) / 20)
        * smooth((py - 1040) / 24)
        * smooth((pz - 35) / 33)
    )
    Q[:, 2] += 0.001 * inner * (84 - 0.00165 * px**2 - pz)
    # Smooth the junction above the abdomen on this sparse ring of vertices.
    px, py, pz = Q.astype(float).T * 1000
    edge = smooth((pz - 45) / 34) * smooth((110 - abs(px)) / 25)
    Q[:, 1] += 0.007 * edge * np.exp(-(((py - 1080) / 11) ** 2))
    Q[:, 2] -= 0.0026 * edge * np.exp(-(((py - 1099) / 6) ** 2))
    Q[:, 2] += 0.0014 * edge * np.exp(-(((py - 1116) / 10) ** 2))
    # Recess the inner edge as it meets the straight abdominal wall.
    Q[:, 2] -= (
        0.010 * np.exp(-(((abs(px) - 26) / 11) ** 2) - ((py - 1090) / 8) ** 2) * edge
    )
    # On the left the same arc crosses two rings much closer together.
    # Ease the sudden change of tangent without moving the paired seam.
    px, py, pz = Q.astype(float).T * 1000
    Q[:, 2] += 0.007 * np.exp(-(((px - 66) / 6) ** 2) - ((py - 1092) / 3) ** 2) * edge
    Q[:, 2] -= 0.0024 * np.exp(-(((px - 71) / 5) ** 2) - ((py - 1097) / 3) ** 2) * edge
    refine_profile(Q)
    round_lower_arc(Q)
    fit_fold(Q)
    Q = Q.astype(P.dtype)
    hit = np.any(P != Q, axis=1)
    new = geo_normals(Q, I)
    # Average over the sparse fold without giving duplicated UV seam
    # vertices extra weight. Keep normals outside the chest unchanged.
    x, y, z = Q.astype(float).T * 1000
    band = smooth((y - 1070) / 40) * smooth((1190 - y) / 52) * smooth((z - 65) / 35)
    band *= smooth((140 - abs(x)) / 45)
    ids = np.flatnonzero(hit & (band > 0))
    unique, first = np.unique(Q[hit], axis=0, return_index=True)
    gap, near = cKDTree(unique).query(Q[ids], k=16)
    w = np.exp(-0.5 * (gap / 0.018) ** 2)
    avg = np.sum(new[hit][first[near]] * w[:, :, None], axis=1) / w.sum(1)[:, None]
    blended = over(new[ids], avg, 0.85 * band[ids])
    new[ids] = blended / np.linalg.norm(blended, axis=1, keepdims=True)
    # The lower fan has long triangles and a dense UV seam on the flank.
    # Blend towards the normal of a fitted elliptical cap across both.
    u = abs(x) - 64
    cap = np.column_stack((np.sign(x) * u / 56, (y - 1152) / 70, (z - 77) / 55))
    cap /= np.maximum(np.linalg.norm(cap, axis=1, keepdims=True), 1e-8)
    weight = smooth((z - 76) / 32) * smooth((y - 1078) / 14)
    weight *= smooth((1210 - y) / 51) * smooth((abs(x) - 6) / 26)
    weight *= smooth((135 - abs(x)) / 24) * hit

    def blend_normals(target, amount):
        mask = amount > 0
        mixed = over(new[mask], target[mask], amount[mask])
        new[mask] = mixed / np.linalg.norm(mixed, axis=1, keepdims=True)

    blend_normals(cap, 0.90 * weight)
    # At the return onto the ribs, avoid a dark polyline along the short
    # UV seam. Match the ends of the adjacent long triangles gradually.
    roll = smooth((1130 - y) / 44) * smooth((y - 1058) / 22)
    roll *= smooth((z - 48) / 28) * smooth((132 - abs(x)) / 32) * hit
    wall_normal = np.column_stack((x / 230, np.zeros_like(x), np.ones_like(x)))
    wall_normal /= np.linalg.norm(wall_normal, axis=1, keepdims=True)
    blend_normals(wall_normal, 0.80 * roll)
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
    t = y - 1151 - 0.04 * (x - 62)
    u = x - 62
    # Soften the contact band where the lower arc blends into the ribs.
    # Anchor it in rest space so it follows the mesh in motion.
    r = np.hypot(u / np.where(u < 0, 66, 77), (t - 0.035 * u) / 83)
    low = smooth(-t / 52)
    tone += front * (
        6 * np.exp(-((u / 54) ** 2 + ((t - 21) / 51) ** 2))
        - 13 * np.exp(-((x / 20) ** 2) - (t / 49) ** 2)
        - low
        * (
            27 * np.exp(-(((r - 0.998) / 0.115) ** 2)) * np.exp(-(((u - 1) / 58) ** 2))
            + 9 * np.exp(-(((r - 0.97) / 0.28) ** 2))
        )
        - 6 * np.exp(-(((x - 124) / 22) ** 2) - (t / 55) ** 2)
    )
    skin = tone[:, None] - [0, 41, 64]
    result = over(rgb, skin, weight)
    # Keep the original petal radius and spacing, centred at the crown.
    u = x - 62 + 0.24 * (140 - z) * smooth((x - 62) / 28)
    v = y - 1151 - 0.56 * np.maximum(135 - z, 0) * smooth((1145 - y) / 18)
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


def briefs(q, rgb):
    """Low V waist, narrow sides and a continuous, opaque seat and gusset."""
    x, y, z = q.T
    w = abs(x)
    front = smooth((z + 48) / 96)
    rear = smooth((-z - 34) / 60)
    top = 922 - 36 * front * (1 - smooth(w / 148)) + 7 * rear
    # Shape both leg openings by position on the skinned surface. The back
    # panel reaches below the seat, and the sides join the waistband.
    opening = PchipInterpolator(
        [0, 15, 32, 55, 80, 108, 138, 170],
        [784, 793, 808, 844, 875, 896, 907, 910],
    )(w)
    seat = PchipInterpolator(
        [0, 32, 64, 85, 112, 138, 168],
        [773, 766, 771, 782, 810, 875, 907],
    )(w)
    bottom = np.minimum(top - 15, opening + rear * (seat - opening))
    inside = np.minimum(top - y, y - bottom)
    # Continue the abdominal shading through the former waistband.
    d = np.hypot(x / 6, (y - 963) / 9)
    shade = front * (
        3 * np.exp(-(((w - 44) / 22) ** 2))
        - 3 * np.exp(-((x / 18) ** 2))
        - 29 * np.exp(-(d**2))
        + 6 * np.exp(-((x / 6) ** 2) - (((y - 956) / 4) ** 2))
    ) * smooth((y - 867) / 50) - 6 * np.exp(-((inside / 2.5) ** 2))
    skin = (
        [218, 177, 155] + smooth((y - 820) / 80)[:, None] * [3, 1, -1] + shade[:, None]
    )
    seam = 5 * smooth((15 - (top - y)) / 2) - 7 * np.exp(-(((top - y - 15) / 1.3) ** 2))
    seam += 4 * np.exp(-(((inside - 2) / 1.4) ** 2))
    cloth = [58, 57, 71] + seam[:, None]
    result = over(skin, cloth, smooth(inside + 0.5))
    return over(rgb, result, smooth((y - 656) / 23) * smooth((1009 - y) / 23))


def build(dst):
    # Sport 01 already has these positions and normals. Applying shape() again
    # would fit it twice and exporting only a delta would erase the shape rows.
    if dst.resolve() != BASE.resolve() and sha256(BASE.read_bytes()).hexdigest() == SOURCE_SHA:
        folder = BASE.parents[1] / "coaches"
        g = Glb(BASE)
        a = prim(g, "Body")["attributes"]
        rows = np.array(json.loads((folder / "luna-petal.json").read_bytes()))
        ids = rows[:, 0].astype(int)
        if len(set(ids)) != 1019 or not np.array_equal(
            rows[:, 1:].astype(np.float32),
            np.column_stack([g.acc(a[k])[ids] for k in ("POSITION", "NORMAL")]),
        ):
            raise ValueError("Sport 01 surface differs from the Petal fitting")
        g.views[g.j["images"][0]["bufferView"]] = (folder / "luna-petal.jpg").read_bytes()
        g.save(dst)
        print(dst, sha256(dst.read_bytes()).hexdigest())
        return
    if (
        dst.resolve() == BASE.resolve()
        or sha256(BASE.read_bytes()).hexdigest() != J4_SHA
    ):
        raise ValueError("Use a separate output and verify the Luna source.")
    g = Glb(BASE)
    shape(g)
    im = np.asarray(g.image(0)).copy()
    ids, xyz = texels(g, prim(g, "Body"), im.shape[:2][::-1])
    mapped = np.zeros(im.shape[:2], bool)
    mapped.flat[ids] = True
    torso = (abs(xyz[:, 0]) < 0.195) & (xyz[:, 1] > 1.025) & (xyz[:, 1] < 1.350)
    waist = (abs(xyz[:, 0]) < 0.190) & (xyz[:, 1] > 0.65) & (xyz[:, 1] < 1.01)
    flat = im.reshape(-1, 3)
    changed = np.zeros(len(flat), bool)
    for mask, draw in [(torso, paint), (waist, briefs)]:
        tex = ids[mask]
        original = flat[tex]
        flat[tex] = np.clip(
            np.rint(draw(xyz[mask] * 1000, original.astype(float))), 0, 255
        ).astype(np.uint8)
        changed[tex] = np.any(flat[tex] != original, axis=1)
    dist, nearest = distance_transform_edt(~mapped, return_indices=True)
    pad = (dist <= 24) & ~mapped
    source = np.ravel_multi_index(nearest[:, pad], mapped.shape)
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
    if not len(ids) and sha256(BASE.read_bytes()).hexdigest() == SOURCE_SHA:
        rows_data = (BASE.parents[1] / "coaches/luna-petal.json").read_bytes()
        if not np.array_equal(N, before.acc(a["NORMAL"])):
            raise ValueError("Unexpected normal-only change on Sport 01")
    else:
        rows = [[int(i), *P[i].tolist(), *N[i].tolist()] for i in ids]
        rows_data = json.dumps(rows, separators=(",", ":")).encode()
    folder.mkdir(parents=True, exist_ok=True)
    for ext, data in [
        ("jpg", g.views[g.j["images"][0]["bufferView"]]),
        ("json", rows_data),
    ]:
        name = folder / ("luna-petal." + ext)
        name.write_bytes(data)
        print(name, len(data), sha256(data).hexdigest()[:12])


if __name__ == "__main__":
    dst = Path(sys.argv[1])
    build(dst)
    if len(sys.argv) > 2:
        export(dst, Path(sys.argv[2]))
