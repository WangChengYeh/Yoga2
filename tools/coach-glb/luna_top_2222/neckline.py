"""Clean the skin bordering Luna's neckline and join it across the chest UV seams."""

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import binary_dilation
from scipy.spatial import cKDTree


def _ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _pixels(g):
    """Find each atlas texel's surface position in the unposed body mesh."""
    body = g.j['meshes'][0]['primitives'][0]
    xyz = g.acc(body['attributes']['POSITION']).astype(float) * 1000
    uv = g.acc(body['attributes']['TEXCOORD_0']).astype(float) * 3960 - .5
    faces = g.acc(body['indices']).reshape(-1, 3)
    charts = uv[faces]
    lo, hi = charts.min(1), charts.max(1)
    # Include both sides of the chest and collar seams and adjacent islands.
    regions = [(2000, 2250, 2280, 2620), (1090, 1020, 1219, 1290),
               (1490, 1040, 1610, 1290), (389, 790, 479, 921),
               (513, 600, 559, 701), (1220, 680, 1290, 790)]
    selected = np.zeros(len(faces), bool)
    for left, top, right, bottom in regions:
        selected |= ((lo[:, 0] < right) & (hi[:, 0] > left)
                     & (lo[:, 1] < bottom) & (hi[:, 1] > top))
    result = []
    for face in faces[selected]:
        p = uv[face]
        a, b, c = p
        x0, y0 = np.ceil(p.min(0)).astype(int)
        x1, y1 = np.floor(p.max(0)).astype(int)
        if x0 > x1 or y0 > y1:
            continue
        basis = np.array([b - a, c - a])
        if abs(np.linalg.det(basis)) < 1e-6:
            continue
        y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        points = np.c_[x.ravel(), y.ravel()]
        t = (points - a) @ np.linalg.inv(basis)
        weights = np.c_[1 - t.sum(1), t]
        ok = weights.min(1) >= -1e-8
        if ok.any():
            result.append(np.c_[points[ok], weights[ok] @ xyz[face]])
    return np.concatenate(result)


def _distance(x, y, z):
    """Signed distance from the neckline in mm, positive on the fabric."""
    # Trace the existing neckline in (x, 1310 - y + z) so the projection
    # stays continuous where the upper chest rolls back onto each shoulder.
    seam = np.array([
        [-65, -79], [-68, -72], [-70, -64], [-69, -57], [-67.5, -47], [-66, -38],
        [-64.5, -24], [-62.8, -12], [-61, 0], [-58.4, 11], [-54.6, 20], [-51.2, 28],
        [-47.4, 36], [-43.6, 43], [-38, 51], [-32, 56], [-26, 60], [-20, 63],
        [-14, 64.5], [-8, 65.9], [-2, 66.9], [4, 67.1], [10, 66.25], [16, 65.1],
        [22, 64.45], [28, 62.7], [34, 60.1], [40, 55], [45, 49], [50, 41], [53.8, 33],
        [57, 25], [60, 17], [62.4, 8], [64.4, 0], [66, -12], [67.9, -24], [69.2, -36],
        [70.2, -45], [70.9, -53], [71.1, -60], [70.9, -66], [70.9, -72], [70.8, -79],
        [67.7, -88], [62, -101]
    ])
    seam[:, 1] /= np.sqrt(2)
    arc = np.cumsum(np.r_[0, np.linalg.norm(np.diff(seam, axis=0), axis=1)])
    spline = CubicSpline(arc, seam)
    sample = np.linspace(0, arc[-1], 2000)
    shape = spline(sample)
    direction = spline(sample, 1)
    normal = np.c_[-direction[:, 1], direction[:, 0]]
    p = np.c_[x, (1310 - y + z) / np.sqrt(2)]
    nearest = cKDTree(shape).query(p)[1]
    return np.einsum('ij,ij->i', p - shape[nearest], normal[nearest])


def neckline(original, g):
    """Return a copy of the decoded Body RGB atlas with the collar retouched."""
    data = _pixels(g)
    col, row = data[:, :2].astype(int).T
    coords = data[:, 2:]
    x, y, z = coords.T
    roi = (y > 1260) & (y < 1350) & (z > -61) & (z < 66) & (abs(x - 2) < 80)
    pts = coords[roi]
    x, y, z = pts.T
    dist = _distance(x, y, z)
    old = original[row[roi], col[roi]].astype(float)
    red, green, blue = old.T

    # Follow the right strap a little further towards the back, where a
    # thin lavender lip was visible above the neck in the raised-arm pose.
    zone = _ramp(np.where(x > 0, -61, -39), np.where(x > 0, -49, -30), z)
    zone *= _ramp(79.5, 76, abs(x - 2)) * _ramp(4, 2, dist) * _ramp(1350, 1341, y)
    center = _ramp(35, 20, abs(x - 2)) * _ramp(-9, 2, 1310 - y + z)
    zone *= np.maximum(_ramp(-25, -19, dist), center) * _ramp(1350, 1344, y)
    changed = zone > 0

    # Preserve local shading. Limit blue and green to match the adjacent
    # clean skin so the warm-skin test remains stable after JPEG encoding.
    skin = old.copy()
    skin[:, 2] = np.minimum(blue, .695 * red)
    skin[:, 1] = np.clip(green, .789 * red, .825 * red)
    cloth = (dist > 2) & (dist < 12) & (blue > red + 24)
    near = cKDTree(pts[cloth]).query(pts[changed], 32)[1]
    fabric = old[cloth][near].mean(1)
    support = (dist < -4) & (dist > -10) & (blue < red - 36)
    near = cKDTree(pts[support]).query(pts[changed], 40)[1]
    tone = skin[support][near].mean(1)
    t = _ramp(-5, -1, dist[changed, None])
    tone = tone * t + skin[changed] * (1 - t)
    w = _ramp(-1, 2.25, dist[changed, None])
    target = fabric * w + tone * (1 - w)
    out = original.copy()
    edited = np.where(roi)[0][changed]
    out[row[edited], col[edited]] = np.rint(old[changed] + (target - old[changed]) * zone[changed, None])

    # Carry local colour into empty UV margins for bilinear filtering.
    used = np.zeros(original.shape[:2], bool)
    used[row, col] = True
    touched = np.any(out != original, axis=2)
    j, i = np.where(binary_dilation(touched, iterations=5) & ~used)
    n = cKDTree(np.c_[row, col]).query(np.c_[j, i])[1]
    replace = touched[row[n], col[n]]
    out[j[replace], i[replace]] = out[row[n[replace]], col[n[replace]]]
    return out
