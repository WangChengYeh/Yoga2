"""Her closed lips, drawn again (issue 1534: 「Luna 嘴不是很好看」: where her lips met the line was jagged, and at the corners the
inside of her mouth showed dark). The mesh around her mouth is too coarse to move into a clean line, so the closed mouth is
drawn as a picture instead:
  1. her face around the mouth, closed (mouthClosed 1), is drawn from the front at RES a pixel, each point its texture's colour;
  2. on that picture the lips' line and their outlines are each laid onto one smooth curve (every column moved up or down,
     evenly between them), and what still shows of her mouth's inside (the corners) is painted over from the skin and lips
     around it; a soft crease is drawn along the line;
  3. a thin sheet (LipPatch) carries that picture, OVER in front of her face, its edges sunk just behind her skin where the
     picture is her skin as it was. Only mouthClosed brings it there: at rest it is folded into one point inside her head,
     so while she speaks it is not there.
Built again, the sheet is drawn again from the face without it.
  python lip_patch.py <in.glb> <out.glb> [--picture out.png]
"""
import sys, os, argparse
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb_edit import Glb
from jaw import jaw

RES, STEP = 1e-4, 1e-3                 # the picture: 0.1 mm a pixel; the sheet's points 1 mm apart
LEFT, UP, DOWN = .042, .016, .012      # the sheet: LEFT each side of her nose, UP above the lips' line, DOWN below it
OVER, EDGE, FOLD = .0003, .003, .03    # OVER in front of her face; its edges sink over EDGE; at rest folded FOLD behind the lips' front
NAME, MARGIN = 'LipPatch', 24
SMOOTH, REACH, WIDTH, DARK, SHADE = .003, .004, .0003, .45, .75  # the line's smoothing; moved over REACH each side; the crease: its width, how much, how dark
CORNER, ALONG, BAND, TURN = .001, .0015, .002, .018  # the mouth's ends past her mouth's inside; the lips smoothed ALONG the line, over BAND each side of it


def target(g, q, k):
    """Target k's move of each point of primitive q (dense or sparse)."""
    a = g.j['accessors'][q['targets'][k]['POSITION']]; n = g.j['accessors'][q['attributes']['POSITION']]['count']
    if 'sparse' not in a: return g.acc(q['targets'][k]['POSITION']).astype(float)
    sp = a['sparse']; out = np.zeros((n, 3))
    ix = np.frombuffer(g.views[sp['indices']['bufferView']], {5125: np.uint32, 5123: np.uint16}[sp['indices']['componentType']])[:sp['count']]
    out[ix] = np.frombuffer(g.views[sp['values']['bufferView']], np.float32)[:sp['count'] * 3].reshape(-1, 3); return out


def draw(g, J):
    """Her closed face around the mouth from the front: colour (RGB 0-255), depth, and which material, each pixel."""
    j = g.j; cx, line = J['nose'][0], J['line']
    x0, y1 = cx - LEFT, line + UP; w, h = int(round(2 * LEFT / RES)) + 1, int(round((UP + DOWN) / RES)) + 1
    rgb, Z, mat, up, nrm = np.zeros((h, w, 3)), np.full((h, w), -np.inf), np.full((h, w), -1), np.zeros((h, w), bool), np.tile([0., 0., 1.], (h, w, 1))
    for q in j['meshes'][0]['primitives']:
        m = j['materials'][q['material']]
        if m['name'] in (NAME, 'Lashes', 'LashesBrows'): continue
        R = g.acc(q['attributes']['POSITION']).astype(float); P = R + target(g, q, 1)
        I = g.acc(q['indices']).reshape(-1, 3).astype(int); pbr = m.get('pbrMetallicRoughness', {}); N = g.acc(q['attributes']['NORMAL']).astype(float)
        tex = pbr.get('baseColorTexture')
        if tex is not None:
            img = np.asarray(g.image(j['textures'][tex['index']]['source']).convert('RGBA')).astype(float); UV = g.acc(q['attributes']['TEXCOORD_0']).astype(float)
        cut = m.get('alphaCutoff', .5) if m.get('alphaMode') == 'MASK' else None
        above = R[I][:, :, 1].mean(1) >= line; T = P[I]; keep = (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < cx + LEFT) & (T[:, :, 1].max(1) > line - DOWN) & (T[:, :, 1].min(1) < y1) & (T[:, :, 2].max(1) > J['z_lip'] - .06)
        for t in np.flatnonzero(keep):
            a, b, c = T[t]; px = (np.array([a[0], b[0], c[0]]) - x0) / RES; py = (y1 - np.array([a[1], b[1], c[1]])) / RES
            u0, u1 = max(int(np.floor(px.min())), 0), min(int(np.ceil(px.max())), w - 1); v0, v1 = max(int(np.floor(py.min())), 0), min(int(np.ceil(py.max())), h - 1)
            if u0 > u1 or v0 > v1: continue
            U, V = np.meshgrid(np.arange(u0, u1 + 1), np.arange(v0, v1 + 1)); d = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
            if abs(d) < 1e-12: continue
            l0 = ((py[1] - py[2]) * (U - px[2]) + (px[2] - px[1]) * (V - py[2])) / d; l1 = ((py[2] - py[0]) * (U - px[2]) + (px[0] - px[2]) * (V - py[2])) / d; l2 = 1 - l0 - l1
            inside = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
            if not inside.any(): continue
            U, V, l0, l1, l2 = U[inside], V[inside], l0[inside], l1[inside], l2[inside]; z = l0 * a[2] + l1 * b[2] + l2 * c[2]
            bn = l0[:, None] * N[I[t, 0]] + l1[:, None] * N[I[t, 1]] + l2[:, None] * N[I[t, 2]]
            if tex is not None:
                uv = l0[:, None] * UV[I[t, 0]] + l1[:, None] * UV[I[t, 1]] + l2[:, None] * UV[I[t, 2]]; th, tw = img.shape[:2]
                col = img[np.clip((uv[:, 1] * th).astype(int), 0, th - 1), np.clip((uv[:, 0] * tw).astype(int), 0, tw - 1)]
                if cut is not None: ok = col[:, 3] / 255 * pbr.get('baseColorFactor', [1, 1, 1, 1])[3] >= cut; U, V, z, col, bn = U[ok], V[ok], z[ok], col[ok], bn[ok]
                col = col[:, :3]
            else: col = np.tile(np.array(pbr.get('baseColorFactor', [1, 1, 1, 1])[:3]) * 255, (len(U), 1))
            front = z > Z[V, U]; U, V, z, col, bn = U[front], V[front], z[front], col[front], bn[front]
            # two faces of one triangle list on one pixel: the nearest, written last, wins (np's fancy assignment keeps the last)
            order = np.argsort(z); U, V, z, col, bn = U[order], V[order], z[order], col[order], bn[order]
            Z[V, U] = z; rgb[V, U] = col; mat[V, U] = q['material']; up[V, U] = above[t]; nrm[V, U] = bn
    return rgb, Z, mat, up, nrm, (x0, y1)


def tidy(rgb, Z, mat, up, J, origin, ok_mats):
    """The picture, tidied: the lips' line laid onto one smooth curve, her mouth's inside painted over, a soft crease drawn.
    Returns the picture and the line (its row in each column; nan past the mouth's ends)."""
    h, w = Z.shape; x0, y1 = origin; row0 = int(round((y1 - J['line']) / RES))
    hole = ~np.isin(mat, ok_mats)                                           # the teeth and the mouth's inside, seen at the corners
    # the line: in each column, where the upper lip ends going down (the first point of the lower lip's skin below upper-lip skin)
    face = ~hole; lower = face & ~up; seen_up = np.maximum.accumulate(face & up, axis=0)
    first = lower & seen_up; strong = first.any(0); y = np.where(strong, first.argmax(0), np.nan).astype(float)
    cols = np.arange(w); seen = np.flatnonzero(hole.any(0)); mid = w // 2
    # the mouth's ends: just past where her mouth's inside shows at each corner (else LEFT - 10 mm from the middle)
    a = seen.min() - int(CORNER / RES) if len(seen) else mid - int((LEFT - .01) / RES); b = seen.max() + int(CORNER / RES) if len(seen) else mid + int((LEFT - .01) / RES)
    good = ~np.isnan(y); y = np.interp(cols, cols[good], ndimage.median_filter(y[good], 41, mode='nearest'))
    line = ndimage.gaussian_filter1d(y, SMOOTH / RES, mode='nearest')
    # each column moved up or down, evenly over REACH each side of the line: the jagged line onto the smooth one
    move = (y - line) * ((cols >= a) & (cols <= b)); Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    k = np.clip(1 - np.abs(Y - line[None, :]) / (REACH / RES), 0, 1); src = (Y + move[None, :] * k).astype(np.float32)
    out = cv2.remap(rgb.astype(np.float32), X, src, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    hole2 = cv2.remap(hole.astype(np.uint8), X, src, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE) > 0
    # her mouth's inside, and the dark of the old line around it, painted over from around it
    paint = cv2.dilate(hole2.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    out = cv2.inpaint(out.clip(0, 255).astype(np.uint8), paint.astype(np.uint8), 12, cv2.INPAINT_TELEA).astype(float)
    # the corners of her mouth: the darkest point of the skin near each end (a little pocket in the photo). The line's last
    # TURN of each side bends up into it: the line ends in her corners, a small smile, not under them.
    Ls = ndimage.gaussian_filter(out.mean(2), 3)
    for end, side in ((a, 1), (b, -1)):
        c0, c1 = sorted((end - side * int(.004 / RES), end + side * int(.002 / RES))); c0, c1 = max(c0, 0), min(c1, w - 1)
        r0, r1 = max(int(line[end] - .006 / RES), 0), min(int(line[end] + .002 / RES), h - 1)
        cy, cx_ = np.unravel_index(np.argmin(Ls[r0:r1, c0:c1]), (r1 - r0, c1 - c0)); cy += r0; cx_ += c0
        span = int(TURN / RES); k = np.clip(1 - side * (cols - cx_) / span, 0, 1) * ((side * (cols - cx_)) >= 0)
        k = k * k * (3 - 2 * k); line = line + (cy - line[cx_]) * k
        if side == 1: a = cx_
        else: b = cx_
    # the lips along the line, smoothed along it (not across it): the jags in the lips' own picture near the line go, their
    # light and dark from top to bottom stay. The picture is straightened (the line made one row), blurred along its rows, put back.
    inside = ((cols >= a) & (cols <= b)).astype(float); taper = np.clip(np.minimum(cols - a, b - cols) / (CORNER / RES), 0, 1) * inside
    fade = np.clip(np.minimum(cols - a, b - cols) / (TURN / RES), 0, 1) ** .5 * inside      # the crease lighter toward the corners
    L0 = float(np.mean(line[a:b + 1])); shift = (line - L0).astype(np.float32)
    straight = cv2.remap(out.astype(np.float32), X, Y + shift[None, :], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    along = ndimage.gaussian_filter1d(straight, ALONG / RES, axis=1, mode='nearest')
    back = cv2.remap(along, X, Y - shift[None, :], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    wb = np.exp(-.5 * ((Y - line[None, :]) / (BAND / RES)) ** 2) * taper[None, :]
    out = out * (1 - wb[..., None]) + back * wb[..., None]
    # the crease: a soft line along the smooth line, the lips' own colour darker, fading out at the mouth's ends
    rows = np.clip(np.round(line).astype(int), 0, h - 1)
    crease = np.median(out[rows[a:b + 1], cols[a:b + 1]], 0) * SHADE
    wgt = np.exp(-.5 * ((Y - line[None, :]) / (WIDTH / RES)) ** 2) * ((.35 + .65 * fade) * inside)[None, :] * DARK
    out = out * (1 - wgt[..., None]) + crease[None, None, :] * wgt[..., None]
    return out, np.where((cols >= a) & (cols <= b), line, np.nan)


def fill(Z, known):
    """Z where it is not known, from around it (normalised blurs, wider each time)."""
    out = np.where(known, Z, 0.); have = known.astype(float)
    for sig in (2, 4, 8, 16, 32, 64):
        num, den = ndimage.gaussian_filter(np.where(known, Z, 0.), sig), ndimage.gaussian_filter(known.astype(float), sig)
        take = (have == 0) & (den > 1e-3); out[take] = num[take] / den[take]; have[take] = 1
    return out


def sheet(g, J, pic, Z, mat, ok, origin, nrm):
    """The sheet's points (closed), its triangles, its picture's places: OVER in front of her face, smooth, its edges sunk just
    behind her skin over EDGE."""
    h, w = Z.shape; x0, y1 = origin; face = np.isin(mat, ok) & np.isfinite(Z); Zf = fill(Z, face)
    env = ndimage.gaussian_filter(ndimage.maximum_filter(Zf, int(.0015 / RES)), .001 / RES); top = np.maximum(env, Zf) + OVER
    Y, X = np.mgrid[0:h, 0:w]; edge = np.minimum.reduce([X, w - 1 - X, Y, h - 1 - Y]) * RES; k = np.clip(edge / EDGE, 0, 1); k = k * k * (3 - 2 * k)
    zz = (Zf - OVER) * (1 - k) + top * k
    us, vs = np.arange(0, w - 1 + 1e-9, STEP / RES), np.arange(0, h - 1 + 1e-9, STEP / RES); nu, nv = len(us), len(vs)
    U, V = np.meshgrid(us, vs); z = ndimage.map_coordinates(zz, [V.ravel(), U.ravel()], order=1)
    pos = np.c_[x0 + U.ravel() * RES, y1 - V.ravel() * RES, z]; uv = np.c_[(U.ravel() + .5) / w, (V.ravel() + .5) / h]
    tri = []
    for r in range(nv - 1):
        for c in range(nu - 1):
            q = r * nu + c; tri += [q, q + nu, q + 1, q + 1, q + nu, q + nu + 1]           # facing +z (her front)
    tri = np.array(tri, np.uint16 if len(pos) < 65536 else np.uint32)
    # her face's own normals there (its skin's shading), so the sheet's edge does not show; over her mouth's inside, from around it
    n = np.stack([ndimage.map_coordinates(fill(nrm[..., c], face), [V.ravel(), U.ravel()], order=1) for c in range(3)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True); return pos, n, uv, tri


def place(g, Hm, size):
    """Where in her face's texture the picture goes: the first free place (MARGIN from every part of her face's own picture),
    so the coach has no texture more (the GLB's budget: 32 million pixels in all). Her face's texture, and its size."""
    j = g.j; ti = j['materials'][Hm]['pbrMetallicRoughness']['baseColorTexture']['index']; img = np.asarray(g.image(j['textures'][ti]['source']).convert('RGB'))
    h, w = img.shape[:2]; cov = np.zeros((h, w), np.uint8)
    for q in j['meshes'][0]['primitives']:
        m = j['materials'][q['material']]
        if m['name'] == NAME or m.get('pbrMetallicRoughness', {}).get('baseColorTexture', {}).get('index') != ti: continue
        UV = g.acc(q['attributes']['TEXCOORD_0']).astype(float); I = g.acc(q['indices']).reshape(-1, 3).astype(int)
        cv2.fillPoly(cov, list((UV[I] * [w, h]).astype(np.int32)), 1)
    cov = cv2.dilate(cov, np.ones((2 * MARGIN + 1, 2 * MARGIN + 1), np.uint8)); ii = cv2.integral(cov); ph, pw = size
    for y in range(MARGIN, h - ph - MARGIN, 8):
        for x in range(MARGIN, w - pw - MARGIN, 8):
            if ii[y + ph, x + pw] - ii[y, x + pw] - ii[y + ph, x] + ii[y, x] == 0: return ti, img, (x, y)
    raise SystemExit('no free place for the lips\' picture in her face\'s texture')


def put(g, pos, n, uv, tri, pic, J):
    """The sheet into the GLB (written over if it is there): its picture in a free place of her face's texture, Head's own
    material, the Head bone's skin; at rest folded to FOLD inside her head, mouthClosed bringing it out."""
    j = g.j; prims = j['meshes'][0]['primitives']; Hm = next(i for i, m in enumerate(j['materials']) if m['name'] == 'Head')
    Hq = next(q for q in prims if q['material'] == Hm); hj = g.acc(Hq['attributes']['JOINTS_0']); hw = g.acc(Hq['attributes']['WEIGHTS_0']).astype(float)
    bone = int(hj[np.argmax(hw[:, 0]), 0]) if (hw[:, 0] > .99).any() else int(hj[0, 0])
    fold = np.array([J['nose'][0], J['line'], J['z_lip'] - FOLD]); base = np.tile(fold, (len(pos), 1))
    ti, img, (px, py) = place(g, Hm, pic.shape[:2]); th, tw = img.shape[:2]; img = img.copy()
    img[py:py + pic.shape[0], px:px + pic.shape[1]] = pic.clip(0, 255).astype(np.uint8); g.set_image(j['textures'][ti]['source'], Image.fromarray(img))
    uv = np.c_[(px + uv[:, 0] * pic.shape[1]) / tw, (py + uv[:, 1] * pic.shape[0]) / th]          # into her face's texture
    mi = next((i for i, m in enumerate(j['materials']) if m['name'] == NAME), None); old = next((q for q in prims if mi is not None and q['material'] == mi), None)
    def view(data, at=None):
        if at is not None: g.views[at] = data; j['bufferViews'][at].pop('byteStride', None); return at
        j['bufferViews'].append({'buffer': 0}); g.views.append(data); return len(j['bufferViews']) - 1
    def acc(arr, ct, kind, at=None):
        a = {'componentType': ct, 'count': len(arr), 'type': kind}
        if kind == 'VEC3': a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
        if at is not None: v = j['accessors'][at]['bufferView']; j['accessors'][at] = {**a, 'bufferView': view(arr.tobytes(), v)}; return at
        a['bufferView'] = view(arr.tobytes()); j['accessors'].append(a); return len(j['accessors']) - 1
    jt = j['accessors'][Hq['attributes']['JOINTS_0']]['componentType']; J4 = np.zeros((len(pos), 4), {5121: np.uint8, 5123: np.uint16}[jt]); J4[:, 0] = bone
    W4 = np.zeros((len(pos), 4), np.float32); W4[:, 0] = 1
    data = [('POSITION', base.astype(np.float32), 5126, 'VEC3'), ('NORMAL', n.astype(np.float32), 5126, 'VEC3'), ('TEXCOORD_0', uv.astype(np.float32), 5126, 'VEC2'),
            ('JOINTS_0', J4, jt, 'VEC4'), ('WEIGHTS_0', W4, 5126, 'VEC4')]
    t0, t1 = np.zeros_like(pos, np.float32), (pos - base).astype(np.float32)
    if old is None:
        m = {**{k: v for k, v in j['materials'][Hm].items() if k != 'name'}, 'name': NAME}
        j['materials'].append(m); mi = len(j['materials']) - 1
        q = {'attributes': {k: acc(a_, ct, kind) for k, a_, ct, kind in data}, 'indices': acc(tri, 5123 if tri.dtype == np.uint16 else 5125, 'SCALAR'), 'material': mi,
             'targets': [{'POSITION': acc(t0, 5126, 'VEC3')}, {'POSITION': acc(t1, 5126, 'VEC3')}]}
        prims.append(q)
    else:
        for k, a_, ct, kind in data: acc(a_, ct, kind, old['attributes'][k])
        acc(tri, 5123 if tri.dtype == np.uint16 else 5125, 'SCALAR', old['indices']); acc(t0, 5126, 'VEC3', old['targets'][0]['POSITION']); acc(t1, 5126, 'VEC3', old['targets'][1]['POSITION'])
    return len(pos)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out'); ap.add_argument('--picture'); a = ap.parse_args()
    g = Glb(a.src); J = jaw(g); rgb, Z, mat, up, nrm, origin = draw(g, J)
    ok = [i for i, m in enumerate(g.j['materials']) if m['name'] in ('Head', 'Body', 'LipPhoto')]
    pic, line = tidy(rgb, Z, mat, up, J, origin, ok)
    if a.picture: Image.fromarray(np.concatenate([rgb, pic]).clip(0, 255).astype(np.uint8)).save(a.picture)
    pos, n, uv, tri = sheet(g, J, pic, Z, mat, ok, origin, nrm)
    print('the sheet:', put(g, pos, n, uv, tri, pic, J), 'points,', len(tri) // 3, 'triangles; the lips\' line', int(np.isfinite(line).sum()), 'columns')
    g.save(a.out); print('wrote', a.out)
