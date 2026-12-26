"""Match the gathered hair to the scalp behind the ears, preserving the knot and silhouette."""

import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
from scipy.interpolate import LinearNDInterpolator


def _unit(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


def _ramp(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t*t*(3 - 2*t)


def _fade(x, y, z):
    return (_ramp(abs(x-2), 30, 47) * _ramp(y, 1428, 1460) * _ramp(y, 1590, 1575)
            * _ramp(z, -51, -75))


def _surface(head, triangles, uv, hair):
    # Find the scalp behind each texel. Use a local tangent plane either side
    # of the head, so fibre direction and colour continue across UV seams.
    coords = np.zeros((len(hair), 2))
    distance = np.full(len(hair), 100.)
    for side in [-1, 1]:
        def project(p):
            x, y, z = p.T
            x = side * (x-2)
            return np.c_[.8*x + .6*z, y, .6*x - .8*z]

        hp = project(head)
        ids = np.where(side*(hair[:, 0]-2) > 0)[0]
        panel = project(hair[ids])
        faces = triangles[((hp[triangles, 2] > 66) &
                           (hp[triangles, 1] > 1420)).all(axis=1)]
        tri = hp[faces]
        paths = cKDTree(tri[:, :, :2].mean(1)).query(panel[:, :2], k=16)[1]
        a, b, c = np.moveaxis(tri[paths], 2, 0)
        u, v, w = b-a, c-a, panel[:, None, :]-a

        def det(p, q):
            return p[:, :, 0]*q[:, :, 1] - p[:, :, 1]*q[:, :, 0]

        d = det(u, v)
        d[np.abs(d) < 1e-8] = 1e-8
        s, t = det(w, v)/d, det(u, w)/d
        z = w[:, :, 2] - s*u[:, :, 2] - t*v[:, :, 2]
        z[(s < 0) | (t < 0) | (s+t > 1)] = 100
        ij = np.arange(len(panel)), np.argmin(z, axis=1)
        a, b, c = np.moveaxis(uv[faces[paths[ij]]], 1, 0)
        coords[ids] = a + s[ij][:, None]*(b-a) + t[ij][:, None]*(c-a)
        distance[ids] = z[ij]
    return coords, distance


def hair(g):
    ps = g.j['meshes'][0]['primitives']
    nape = ps[18]['attributes']
    scalp = ps[1]['attributes']
    head = g.acc(scalp['POSITION']).astype(float) * 1000
    sn = g.acc(scalp['NORMAL']).astype(float)
    # The nape is the first surface, reduced in luna_willow/reduce_hair.py.
    count = 71*85 - 16*83
    p = g.acc(nape['POSITION'])[:count].astype(float) * 1000
    n = g.acc(nape['NORMAL'])
    rgb = np.asarray(g.image(1)).copy()
    scalp_uv = g.acc(scalp['TEXCOORD_0']).astype(float)*4096-.5
    # Feather the lower triangular join on the scalp into the nape. Leave
    # the pale hairline and skin out of the mask. Coordinates are in mm.
    x, y, z = head.T
    red = map_coordinates(rgb[:, :, 0], scalp_uv[:, ::-1].T, order=1)
    w = (_ramp(y, 1419, 1427)*_ramp(y, 1470, 1440)
         *_ramp(z, -43, -60)*_ramp(abs(x-2), 21, 34)*_ramp(abs(x-2), 64, 51)
         *_ramp(red.astype(float), 85, 58))
    ids = np.where(w > 0)[0]
    _, idx = cKDTree(p).query(head[ids], k=12)
    root = _unit(n[idx].mean(1))
    sn[ids] = _unit(sn[ids]+(root-sn[ids])*(w[ids, None]*.92))
    g.set_acc(scalp['NORMAL'], sn.astype(np.float32))
    print('Root normals selected', len(ids))

    # Above this join the visible border is on the outer layer. Gradually
    # adopt the scalp normal as the hair approaches the scalp. This avoids
    # cutting the moving highlight off at the edge of the outer layer.
    d, idx = cKDTree(head).query(p, k=6)
    w = 1/(1+d*d)
    w /= w.sum(1, keepdims=True)
    target = _unit((sn[idx]*w[:, :, None]).sum(1))
    depth = ((p-(head[idx]*w[:, :, None]).sum(1))*target).sum(1)
    # Smooth along the shell, independent of texture charts.
    d, idx = cKDTree(p).query(p, k=40)
    w = np.exp(-.5*(d/4.8)**2)
    w /= w.sum(1, keepdims=True)
    target = _unit((target[idx]*w[:, :, None]).sum(1))
    amount = _fade(*p.T)*_ramp(depth, -12, -4)*_ramp((depth[idx]*w).sum(1), 33, 8)
    ids = np.where(amount > 0)[0]
    n[ids] = _unit(n[ids]+(target[ids]-n[ids])*amount[ids, None])
    g.set_acc(nape['NORMAL'], n)
    print('Nape normals', len(ids))

    # The nape has a dedicated atlas rectangle. Bring across only luma
    # from the underlying strands. Do not sample pale roots or skin.
    uv = g.acc(nape['TEXCOORD_0'])[:count].astype(float)*4096-.5
    y, x = np.mgrid[100:395, 1752:2360]
    panel = LinearNDInterpolator(uv, p)(x, y)
    ok = _fade(*np.moveaxis(panel, 2, 0)) > 0
    y, x = y[ok], x[ok]
    surface = panel[ok]
    tri = g.acc(ps[1]['indices']).reshape(-1, 3)
    coords, depth = _surface(head, tri, scalp_uv, surface)
    new = np.column_stack([map_coordinates(channel, coords[:, ::-1].T, order=1)
                           for channel in np.moveaxis(rgb, 2, 0)]).astype(float)
    old = rgb[y, x].astype(float)
    fade = _fade(*surface.T)*_ramp(depth, -10, -3)*_ramp(depth, 26, 2)
    fade *= _ramp(new[:, 0], 100, 68)
    shift = (new-old) @ np.array([.299, .587, .114])
    rgb[y, x] = np.clip(np.rint(old+(fade*shift)[:, None]), 0, 255).astype(np.uint8)
    return rgb
