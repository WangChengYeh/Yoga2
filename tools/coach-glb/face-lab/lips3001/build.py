"""Local, additive lip fields for the seven-channel J3b rig. Units are mm."""

import sys, hashlib
from pathlib import Path
import numpy as np
from luna_mouth import parts, points
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix


def smooth(x):
    t = np.clip(x, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def field(q, p, dx, yL, yR, zmid, zside, opening, teeth=False):
    x, y, z = q.T
    t = (x - 0.62) / 24.14
    d = abs(t)
    fall = (
        smooth((47 - abs(x - 0.62)) / 18)
        * smooth((y - 1412) / 14)
        * smooth((1451 - y) / 10)
        * smooth((z - 36) / 24)
    )
    # Restrict differential opening to the inner lips, fading into both cheeks.
    rel = np.clip((p[:, 1] - 1434.44) / 9.03, -0.50, 0.50)
    bell = np.maximum(0.0, 1.0 - np.abs(t) ** 2) ** 2
    if teeth:
        rel = np.full(len(q), 0.17)
    lift = np.where(t > 0, yR, yL) * smooth((d - 0.11) / 0.93)
    if opening > 0 and dx < -1:
        lift += 1.0 * np.minimum(d, 1) ** 3 - 0.9 * np.exp(-(((d - 0.33) / 0.24) ** 2))
        rel = np.full(len(q), 0.35) if teeth else rel
    profile = np.maximum(0.0, 1.0 - d**2)
    u = np.clip(t, -1, 1)
    result = np.stack(
        [dx * u, lift + opening * bell * rel, zmid * profile + zside * (1 - profile)],
        axis=1,
    )
    if dx < -2:
        a, b, c, h, j, k, r = (
            (0.23, -3, 1.6284, -0.1531, -0.5181, 3, -0.7319)
            if opening > 2
            else (0.17, -3, 0.7189, -0.0154, 1.7556, 3, -0.6142)
        )
        result[:, 0] += u * (a + profile * (b + c * u * u))
        result[:, 2] += profile * (h + j * u * u + k * u**4)
        result[:, 1] += u * u * profile * r
    # Exclude the V6 jaw-to-neck transition from the mouth field.
    fall *= 1 - smooth((1428 - y) / 10) * smooth((abs(x) - 26) / 8)
    return fall[:, None] * result


pars = {
    -1: [0, -0.56, -1.36, 0.37, 0, 0],
    2: [0, -0.55, -0.55, 0.36, 0, 0],
    3: [-3.35, -4.68, -4.98, 5.47, -0.8, 4.36],
    4: [-4.63, -4.32, -4.60, 6.78, -1.0, 1.2],
    6: [-1.48, -2.22, -2.55, 0.76, 0, 0],
}


def build(src, dst):
    if (
        hashlib.sha256(src.read_bytes()).hexdigest()
        != "ba30d30dc93d6bb144579f726c211cd67176949bf09d080becfefa8fe550d0d4"
    ):
        raise ValueError("Expected #2954 cheek correction")
    if src.resolve() == dst.resolve():
        raise ValueError("Keep the original")
    g = Glb(src)
    for i, (name, part) in enumerate(list(parts(g))):
        if i in (15, 20):
            uv = part["attributes"]["TEXCOORD_0"]
            coords = read(g, uv).copy() * 4096
            u, v = coords.T
            coords[:, 1] -= 8 * np.exp(-(((u - 734) / 30) ** 2) - ((v - 64) / 22) ** 2)
            write_dense(g, uv, coords / 4096)
        if i not in (0, 1, 15, 16):
            continue
        shut = points(g, part) * 1000
        rest = points(g, part, (0, 0)) * 1000
        for j, params in pars.items():
            a = (part["attributes"] if j < 0 else part["targets"][j])["POSITION"]
            delta = field(shut, rest, *params, teeth=(i == 16))
            # Thin inner cheek wall follows the shared lip-side endpoint.
            if i == 1:
                delta[[20682, 20685]] = delta[21233]
            if i in (15, 16):
                pairs = cKDTree(np.c_[shut, rest]).query_pairs(
                    0.00012, output_type="ndarray"
                )
                _, labels = connected_components(
                    coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(shut),) * 2),
                    directed=False,
                )
                for col in range(3):
                    delta[:, col] = (
                        np.bincount(labels, weights=delta[:, col]) / np.bincount(labels)
                    )[labels]

            if not delta.any():
                continue
            result = read(g, a) + delta * 0.001
            (write_dense if j < 0 else write_sparse)(g, a, result.astype("<f4"))
    save_compact(g, dst)


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
