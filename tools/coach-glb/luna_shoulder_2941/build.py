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
    moved = (offset + rear)[index] > 0

    def field(xyz):
        a, b, c = xyz[faces].transpose(1, 0, 2)
        area = np.cross(b - a, c - a)
        summed = np.zeros_like(xyz)
        for column in faces.T:
            np.add.at(summed, column, area)
        return unit(summed)[index[moved]]

    # Rotate the original shading normals through the exact change of the
    # area-weighted surface normal. Keep the previous smoothing at UV splits.
    # Retain the approved front pass even on triangles spanning both masks.
    anterior = offset[index[moved]] > 0
    u = field(p)
    v = np.where(anterior[:, None], field(front), field(q))
    axis = np.cross(u, v)
    cosine = (u * v).sum(axis=1, keepdims=True)
    assert np.all(cosine > 0)
    n = normal[moved].astype(float)
    turn = np.cross(axis, n)
    normal[moved] = unit(n + turn + np.cross(axis, turn) / (1 + cosine))
    position[moved, 2] = q[index[moved], 2] / 1000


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
