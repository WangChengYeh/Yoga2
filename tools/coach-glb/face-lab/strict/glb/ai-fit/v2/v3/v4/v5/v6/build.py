from outline import *
from hashlib import sha256
from scipy.interpolate import CubicSpline
from weld_seam import write_dense, write_sparse
from luna_willow.compact import save_compact
from luna_mouth import STATES

assert (
    sha256(src.read_bytes()).hexdigest()
    == "4e89295c127bf7f9c477c628bc78aa23073d9ed8a1d211b62334e7d35b9b1a61"
)
g = Glb(src)
old = Glb(src)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Fit the profile in millimetres with a continuous radius from the chin pad.
mesh = load(src)
P, uv, r = curve(mesh, 90)
keep = (uv[:, 1] < 1421) & (uv[:, 0] > 32)


def polar(uv):
    z, y = uv.T
    return np.arctan2(1410 - y, z - 58), np.hypot(1410 - y, z - 58)


t0, r0 = polar(uv[keep])
target = np.array(
    [
        [82, 1420],
        [79.1, 1414],
        [78.45, 1410.8],
        [78.55, 1406],
        [78.2, 1401],
        [76.65, 1396.2],
        [73.5, 1392.2],
        [69, 1389.6],
        [63.5, 1388.5],
        [58, 1388.65],
        [49, 1390.3],
        [40, 1392.7],
        [35, 1393],
        [32, 1392.2],
    ]
)
t1, r1 = polar(target)
ts = np.linspace(-0.36, 2.42, 500)
change = blur(CubicSpline(t1, r1)(ts) - np.interp(ts, t0, r0), 4)


def side(a):
    x, y, z = a.T
    t, rho = polar(a[:, [2, 1]])
    f = (
        ease(-0.32, -0.09, t)
        * (1 - ease(2.15, 2.41, t))
        * ease(7, 16, rho)
        * (1 - ease(31, 42, rho))
        * (1 - ease(7, 39, abs(x - 1)))
        * ease(1364, 1380, y)
    )
    dr = np.interp(t, ts, change) * f
    return a + np.c_[x * 0, -np.sin(t) * dr, np.cos(t) * dr]


new = (side(mesh[0]), mesh[1])
# Shape both cheeks into the jaw with a smooth symmetric arc, keeping the nose and lips fixed.
fields = []
for angle in [0, 180]:
    p, v, _ = curve(new, angle)
    x, y = v.T
    j = (x > 0) & (y < 1450)
    u = x[j] - (1 if not angle else -1)
    knots = np.array([0, 10, 20, 30, 40, 46, 54, 60])
    h = np.array([1388.4, 1389.6, 1393.5, 1400.2, 1410.5, 1420, 1436, 1452])
    arc = CubicSpline(knots, h, bc_type=((1, 0), (1, 3)))
    uu = np.arange(-2, 54, 0.1)
    adj = arc(uu) - np.interp(uu, u[::-1], y[j][::-1])
    fields.append((uu, blur(adj, 20)))


def initial(p):
    a = side(p * 1000)
    x, y, z = a.T
    u = abs(x - 1)
    dy = np.where(x >= 1, np.interp(u, *fields[0]), np.interp(u, *fields[1]))
    band = (
        ease(1372, 1385, y)
        * (1 - ease(1410, 1430, y))
        * ease(13, 43, z)
        * ease(4, 21, u)
        * (1 - ease(42, 52, u))
    )
    a[:, 1] += dy * band
    return a / 1000


# Round the quarter-view transition, leaving the central profile alone.
m1 = (initial(mesh[0] / 1000) * 1000, mesh[1])
oblique = []


def radial(x, y):
    return np.arctan2(1410 - y, x - 44), np.hypot(1410 - y, x - 44)


tt = np.linspace(-0.36, 1.46, 300)
for deg, offset in [(45, 0.65), (135, -0.65)]:
    P, v, r = curve(m1, deg)
    uv = v[(v[:, 1] < 1425) & (v[:, 0] > 42)]
    t, rho = radial(uv[:, 0] - offset, uv[:, 1])
    guide = np.array(
        [
            [73.5, 1423],
            [71.8, 1417.5],
            [69, 1410.5],
            [66.4, 1404],
            [63.5, 1398.6],
            [59.8, 1394.3],
            [55.2, 1391.2],
            [49, 1389.1],
            [44, 1388.4],
            [40, 1388.75],
        ]
    )
    a, b = radial(*guide.T)
    oblique.append(blur(CubicSpline(a, b)(tt) - np.interp(tt, t, rho), 6))


def quarter(p):
    a = initial(p) * 1000
    x, y, z = a.T
    t, r = radial((abs(x - 0.92) + z) / np.sqrt(2), y)
    dr = np.where(x > 0.92, np.interp(t, tt, oblique[0]), np.interp(t, tt, oblique[1]))
    f = (
        ease(6, 14, abs(x - 1))
        * (1 - ease(33, 48, abs(x - 1)))
        * ease(48, 65, z)
        * ease(-0.34, -0.05, t)
        * (1 - ease(1.12, 1.45, t))
        * ease(7, 16, r)
        * (1 - ease(30, 42, r))
    )
    a[:, 2] += np.sqrt(2) * dr * f * np.cos(t)
    a[:, 1] -= dr * f * np.sin(t)
    return a / 1000


m2 = (quarter(mesh[0] / 1000) * 1000, mesh[1])
front = []
for theta in (0, 180):
    P, v, _ = curve(m2, theta)
    x, y = v.T
    j = (y < 1445) & (x > -12)
    u = x[j] - (1 if theta == 0 else -1)
    grid = np.arange(-6, 43, 0.1)
    yy = np.interp(grid, u[::-1], y[j][::-1])
    front.append(blur(arc(abs(grid)) - yy, 12))


def warp(p):
    a = quarter(p) * 1000
    x, y, z = a.T
    u = abs(x - 1)
    d = np.where(x >= 1, np.interp(u, grid, front[0]), np.interp(u, grid, front[1]))
    a[:, 1] += (
        d
        * ease(2, 7, u)
        * (1 - ease(27, 42, u))
        * ease(23, 46, z)
        * (1 - ease(1395, 1414, y))
        * ease(1376, 1386, y)
    )
    return a / 1000


for k, (name, p) in enumerate(parts(old)):
    if k not in (0, 1, 15):
        continue
    a = p["attributes"]
    P = read(old, a["POSITION"]).astype(float)
    closed = points(old, p, IDLE)
    weight = 1 - ease(1398, 1408, P[:, 1] * 1000)
    Q = P + (warp(closed) - closed) * weight[:, None]
    write_dense(g, a["POSITION"], Q.astype("f"))
    closed = points(old, p, IDLE)
    J = np.stack(
        [(warp(closed + h) - warp(closed - h)) / 0.00002 for h in np.eye(3) * 0.00001],
        axis=1,
    )
    print(
        k,
        "min determinant",
        np.linalg.det(J).min(),
        "max mm",
        np.max(abs(Q - P), axis=0) * 1000,
    )
    assert np.linalg.det(J).min() > 0.35
    N = read(old, a["NORMAL"])
    J = np.eye(3) + (J - np.eye(3)) * weight[:, None, None]
    T = np.linalg.solve(J, N[:, :, None])[:, :, 0]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    mask = abs(closed - warp(closed)).max(axis=1) < 1e-10
    T[mask] = N[mask]
    write_dense(g, a["NORMAL"], T.astype("f"))
save_compact(g, out)
h = Glb(out)
for key in ["nodes", "skins", "materials", "images", "textures"]:
    assert old.j[key] == h.j[key]
for im in h.j["images"]:
    assert old.views[im["bufferView"]] == h.views[im["bufferView"]]
for k, (_, p) in enumerate(parts(old)):
    a = p["attributes"]
    for i in [p["indices"], a["JOINTS_0"], a["WEIGHTS_0"], a["TEXCOORD_0"]]:
        assert np.array_equal(read(h, i), read(old, i))
    for state in (*STATES, (0, 0), (1, 0)):
        u = points(old, p, state)
        v = points(h, p, state)
        assert np.isfinite(v).all() and np.max(abs(v - u)) < 0.007
        assert np.array_equal(v[u[:, 1] > 1.46], u[u[:, 1] > 1.46])
print("verified", sha256(out.read_bytes()).hexdigest())
