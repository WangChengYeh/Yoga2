from build2952 import *
from measure import Model, unit
from scipy.interpolate import PchipInterpolator

src, dst = map(Path, sys.argv[1:3])
m = Model(src)
assert m.sha == "cdba64ae50233e5d0f0767fe3b6690bb2ba3f5b1514ee4f8316b26e17c474878"
g = Glb(src)
q = prim(g, "Body")
pos, nor = [q["attributes"][l] for l in ("POSITION", "NORMAL")]
p = read(g, pos).astype(float) * 1000
tri = read(g, q["indices"]).reshape(-1, 3)
r = p.copy()
for side in ["Left", "Right"]:
    a = m.joints[side + "UpLeg"]
    b = m.joints[side + "Leg"]
    n = unit(b - a)
    u = unit([1, 0, 0] - n * n[0])
    v = np.cross(n, u)
    t = (p - a) @ n / np.linalg.norm(b - a)
    mask = (t > 0.18) & (t < 1.19) & (p[:, 0] * a[0] > 0)
    cuts = [
        0.18,
        0.32,
        0.42,
        0.5,
        0.55,
        0.6,
        0.65,
        0.7,
        0.75,
        0.8,
        0.85,
        0.9,
        0.95,
        1,
        1.055,
        1.12,
        1.19,
    ]
    for axis, amount in [
        (u, [0, 3, 5, 4, 2, -1, -3, -4, -5, -5, -4, -2, -1, 0, 0, 0, 0]),
        (v, [0, 7, 12, 11, 5, -1, -7, -12, -15, -17, -17, -17, -5, 4, 4, 1, 0]),
    ]:
        z = (p[mask] - a) @ axis
        scale = PchipInterpolator(cuts, amount)(t[mask])
        weight = np.clip((z - (13 if axis is v else 0)) / 56, -1, 1) * 0.5
        if axis is v:
            weight += 0.25
        r[mask] += np.outer(scale * weight, axis)
n = read(g, nor).copy()
transport(p, r, tri, n)
g.set_acc(nor, n)
out = (r / 1000).astype("<f")
g.set_acc(pos, out)
g.j["accessors"][pos].update(min=out.min(0).tolist(), max=out.max(0).tolist())
save_compact(g, dst)
