from build2952 import *
from measure import Model, unit
from scipy.interpolate import PchipInterpolator

src, dst = map(Path, sys.argv[1:3])
m = Model(src)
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
    mask = (t > 0.57) & (t < 0.94) & (p[:, 0] * a[0] > 0)
    z = (p[mask] - a) @ v
    scale = PchipInterpolator(
        [0.57, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.94],
        [0, 0.2, 2.7, 5.7, 6.5, 5.6, 3, 0.7, 0],
    )(t[mask])
    r[mask] -= np.outer(scale * (np.clip((z - 13) / 52, -1, 1) * 0.50 - 0.13), v)
n = read(g, nor).copy()
transport(p, r, tri, n)
g.set_acc(nor, n)
out = (r / 1000).astype("<f")
g.set_acc(pos, out)
g.j["accessors"][pos].update(min=out.min(0).tolist(), max=out.max(0).tolist())
save_compact(g, dst)
