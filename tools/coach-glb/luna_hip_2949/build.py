from pathlib import Path
import sys, hashlib
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, prim, read
from luna_willow.compact import save_compact
from refine import refine


def smooth(a, b, t):
    r = np.clip((t - a) / (b - a), 0, 1)
    return r * r * (3 - 2 * r)


def reshape(p, W):
    x, y, z = p.T
    X = abs(x)
    # Foot and toe both rotate about the recorded bind centres.
    for side, shin, foot, toe, pivot in [
        (x > 0, 2, 3, 4, 96.15),
        (x < 0, 6, 7, 8, 96.72),
    ]:
        ids = side & (y < 100) & (z > pivot - 20)
        t = smooth(-20, 15, z[ids] - pivot)
        W[ids] = 0
        W[ids, foot] = 1 - t
        W[ids, toe] = t
        ids = side & (y < 160) & (z < -25)
        blend = smooth(-25, -59, z[ids])
        diff = blend * (1 - smooth(26, 110, y[ids]) - W[ids, foot])
        W[ids, foot] += diff
        W[ids, shin] -= diff
    # Posteromedial contour
    d = np.exp(-(((y - 496) / 28) ** 2)) * smooth(79, 37, X)
    p[:, 0] += np.sign(x) * d * 3.1
    p[:, 2] += d * 6 * smooth(-28, -76, z)
    d = np.exp(-(((y - 446) / 30) ** 2)) * smooth(103, 52, X) * smooth(-22, -67, z)
    p[:, 2] -= d * 13
    p[:, 0] -= np.sign(x) * np.exp(-(((y - 404) / 32) ** 2)) * smooth(72, 45, X) * 7
    # Smooth distribution on the back of both thighs.
    ids = np.where((y > 660) & (y < 960) & (z < -65) & (X < 182))[0]
    mix = (
        smooth(-65, -112, z[ids]) * smooth(660, 733, y[ids]) * smooth(960, 871, y[ids])
    )
    dist, nb = cKDTree(p[ids]).query(p[ids], k=70)
    K = np.exp(-((dist / 36) ** 2))
    K /= K.sum(1)[:, None]
    W[ids] += mix[:, None] * ((W[ids][nb] * K[:, :, None]).sum(1) - W[ids])
    # Posterior contour smoothing in the gluteal region.
    ix = np.where((y > 690) & (y < 953) & (z < -64) & (X < 178))[0]
    dist, nb = cKDTree(p[ix]).query(p[ix], k=52)
    K = np.exp(-((dist / 23) ** 2))
    K /= K.sum(1)[:, None]
    blend = (
        smooth(704, 769, y[ix])
        * smooth(929, 858, y[ix])
        * smooth(-86, -116, z[ix])
        * smooth(162, 115, X[ix])
    )
    p[ix] += blend[:, None] * 0.55 * ((p[ix][nb] * K[:, :, None]).sum(1) - p[ix])
    # Gradual redistribution of gluteal fold
    r = (
        np.exp(-(((y - 764) / 45) ** 2))
        * smooth(-52, -112, z)
        * smooth(95, 44, X)
        * smooth(0, 29, X)
    )
    for bone, side in [(1, x > 0), (5, x <= 0)]:
        delta = r * side * (-0.026)
        W[:, bone] += delta
        W[:, 0] -= delta
    p[:, 2] += (
        4
        * np.exp(-(((y - 812) / 22) ** 2) - ((X - 95) / 32) ** 2)
        * smooth(-89, -119, z)
    )
    k = (
        smooth(55, 10, X)
        * smooth(738, 788, y)
        * smooth(835, 770, y)
        * smooth(702, 755, y)
    )
    for bone in [1, 5]:
        delta = k * smooth(-22, -72, z) * 0.16 * 0.5
        W[:, bone] += delta
        W[:, 0] -= delta
    p[:, 2] += (
        3
        * np.exp(-(((y - 702) / 47) ** 2) - ((X - 56) / 35) ** 2)
        * smooth(-62, -93, z)
    )
    fold = np.exp(-(((y - 778) / 24) ** 2) - ((X - 37) / 25) ** 2) * smooth(
        -90, -115, z
    )
    p[:, 1] += 2 * fold
    p[:, 2] += 2 * fold
    p[:, 0] += (
        np.sign(x)
        * 4
        * np.exp(-(((y - 705) / 45) ** 2) - ((X - 56) / 38) ** 2)
        * smooth(-54, -86, z)
    )
    # The extra edge loops alter the app's hip smoothing. Keep more of the
    # outer thigh on the pelvis through the transition to the straight leg.
    outer = (
        (0.115 - 0.028 * (x > 0) * np.exp(-(((y - 815) / 30) ** 2)))
        * smooth(110, 154, X)
        * np.exp(-(((y - 871) / 78) ** 2))
        * smooth(665, 740, y)
        * smooth(959, 910, y)
    )
    outer += (
        0.066
        * smooth(120, 157, X)
        * np.exp(-(((y - 761) / 32) ** 2))
        * smooth(-35, 18, z)
        * smooth(682, 725, y)
        * smooth(853, 821, y)
    )
    for bone, side in [(1, x > 0), (5, x < 0)]:
        share = np.minimum(outer, W[:, bone].clip(0)) * side * (W[:, 0] > 0)
        W[:, bone] -= share
        W[:, 0] += share
    return p, W


def transport(old, new, faces, normals):
    # Rotate authored normals with the surface. Weld UV siblings for averaging.
    def area(p):
        a, b, c = p[faces].transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    before, after = area(old), area(new)
    assert np.all((before * after).sum(1) > 0), "Reversed triangle"
    _, label = np.unique(old.round(4), axis=0, return_inverse=True)
    label = label.ravel()

    def field(raw):
        total = np.zeros_like(old)
        for i in range(3):
            np.add.at(total, label[faces[:, i]], raw)
        return total[label] / np.maximum(
            1e-12, np.linalg.norm(total[label], axis=1)[:, None]
        )

    u, v = field(before), field(after)
    active = np.linalg.norm(u - v, axis=1) > 1e-6
    axis = np.cross(u[active], v[active])
    delta = np.cross(axis, normals[active])
    normals[active] += (
        delta + np.cross(axis, delta) / (1 + (u[active] * v[active]).sum(1))[:, None]
    )


def build(src, dst):
    if src.resolve() == dst.resolve():
        raise ValueError("Choose a separate output file")
    assert (
        hashlib.sha256(src.read_bytes()).hexdigest()
        == "2e3760e77a5e7a4e86e75a8fbc13eb9ae696bfb5b05621a30aad668ae723504d"
    )
    g = Glb(src)
    q = prim(g, "Body")
    a = q["attributes"]
    A = {name: read(g, i) for name, i in a.items()}
    p = A["POSITION"].astype(float) * 1000
    f = read(g, q["indices"]).reshape(-1, 3)
    original = len(p)
    F, I, S = refine(p, f, A["TEXCOORD_0"])
    L = F.max().item() + 1
    W = np.zeros((len(p), len(g.j["skins"][0]["joints"])))
    np.add.at(W, (np.arange(len(p))[:, None], A["JOINTS_0"]), A["WEIGHTS_0"])
    W = np.resize(W, (L, W.shape[1]))
    W[I] = W[S].mean(1)
    for key, r in A.items():
        arr = np.resize(r, (L, r.shape[1]))
        v = r[S].mean(1)
        if key == "NORMAL":
            v /= np.linalg.norm(v, axis=1, keepdims=True)
        arr[I] = v if r.dtype.kind == "f" else v.round()
        A[key] = arr
    p = A["POSITION"].astype(float) * 1000
    P, U = reshape(p.copy(), W.copy())
    fixed = p[:, 1] > 960
    P[fixed], U[fixed] = p[fixed], W[fixed]
    # Keep the inside fold attached to the near thigh during abduction.
    x, y, z = P.T
    X = abs(x)

    def bump(a, b, c, dx, dy, dz):
        return np.exp(
            -(((X - a) / dx) ** 2) - ((y - b) / dy) ** 2 - ((z - c) / dz) ** 2
        )

    sh = 0.026 * bump(16, 797, -117, 15, 18, 22) * np.sign(x) * smooth(0, 8, X)
    move = np.where(
        (U[:, 1] > 0) & (U[:, 5] > 0) & (abs(sh) > 1e-7),
        np.clip(sh, -U[:, 1], U[:, 5]),
        0,
    )
    U[:, 1] += move
    U[:, 5] -= move
    # Round the outside transition on the bent leg without widening the hip.
    k = 0.03 * bump(170, 790, 13, 24, 27, 23) + 0.093 * bump(7, 810, -119, 12, 13, 16)
    for s, b in [(-1, 5), (1, 1)]:
        mask = (x * s > 0) & (U[:, b] > 0) & (U[:, 0] > 0) & (abs(k) > 1e-7)
        delta = np.where(mask, np.clip(k, -U[:, b], U[:, 0]), 0)
        U[:, b] += delta
        U[:, 0] -= delta
    v = 5.6 * bump(170, 791, 13, 24, 27, 23)
    P[:, 2] += np.where(v > 1e-6, v, 0)
    transport(p, P, F, A["NORMAL"])
    ids = np.union1d(I, np.where((W != U).any(1))[0])
    best = np.argsort(-U[ids], axis=1, kind="stable")[:, :4]
    weight = U[ids[:, None], best].clip(0)
    A["JOINTS_0"][ids] = np.where(weight > 0, best, 0)
    A["WEIGHTS_0"][ids] = weight / weight.sum(1)[:, None]
    A["POSITION"] = (P / 1000).astype("f")
    for name, i in a.items():
        r = A[name]
        acc = g.j["accessors"][i]
        acc["count"] = L
        g.views[acc["bufferView"]] = r.tobytes()
        if "min" in acc:
            acc.update(min=r.min(0).tolist(), max=r.max(0).tolist())
    for t in q["targets"]:
        assert not np.any(read(g, t["POSITION"])[I[I < original]])
        g.j["accessors"][t["POSITION"]]["count"] = L
    g.views[g.j["accessors"][q["indices"]]["bufferView"]] = F.astype(f.dtype).tobytes()
    from waist import pad

    pad(g)
    save_compact(g, dst)


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
