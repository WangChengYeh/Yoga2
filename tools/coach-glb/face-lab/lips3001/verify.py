import json, sys
import numpy as np
from luna_mouth import parts
from weld_seam import Glb, read
from measure import surface, measure


def geom(g, q):
    return np.array(
        [read(g, t["POSITION"]) for t in [q["attributes"], *q["targets"]]], float
    )


def normals(a, f):
    x, y, z = a[f].transpose(1, 0, 2)
    return np.cross(y - x, z - x)


def check(before, after, samples):
    failed = False
    for i, ((n, p), (n2, q)) in enumerate(
        zip(parts(before), parts(after), strict=True)
    ):
        a = geom(before, p)
        b = geom(after, q)
        if np.array_equal(a, b):
            continue
        f = read(before, p["indices"]).reshape(-1, 3)
        f = f[np.any(np.any(a != b, (0, 2))[f], axis=1)]
        vert, f = np.unique(f, return_inverse=True)
        f = f.reshape(-1, 3)
        a = a[:, vert].reshape(8, -1)
        b = b[:, vert].reshape(8, -1)
        bad = np.zeros(len(f), int)
        for w in samples:
            u, v = [
                normals(np.einsum("i,ij->j", np.r_[1, w], m).reshape(-1, 3), f)
                for m in (a, b)
            ]
            bad += (np.sum(u * v, 1) <= 0) & (np.linalg.norm(u, axis=1) > 1e-12)
        failed |= bool(bad.any())
        print(
            i,
            n,
            "flips",
            np.count_nonzero(bad),
            vert[f[bad > 0]][:4].tolist(),
            flush=True,
        )
    if failed:
        raise SystemExit("Triangle inversion")


def limits(g, data):
    a = surface(g)
    m = measure(a, data["frames"])
    assert np.max(abs(m[:, 0] - 107.1)) <= 1.07
    assert np.max(abs(m[:, 3] - m[:, 4])) <= 0.5
    assert np.max(m[:, 3:5] - m[0, 3:5]) <= 1.0
    assert m[:, 6].min() > -0.01
    r = {key: measure(a, w)[0] for key, w in data["rows"].items()}
    assert r["rest"][2] < 0.01 and 4.7 <= r["aa"][2] <= 5.2
    assert r["oh"][1] <= 40 and r["oh"][2] >= 8
    assert r["ou"][1] <= 38 and 4 <= r["ou"][2] <= 6
    assert 6 <= r["accent"][2] <= 6.1
    print(
        len(m),
        "frames, perimeter",
        m[:, 0].min(),
        m[:, 0].max(),
        "corner difference",
        abs(m[:, 3] - m[:, 4]).max(),
        "lift",
        (m[:, 3:5] - m[0, 3:5]).max(),
        flush=True,
    )


if __name__ == "__main__":
    a, b = map(Glb, sys.argv[1:3])
    data = json.load(open(sys.argv[3]))
    limits(b, data)
    check(a, b, list(data["rows"].values()) + data["frames"])
