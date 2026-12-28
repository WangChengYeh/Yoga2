"""Rebuild Luna's shoulders from the 0.20.140 GLB.

python3 tools/coach-glb/luna_shoulder_2941/build.py <ea26e3fe.glb> <out.glb>
Input: public/models/luna-v2.glb at 3239802c3a761124782cc50994ca74f788c6c54f.
Use the repository's coach environment (Python 3.12, NumPy 1.26.4, SciPy
1.15.3, Pillow 13). Offsets and distances in the sculpt are in millimetres.
"""

from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luna_willow.compact import save_compact
from weld_seam import Glb, prim, read, weld, write_dense


SOURCE = "ea26e3fe3707034e9ae28d7962efea03ab096acc796b7a1e62bd627debbfadea"


def ramp(a, b, value):
    t = np.clip((value - a) / (b - a), 0., 1.)
    return t * t * (3 - 2 * t)


def setback(points):
    """Depth removed from the front only, in bind space."""
    signed, y, z = points.T
    x = abs(signed)
    # The left arm projects further than the right when hanging at rest.
    # Carry the correction over the fold and onto the upper chest, then
    # ease out completely before the section used to measure arm girth.
    depth = np.where(signed > 0, 22., 11.7)
    peak = np.where(signed > 0, 134., 154.)
    reach = depth * ramp(18, peak, x) * ramp(291, 175, x)
    front = ramp(-35, 39, z) * ramp(1190, 1255, y)
    neck = 1 - ramp(1270, 1306, y) * ramp(122, 66, x)
    arm = reach * front * neck * ramp(1316, 1306, y)

    # Two short rows beneath the collarbone would otherwise stand proud
    # of the strap. Compensate only for the part the broad pass missed.
    collar = ramp(16, 67, x) * ramp(111, 79, x)
    collar *= ramp(1248, 1285, y) * ramp(1305, 1288, y) * ramp(7, 38, z)
    crest = ramp(51, 73, x) * ramp(98, 80, x)
    crest *= ramp(1278, 1291, y) * ramp(1304, 1292, y) * ramp(12, 41, z)
    return arm + collar * np.maximum(0., 10.1 - .70 * reach) + 3.15 * crest


def rear_inset(points):
    """Bring the rear deltoid into the line of the upper back."""
    signed, y, z = points.T
    x = abs(signed)
    width = ramp(68, 120, x) * ramp(256, 174, x)
    height = ramp(1168, 1212, y) * ramp(1316, 1277, y)
    # Smooth positive part of the depth beyond the shoulder blade.
    # Keep some of the original curvature even over the highest point.
    excess = -z - 90
    inset = 2 + .34 * (excess + np.hypot(excess, 6))
    return inset * width * height * ramp(-50, -86, z)


# Bind-space control points along the two armholes. Fitted to the smooth
# arc through the existing shirt edge in the two standing 45 degree views.
# Each correction also applies to every UV copy at the same location.
SLEEVE = {
    44: .92, 49: .65, 53: .78, 57: .65, 65: 1.49, 68: 2.38,
    7162: .55, 7165: .97, 7167: .33, 7173: 1.49, 7177: 2.75, 7179: 1.55,
}


# Final deltoid-to-chest transition. Each Body index anchors an (x, y, z)
# displacement in bind-space mm from the two passes above (e3e8838d).
# Fit the sleeve in 891dfabb's standing pose against the arm tangent 150–205
# mm below each shoulder, then map the corrections back through skinning.
# Constrain the underarm triangles across 14 lesson frames, including the
# app's dynamic upper-arm taper. The GLB's original weights stay untouched.
# Store these sculpt controls here so rebuilding needs no runtime pose code.
ANTERIOR = {
    19: (-0.279, -0.298, -0.274),
    21: (-2.336, -2.105, -1.018),
    23: (-6.141, -4.937, -3.361),
    27: (-9.054, -7.077, -5.585),
    31: (-7.778, -5.596, -3.044),
    33: (-5.068, -5.433, -1.501),
    34: (-3.774, -5.256,  0.173),
    35: (-2.537, -2.991,  0.280),
    40: (-2.528, -2.081, -0.125),
    44: (-4.310, -2.498, -0.291),
    49: (-6.386, -3.030, -1.824),
    53: (-3.054, -3.614, -2.719),
    56: (-4.694,  2.197, -1.888),
    57: (-4.310, -3.298, -1.404),
    58: (-2.103, -0.883, -1.374),
    62: (-1.920, -0.993, -0.016),
    64: (-1.313, -0.084, -0.061),
    65: (-2.889, -0.354, -0.624),
    68: (-2.429,  0.543, -3.408),
    71: (-1.949, -0.022, -1.508),
    74: (-1.329, -0.543, -0.719),
    76: (-1.138, -0.891, -0.199),
    101: (-0.056,  0.046, -0.292),
    102: (-0.359,  0.125, -0.566),
    104: (-3.923, -0.400, -1.290),
    105: (-3.334, -0.814, -0.535),
    107: (-3.248, -1.426, -1.877),
    108: (-1.308, -1.882, -0.981),
    110: (-0.652, -1.080, -0.380),
    112: (-0.415, -0.671, -0.933),
    114: (-0.024, -0.415, -0.458),
    145: (-0.014,  0.020, -0.175),
    146: (-0.345, -0.753, -0.476),
    148: (-4.812, -5.388, -2.053),
    149: (-15.898, -10.072, -5.763),
    150: (-17.605, -12.444, -4.291),
    152: (-13.552, -15.577,  0.079),
    153: (-7.420, -11.851,  3.566),
    154: (-3.361, -7.742,  0.859),
    155: (-2.929, -3.453, -4.977),
    157: (-0.091,  0.053, -0.145),
    159: (-0.414,  0.096, -0.225),
    161: (-1.842, -0.578, -1.174),
    163: (-1.268, -0.532, -0.907),
    485: (-0.068,  0.143, -1.175),
    488: ( 0.020,  0.028, -0.453),
    490: (-6.109, -10.084, -3.300),
    492: (-8.041, -5.910, -5.185),
    494: (-6.608, -0.939,  1.266),
    495: (-5.765, -1.059, -1.819),
    497: (-0.855, -1.704,  0.362),
    499: (-1.397, -3.410, -2.068),
    500: (-2.362, -5.356, -0.192),
    682: (-0.787, -0.309, -0.354),
    702: (-0.394,  0.290, -1.050),
    703: (-0.822, -0.116, -1.623),
    704: (-0.561, -0.256, -0.751),
    705: (-0.882, -0.380, -0.639),
    707: (-1.157, -0.660, -0.314),
    734: (-0.561,  0.587, -1.717),
    736: (-1.804,  0.076, -4.457),
    737: (-1.284, -0.576, -2.067),
    739: (-1.757, -0.879, -1.244),
    743: (-0.835, -0.716, -0.049),
    776: (-1.884, -1.283, -12.437),
    777: (-2.214, -1.595, -5.562),
    781: (-1.689, -0.981, -1.061),
    3666: (-0.497, -0.419,  0.260),
    3667: (-0.967, -0.655,  0.044),
    3669: (-0.728, -0.603, -0.187),
    3671: (-1.140, -0.965, -0.553),
    3672: (-1.210, -2.327, -0.902),
    3674: (-1.273, -0.062, -2.754),
    3675: (-1.715,  0.122, -0.930),
    3676: (-1.138, -0.028, -0.424),
    3943: ( 0.027, -0.287, -0.386),
    4116: (-0.186, -1.471, -0.708),
    7148: ( 0.169, -0.512,  0.042),
    7149: ( 1.849, -2.722,  0.658),
    7150: ( 6.851, -5.302, -2.532),
    7151: ( 9.278, -5.505, -5.344),
    7152: (10.595, -7.003, -4.011),
    7153: ( 8.020, -6.398, -2.327),
    7154: ( 4.950, -4.402, -2.969),
    7155: ( 2.799, -2.594, -1.323),
    7159: ( 1.158, -0.901,  0.044),
    7161: ( 2.346, -1.587,  0.034),
    7162: ( 5.053, -2.347, -1.072),
    7164: ( 7.213, -3.358, -1.993),
    7165: ( 4.895, -2.270, -2.375),
    7166: ( 3.314, -1.128, -3.085),
    7167: ( 2.302, -0.499, -3.177),
    7171: ( 0.972, -0.780,  0.347),
    7173: ( 0.625, -0.345,  0.258),
    7175: ( 1.638, -0.518,  0.301),
    7177: ( 3.141, -0.803, -1.657),
    7179: ( 2.024, -0.168, -2.612),
    7180: ( 1.350, -0.584, -0.936),
    7181: ( 1.087, -0.660, -0.510),
    7185: ( 0.328, -0.228,  0.127),
    7202: (-0.045, -0.019, -0.267),
    7204: ( 0.127, -0.029, -0.534),
    7205: ( 3.658, -0.775, -0.625),
    7206: ( 3.850, -1.436, -0.294),
    7208: ( 3.499, -3.001, -2.114),
    7209: ( 1.799, -2.204, -1.862),
    7211: ( 0.774, -1.533, -1.460),
    7214: ( 0.324, -0.713, -2.080),
    7218: (-0.069, -0.726, -2.071),
    7240: (-0.013, -0.009, -0.110),
    7241: ( 0.100, -0.973, -0.268),
    7243: ( 5.774, -7.161, -1.817),
    7244: (16.383, -14.911, -5.467),
    7245: (17.417, -17.793, -5.937),
    7246: (16.367, -17.249, -3.820),
    7248: ( 7.350, -14.589, -2.361),
    7249: ( 3.876, -8.652, -1.732),
    7250: ( 2.497, -3.000, -5.573),
    7253: ( 0.012,  0.016, -0.123),
    7255: ( 0.287,  0.045, -0.170),
    7256: ( 1.818, -0.759, -0.765),
    7258: ( 1.322, -0.773, -0.803),
    7544: (-0.100, -0.055, -1.178),
    7546: (-0.107, -0.036, -0.413),
    7548: ( 5.989, -11.699, -5.601),
    7550: (11.010, -8.017, -5.053),
    7552: ( 9.623, -4.358,  0.189),
    7553: ( 6.158, -2.581, -1.846),
    7555: ( 0.650, -2.248, -4.998),
    7557: ( 1.261, -4.020, -3.192),
    7559: ( 3.720, -8.762, -3.125),
    7735: ( 0.764, -0.249, -0.388),
    7758: ( 0.505,  0.434, -1.456),
    7760: ( 0.915, -0.107, -1.944),
    7761: ( 0.578, -0.305, -0.754),
    7762: ( 0.875, -0.334, -0.689),
    7763: ( 1.205, -0.539, -0.480),
    7794: ( 0.729,  0.994, -2.592),
    7796: ( 1.834,  0.156, -5.393),
    7797: ( 1.287, -0.601, -2.043),
    7798: ( 1.656, -0.696, -1.370),
    7799: ( 1.406, -0.615, -0.644),
    7830: ( 1.752, -1.127, -15.153),
    7832: ( 2.133, -1.536, -4.193),
    7833: ( 1.865, -0.777, -1.707),
    10721: ( 0.329, -0.319,  0.232),
    10722: ( 0.437, -0.367,  0.139),
    10723: ( 0.442, -0.358, -0.015),
    10724: ( 0.689, -1.416,  0.221),
    10726: ( 0.853, -2.710, -0.582),
    10727: ( 1.986, -1.107, -3.195),
    10728: ( 1.376, -0.124, -0.773),
    10729: ( 1.039, -0.105, -0.217),
    10970: (-0.208, -0.626, -0.772),
    11139: ( 0.115, -1.866, -2.884),
}


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def sculpt(position, normal, triangles):
    # Work on welded points without changing indices or skinning.
    p, index = np.unique(position.astype(float) * 1000, axis=0, return_inverse=True)
    index = index.ravel()
    faces = index[triangles]
    offset = setback(p)
    for i, mm in SLEEVE.items():
        offset[index[i]] += mm
    front = p.copy()
    front[:, 2] -= offset
    rear = rear_inset(p)
    assert not np.any((offset > 0) & (rear > 0))
    q = front.copy()
    q[:, 2] += rear
    change = np.zeros_like(p)
    for i, xyz in ANTERIOR.items():
        change[index[i]] = xyz
    revised = q + change
    adjust = np.any(change[index] != 0, axis=1)
    moved = ((offset + rear)[index] > 0) | adjust

    def field(xyz):
        a, b, c = xyz[faces].transpose(1, 0, 2)
        area = np.cross(b - a, c - a)
        summed = np.zeros_like(xyz)
        for column in faces.T:
            np.add.at(summed, column, area)
        return unit(summed)[index[moved]]

    # Start with the two previous passes, including their UV split normals.
    # Rotate each shading normal by the change in area-weighted direction.
    anterior = offset[index[moved]] > 0
    u = field(p)
    v = np.where(anterior[:, None], field(front), field(q))
    # Limit sharp normal changes at the moving underarm.
    delta = np.zeros_like(p)
    local = adjust[moved]
    delta[index[adjust]] = (field(revised) - field(q))[local]
    pairs = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    edges = np.unique(np.sort(pairs, axis=1), axis=0)
    mask = np.any(change != 0, axis=1)
    a, b = edges[mask[edges].any(axis=1)].T
    w = 1 / np.maximum(np.linalg.norm(q[a] - q[b], axis=1), 4)
    den = np.bincount(np.r_[a, b], weights=np.r_[w, w], minlength=len(q))
    for _ in range(3):
        blend = np.zeros_like(delta)
        np.add.at(blend, a, w[:, None] * delta[b])
        np.add.at(blend, b, w[:, None] * delta[a])
        delta[mask] = .42 * delta[mask] + .58 * blend[mask] / den[mask, None]
    v[local] = unit(v[local] + delta[index[adjust]])
    axis = np.cross(u, v)
    cosine = (u * v).sum(axis=1, keepdims=True)
    assert np.all(cosine > 0)
    n = normal[moved].astype(float)
    turn = np.cross(axis, n)
    normal[moved] = unit(n + turn + np.cross(axis, turn) / (1 + cosine))
    position[moved] = revised[index[moved]] / 1000


def build(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Expected the 0.20.140 Luna GLB (ea26e3fe)")
    if src.resolve() == dst.resolve():
        raise ValueError("Use a separate output file")
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"

    body = prim(g, "Body")
    attr = body["attributes"]
    position = read(g, attr["POSITION"]).copy()
    normal = read(g, attr["NORMAL"]).copy()
    sculpt(position, normal, read(g, body["indices"]).reshape(-1, 3))
    write_dense(g, attr["POSITION"], position)
    write_dense(g, attr["NORMAL"], normal)

    # Reuse the exact painted seam. The shoulder edit must leave the jaw
    # fully welded and every other payload (including the lip patch) intact.
    views = g.views.copy()
    pairs, gap = weld(g)
    assert pairs and gap == 0 and g.views == views
    parts.append(patch)
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    build(Path(sys.argv[1]), Path(sys.argv[2]))
