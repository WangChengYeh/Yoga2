from build2952 import *
from measure import Model, unit
from scipy.interpolate import PchipInterpolator

src, dst = map(Path, sys.argv[1:3])
m = Model(src)
assert m.sha == "cdbdb6993d3e589d10ac7c97e1e4b1c53fd71a30ac00827e06ca6c6a75527196"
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
    mask = (t > 0.39) & (t < 0.95) & (p[:, 0] * a[0] > 0)
    cuts = [0.39, 0.495, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.93, 0.95]
    for axis, amount in [
        (u, [0, -0.62, 1.8, 4.6, 3.9, 3, 2.9, 2.8, 2.4, 1.8, 0.55, 0]),
        (v, [0, -1.35, 3.9, 8.7, 7.4, 5.4, 3.6, 2, 1, 0, 0, 0]),
    ]:
        z = (p[mask] - a) @ axis
        scale = PchipInterpolator(cuts, amount)(t[mask])
        r[mask] -= np.outer(
            scale * 0.5 * np.clip((z - (13 if axis is v else 0)) / 52, -1, 1), axis
        )
n = read(g, nor).copy()
transport(p, r, tri, n)
g.set_acc(nor, n)
out = (r / 1000).astype("<f")
g.set_acc(pos, out)
g.j["accessors"][pos].update(min=out.min(0).tolist(), max=out.max(0).tolist())
save_compact(g, dst)
