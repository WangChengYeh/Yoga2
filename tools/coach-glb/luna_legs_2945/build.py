"""Refine Luna's lower legs from the merged #2942 GLB, in T-pose millimetres."""

from pathlib import Path
from hashlib import sha256
import sys

import numpy as np
from scipy.interpolate import CubicSpline

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, prim, read, write_dense
from luna_willow.compact import save_compact

SOURCE = "c6d6ec2e2d543df1bcb4d7dced0f0c8b82898694e800770f4fe4d69d1ef5f511"


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(p):
    x, y, z = p.T
    result = p.copy()

    def curve(h, v):
        return CubicSpline(h, v, bc_type="clamped")(np.clip(y, h[0], h[-1]))

    # Re-centre each taper about the leg, not the body midline.
    axis = curve([120, 250, 335, 400, 445, 540], [105, 100, 97, 92, 89, 84])
    width = curve(
        [165, 245, 290, 335, 370, 406, 430], [0, 0.035, 0.061, 0.074, 0.06, 0.025, 0]
    )
    result[:, 0] -= width * (x - 0.85 - np.sign(x - 0.85) * axis)
    heel = curve([32, 49, 70, 92, 120, 160], [-13.5, -10.5, 1, 6, 6, 0])
    # Blend the back of the knee into the distal thigh. Preserve fullness
    # above the bend so the medial contour stays smooth in triangle pose.
    back = curve(
        [140, 180, 230, 280, 330, 365, 410, 445, 472, 532, 600],
        [0, 4, 11, 17, 21, 21, 18, 16.7, 11, -3.5, 0],
    )
    # Spread the lower rim of the patella over the existing rings.
    shin = curve([368, 400, 423, 442, 461, 481], [0, 3, 4, -2, -1, 0])
    result[:, 2] += (
        heel * smooth(14, -56, z)
        + back * smooth(-10, -90, z)
        + shin * smooth(-5, 23, z)
    )
    result[y >= 600] = p[y >= 600]
    return result


def build(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE or src.resolve() == dst.resolve():
        raise ValueError("Supply the #2942 original and a separate output")
    g = Glb(src)
    body = prim(g, "Body")
    attrs = body["attributes"]
    p = read(g, attrs["POSITION"]).astype(float) * 1000
    q = warp(p)
    changed = np.any(p != q, axis=1)
    assert not np.any(changed & (p[:, 1] >= 600))
    assert np.array_equal(p[:, 1], q[:, 1])
    assert not np.any(changed & (p[:, 1] < 45) & (p[:, 2] >= 14))
    # Rows are derivatives with respect to input coordinates, hence J.T.
    jac = np.stack(
        [(warp(p + h) - warp(p - h)) / 0.02 for h in 0.01 * np.eye(3)], axis=1
    )
    assert np.min(np.linalg.det(jac)) > 0.45
    normal = read(g, attrs["NORMAL"]).copy()
    n = np.linalg.solve(jac[changed], normal[changed, :, None])[:, :, 0]
    normal[changed] = n / np.linalg.norm(n, axis=1, keepdims=True)
    write_dense(g, attrs["POSITION"], (q / 1000).astype("f"))
    write_dense(g, attrs["NORMAL"], normal)
    save_compact(g, dst)


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
