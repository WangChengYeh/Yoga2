from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from weld_seam import Glb, read, write_dense, write_sparse
from luna_mouth import parts, points, IDLE
from luna_willow.compact import save_compact

d = Path(__file__).resolve().parent
before = Glb("public/models/luna-v2.glb")
g = Glb(d.parent / "Luna-arc-v6.glb")


def write(i, a):
    (write_sparse if "sparse" in g.j["accessors"][i] else write_dense)(
        g, i, a.astype("f")
    )


for k, (_, p) in enumerate(parts(g)):
    a = p["attributes"]
    if k == 9:
        for i in [a["POSITION"], a["NORMAL"], *[t["POSITION"] for t in p["targets"]]]:
            write(i, read(before, i))
    if k in (15, 16):
        # Preserve the original sub-micron separation of the folded lip and tooth rows.
        ref = points(before, p, IDLE)
        b = points(g, p, IDLE)
        pair = cKDTree(ref).query_pairs(0.00001, output_type="ndarray")
        nc, index = connected_components(
            coo_matrix((np.ones(len(pair)), pair.T), shape=(len(b), len(b))),
            directed=False,
        )
        shift = np.array(
            [np.bincount(index, v) / np.bincount(index) for v in (b - ref).T]
        ).T
        i = p["targets"][1]["POSITION"]
        write(i, ref + shift[index] - read(g, a["POSITION"]))
        tri = read(g, p["indices"]).reshape(-1, 3)

        def area(x):
            a, b, c = x[tri].transpose(1, 0, 2)
            return np.cross(b - a, c - a)

        bad = (np.sum(area(ref) * area(points(g, p, IDLE)), axis=1) < 0) & (
            np.linalg.norm(area(ref), axis=1) > 1e-12
        )
        print(k, "flips", bad.sum())
    if k in (1, 15, 20):
        q = points(g, p, IDLE) * 1000
        w = np.clip((q[:, 2] - 42) / 13, 0, 1) * np.clip((1550 - q[:, 1]) / 14, 0, 1)
        n = read(g, a["NORMAL"]).astype(float)
        use = np.where(w > 0)[0]
        sub = q[use]
        dist = cKDTree(sub).sparse_distance_matrix(
            cKDTree(sub), 6.4, output_type="coo_matrix"
        )
        dist.data = np.exp(-0.5 * (dist.data / 3.1) ** 2)
        sm = dist @ n[use]
        sm /= np.maximum(1e-10, np.linalg.norm(sm, axis=1)[:, None])
        n[use] += 0.96 * w[use, None] * (sm - n[use])
        n[use] /= np.maximum(1e-10, np.linalg.norm(n[use], axis=1)[:, None])
        write(a["NORMAL"], n)
save_compact(g, d / "candidate.glb")
