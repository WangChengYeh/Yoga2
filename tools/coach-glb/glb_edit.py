# Change a released avatar GLB directly (the person, 2026-12-13: 「Release 後的就是從release GLB 改」).
#   python glb_edit.py <release.glb> <out.glb> --lock <model_lock.json> [--cup 0.3] [--eyes 1.3] [--height 165]
# --cup: the bust as the model's cup slider would make it. The shape change between the locked slider and this one,
#        measured on the template, is carried over to the GLB's body (nearest template points, chest only).
# --eyes: the eyes S times larger: the head texture is magnified around each eye on the 3D face (the texture is an
#        atlas of pieces, so the warp is done on the surface, not on the picture); the lashes grow with it.
import sys, os, json, struct, io, argparse, copy
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.expanduser('~/Documents/Claude/avatar_001/Avatar/body3d'))

CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Glb:
    def __init__(self, path):
        d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]
        self.j = json.loads(d[20:20 + n]); self.bin = bytearray(d[28 + n:28 + n + struct.unpack('<I', d[20 + n:24 + n])[0]])
        offsets = [v.get('byteOffset', 0) for v in self.j['bufferViews']]
        self.shared_views = len(set(offsets)) < len(offsets)
        self.views = [bytes(self.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in self.j['bufferViews']]

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; k = NC[a['type']]
        buf = self.views[a['bufferView']]; off = a.get('byteOffset', 0); stride = v.get('byteStride', 0) or k * np.dtype(dt).itemsize
        raw = np.frombuffer(buf, np.uint8, count=a['count'] * stride - (stride - k * np.dtype(dt).itemsize), offset=off) if stride != k * np.dtype(dt).itemsize else None
        if raw is None:
            return np.frombuffer(buf, dt, count=a['count'] * k, offset=off).reshape(a['count'], k).copy()
        out = np.empty((a['count'], k), dt)
        for c in range(a['count']):
            out[c] = np.frombuffer(buf, dt, count=k, offset=off + c * stride)
        return out

    def set_acc(self, i, arr):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        assert not v.get('byteStride') or v['byteStride'] == arr.shape[1] * 4, 'interleaved buffers are not handled'
        b = bytearray(self.views[a['bufferView']]); data = arr.astype(np.float32).tobytes(); off = a.get('byteOffset', 0)
        b[off:off + len(data)] = data; self.views[a['bufferView']] = bytes(b)
        if 'min' in a: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()

    def image(self, i):
        return Image.open(io.BytesIO(self.views[self.j['images'][i]['bufferView']]))

    def set_image(self, i, img):
        b = io.BytesIO(); fmt = 'PNG' if self.j['images'][i].get('mimeType') == 'image/png' else 'JPEG'
        img.save(b, fmt, **({'quality': 95} if fmt == 'JPEG' else {})); self.views[self.j['images'][i]['bufferView']] = b.getvalue()

    def save(self, path):
        # Willow and later share identical data and prefixes at one offset.
        # Repack by content so an edited view can diverge from its siblings.
        # Keep the original writer for older, unpacked builds and their hashes.
        if self.shared_views:
            from luna_willow.compact import save_compact
            return save_compact(self, path)
        out = bytearray()
        for v, data in zip(self.j['bufferViews'], self.views):
            out += b'\0' * (-len(out) % 4); v['byteOffset'] = len(out); v['byteLength'] = len(data); out += data
        out += b'\0' * (-len(out) % 4); self.j['buffers'][0]['byteLength'] = len(out)
        js = json.dumps(self.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        total = 12 + 8 + len(js) + 8 + len(out)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js
                              + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


def geo_normals(P, I):
    """each vertex's normal from the triangles round it (points at the same place count as one)"""
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Q = P[wid]; T = inv[I]; fn = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); G = np.zeros_like(Q)
    for k in range(3): np.add.at(G, T[:, k], fn)
    return (G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-12))[inv]


def carry(N, P, I, new, hit):
    """the normals of the moved points: the release's own normal, turned as the surface turned there. The release's
    normals are smoother than its triangles (they hide the mesh's small dents); a normal worked out from the moved
    triangles alone threw that away and lit every dent: dark creases round the mouth and jaw under a side light
    (found 2026-12-14, in every coach since v0.17.28)."""
    out = N[hit] + new[hit] - geo_normals(P, I)[hit]
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def prim(g, material):
    m = next(i for i, x in enumerate(g.j['materials']) if x['name'] == material)
    return next(p for p in g.j['meshes'][0]['primitives'] if p.get('material') == m)


def bust(g, lock, cup, cm, work, even=0):
    return reshape(g, lock, cm, work, 'cup', sliders=dict(cupsize=cup), even=even)


def reshape(g, lock, cm, work, name, sliders=None, targets=None, side=1.0, reach=None, limbs=False, even=0):
    """carry the change the model's sliders/targets make on the template over to the GLB's body. The template is
    built twice, as locked and with the change; each body point takes the move of the nearest changed template points.
    side: how much of the sideways (x) part of the move to keep"""
    import model_build as mb
    L = lock.get('model_lock', lock); s, t = L['sliders'], dict(L.get('targets') or {})
    V0, F = mb.body(mb.make(s, os.path.join(work, name + '_now'), cm, t), cm)
    V1, _ = mb.body(mb.make(dict(s, **(sliders or {})), os.path.join(work, name + '_new'), cm, dict(t, **(targets or {}))), cm)
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    used = np.unique(F); V0, D = V0[used], (V1 - V0)[used]; D[:, 0] *= side
    # The template stands on y = 0 at this height, as the GLB's body does. The GLB's trunk sits further back and is
    # less deep than the template's, so the two are lined up where the change is by the middle of front and back,
    # and points are matched mostly by height and side (depth counts 0.3): the front of the GLB takes the
    # template front's move, however far apart the two surfaces are.
    if limbs:
        Q = P - lined_up(P, V0); k = np.array([1, 1, .6]); d, i = cKDTree(V0 * k).query(Q * k, k=6)
        shift = np.zeros(3)
    else:
        hit = np.linalg.norm(D, axis=1) > 2e-3; yc = V0[hit, 1].mean()
        band = lambda A: A[(np.abs(A[:, 1] - yc) < .03) & (np.abs(A[:, 0]) < (reach or 9)), 2]
        shift = np.r_[0.0, 0.0, (band(P).min() + band(P).max() - band(V0).min() - band(V0).max()) / 2]
        k = np.array([1, 1, .3]); d, i = cKDTree((V0 + shift) * k).query(P * k, k=6)
    w = 1 / np.maximum(d, 1e-4); w /= w.sum(1, keepdims=True)
    move = (D[i] * w[..., None]).sum(1) * np.clip(1 - (d.min(1) - .015) / .02, 0, 1)[:, None]
    if even:
        # the moves evened over the body's own surface: each point's move is drawn toward the mean of its neighbours'.
        # Each point took its move from the nearest template points on its own; where the body's surface folds back
        # under the bust, neighbours took moves from far-apart places and the surface turned over (a dark fold under
        # each breast under a light).
        I = g.acc(p['indices']).astype(int).reshape(-1, 3)
        key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        T = inv[I]; E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.unique(np.vstack([E, E[:, ::-1]]), axis=0)
        deg = np.maximum(np.bincount(E[:, 0], minlength=len(wid)), 1)[:, None]; M = np.zeros((len(wid), 3)); np.add.at(M, inv, move); M /= np.bincount(inv, minlength=len(wid))[:, None]
        for _ in range(even):
            S = np.zeros_like(M); np.add.at(S, E[:, 0], M[E[:, 1]]); M = M + .5 * (S / deg - M)
        move = M[inv]
    g.set_acc(p['attributes']['POSITION'], P + move)
    return float(np.abs(move).max()), float(np.linalg.norm(shift))


YOUNG = {'legs/%s-lowerleg-scale-horiz-incr': .3, 'legs/%s-lowerleg-fat-incr': 0, 'legs/%s-upperleg-scale-horiz-incr': .15,
         'legs/%s-upperleg-fat-incr': .15, 'hip/hip-scale-horiz-incr': .25, 'torso/measure-hips-circ-incr': 0,
         'arms/%s-upperarm-fat-decr': .7, 'arms/%s-upperarm-scale-depth-decr': .3, 'stomach/stomach-tone-incr': .5}


def young_targets(lock, k=1.0):
    """the locked targets moved the share k toward YOUNG (both sides)"""
    t = (lock.get('model_lock', lock).get('targets') or {}); out = {}
    for name, v in YOUNG.items():
        for n in ([name % 'l', name % 'r'] if '%s' in name else [name]):
            out[n] = round(t.get(n, 0) + k * (v - t.get(n, 0)), 3)
    return out


def lined_up(P, V, step=.02):
    """how far each body point of the GLB sits from the same place on the template: the arms (held out sideways)
    are compared slice by slice along x (the middle of each slice in height and depth), each leg slice by slice
    along y (its middle sideways and in depth), the trunk slice by slice along y in depth only"""
    def mids(A, sel, ax, others, lo, hi):
        n = int(np.ceil((hi - lo) / step)); M = np.full((n, len(others)), np.nan); a = A[sel]
        b = np.clip(((a[:, ax] - lo) / step).astype(int), 0, n - 1)
        for j in range(n):
            q = a[b == j]
            if len(q) > 8: M[j] = [(q[:, o].min() + q[:, o].max()) / 2 for o in others]
        return M
    def field(selP, selV, ax, others, lo, hi):
        d = mids(P, selP, ax, others, lo, hi) - mids(V, selV, ax, others, lo, hi); x = np.arange(len(d)); out = np.zeros((len(d), 3))
        for c, o in enumerate(others):
            ok = ~np.isnan(d[:, c]); v = np.interp(x, x[ok], d[ok, c]); v = np.convolve(np.pad(v, 3, 'edge'), np.ones(7) / 7, 'valid'); out[:, o] = v
        return lambda q: out[np.clip(((q - lo) / step).astype(int), 0, len(out) - 1)]
    O = np.zeros_like(P); arm = lambda A, sx: (sx * A[:, 0] > .19) & (A[:, 1] > 1.1)
    top = P[:, 1].max(); trunk = field(np.abs(P[:, 0]) < .19, np.abs(V[:, 0]) < .19, 1, [2], 0, top)
    isarm = np.zeros(len(P), bool)
    for sx in (1, -1):
        f = field(arm(P, sx), arm(V, sx), 0, [1, 2], -.8, .8); m = arm(P, sx); isarm |= m
        t = np.clip((sx * P[m, 0] - .19) / .04, 0, 1)[:, None]; O[m] = f(P[m, 0]) * t + trunk(P[m, 1]) * (1 - t)
        leg = lambda A: (sx * A[:, 0] > 0) & (A[:, 1] < .82)
        f = field(leg(P), leg(V), 1, [0, 2], 0, .82); m = (sx * P[:, 0] > 0) & (P[:, 1] < .82) & ~isarm
        t = np.clip((.82 - P[m, 1]) / .08, 0, 1)[:, None]; O[m] = f(P[m, 1]) * t + trunk(P[m, 1]) * (1 - t)
    rest = (P[:, 1] >= .82) & ~isarm; O[rest] = trunk(P[rest, 1])
    return O


def texels(g, p, img_size):
    """every texel of a primitive's texture that the mesh covers: (texel index, its 3D point)"""
    P = g.acc(p['attributes']['POSITION']).astype(float); UV = g.acc(p['attributes']['TEXCOORD_0']).astype(float)
    T = g.acc(p['indices']).reshape(-1, 3).astype(int); W, H = img_size
    uv = UV * [W, H] - .5; idx, pos = [], []
    for tri in T:
        a, b, c = uv[tri]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, W - 1) + 1), np.arange(max(y0, 0), min(y1, H - 1) + 1))
        q = np.c_[xs.ravel(), ys.ravel()].astype(float); m = np.array([b - a, c - a]).T
        if abs(np.linalg.det(m)) < 1e-9: continue
        l = np.linalg.solve(m, (q - a).T).T; bc = np.c_[1 - l.sum(1), l]; ok = (bc >= -1e-3).all(1)
        if ok.any():
            idx.append((q[ok, 1] * W + q[ok, 0]).astype(np.int64)); pos.append(bc[ok] @ P[tri])
    return np.concatenate(idx), np.concatenate(pos)


def eye_centres(img, idx, pos):
    """the two eyes on the 3D face: the face drawn from the front out of its texels, found by MediaPipe"""
    import facemesh, cv2
    col = np.asarray(img.convert('RGB')).reshape(-1, 3)[idx]
    face = pos[:, 2] > np.percentile(pos[:, 2], 60); fp, fc = pos[face], col[face]
    px = 2500.0; x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2])
    pic = np.full((h, w, 3), 255, np.uint8); where = np.full((h, w), -1, np.int64)
    pic[iy[order], ix[order]] = fc[order]; where[iy[order], ix[order]] = np.flatnonzero(face)[order]
    L = facemesh.find(cv2.cvtColor(pic, cv2.COLOR_RGB2BGR))
    assert L is not None, 'no face found on the GLB'
    L = np.asarray(L)[:, :2] * [w, h]; tree = cKDTree(np.c_[ix, iy][where[iy, ix] >= 0] if False else np.c_[ix, iy])
    out = []
    for e in ([33, 133, 159, 145, 160, 144, 158, 153], [362, 263, 386, 374, 385, 380, 387, 373]):
        _, k = tree.query(L[e]); q = fp[k]; out.append((q.mean(0), float(np.linalg.norm(q[0] - q[1]))))
    return out, pic


def eyes(g, S):
    p = prim(g, 'Head'); ti = g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = g.j['textures'][ti]['source']; img = g.image(ii).convert('RGB'); W, H = img.size
    idx, pos = texels(g, p, (W, H)); centres, pic = eye_centres(img, idx, pos)
    flat = np.asarray(img).reshape(-1, 3).copy(); src = flat.copy(); tree = cKDTree(pos)
    for c, width in centres:
        R0, R1 = .45 * width, 1.3 * width         # the eye and its lids; the brows stay put
        near = np.linalg.norm(pos - c, axis=1) < R1; r = np.linalg.norm(pos[near] - c, axis=1)
        t = np.clip((r - R0) / (R1 - R0), 0, 1); t = t * t * (3 - 2 * t); k = (1 / S) * (1 - t) + t
        _, j = tree.query(c + (pos[near] - c) * k[:, None]); flat[idx[near]] = src[idx[j]]
    g.set_image(ii, Image.fromarray(flat.reshape(H, W, 3)))
    def k_of(r, R0, R1):
        t = np.clip((r - R0) / (R1 - R0), 0, 1); t = t * t * (3 - 2 * t); return (1 / S) * (1 - t) + t
    for name in ('Lashes', 'LashesBrows'):          # the lashes go where their texels went: p with c + (p - c) k(|p - c|) = q
        q = prim(g, name); Q = g.acc(q['attributes']['POSITION']).astype(float); out = Q.copy()
        for c, width in centres:
            R0, R1 = .45 * width, 1.3 * width; dq = Q - c; near = np.linalg.norm(dq, axis=1) < R1
            p_ = dq[near].copy()
            for _ in range(20):
                p_ = dq[near] / k_of(np.linalg.norm(p_, axis=1), R0, R1)[:, None]
            out[near] = c + p_
        g.set_acc(q['attributes']['POSITION'], out)
    return centres, pic


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def clothes(g, lock, shorts=None, top=False):
    """the clothes painted on the body's texture: `top` takes the old bust's light and shade off the top (its fabric
    kept); `shorts` (m above the floor) paints the legs below it as skin, with a hem"""
    import cv2
    p = prim(g, 'Body'); ti = g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = g.j['textures'][ti]['source']; img = np.asarray(g.image(ii).convert('RGB')).astype(float); H, W = img.shape[:2]
    idx, pos = texels(g, p, (W, H)); flat = img.reshape(-1, 3); col = flat[idx]
    c = (lock.get('model_lock', lock).get('build') or {}).get('colours') or {}
    ref = {'top': hex_rgb(c.get('top', '#a2656b')), 'bottom': hex_rgb(c.get('bottom', '#454449'))}
    lab = lambda x: cv2.cvtColor(np.clip(x, 0, 255).astype(np.uint8).reshape(-1, 1, 3), cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(float)
    L = lab(col); chroma = lambda r: np.linalg.norm(L[:, 1:] - lab(r[None])[0, 1:], axis=1)
    # skin: the arms tell skin from clothes; the bare belly, under the top, gives the legs' colour
    arm = np.abs(pos[:, 0]) > .35; skin = np.median(col[arm], 0)
    is_skin = np.linalg.norm(L[:, 1:] - lab(skin[None])[0, 1:], axis=1) < 8
    belly = is_skin & (np.abs(pos[:, 0]) < .1) & (pos[:, 2] > 0) & (pos[:, 1] > .9) & (pos[:, 1] < 1.05)
    if belly.sum() > 100: skin = np.median(col[belly], 0)
    out = flat.copy(); done = {}
    if top:
        # the top: the photos' old bust light and shade off, its fine fabric kept. The local brightness is taken
        # from neighbours on the body (3D), not across the texture: the texture is many pieces, and a blur over it
        # mixed the pieces' edges into jagged patches (the person: 「衣服打光會怪怪的」)
        m = np.flatnonzero((chroma(ref['top']) < 10) & (pos[:, 1] > .95) & ~is_skin)
        lum = col.mean(1); sub = m[::30]; _, nb = cKDTree(pos[sub]).query(pos[m], k=48)
        local = np.median(lum[sub][nb], 1); fine = np.clip(lum[m] / np.maximum(local, 1), .94, 1.06)
        base = np.median(col[m], 0); out[idx[m]] = base * fine[:, None]; done['top'] = int(len(m))
        # the top's sides under the arms: the photos' arms hung there and painted skin on the fabric. From the
        # top's hem up to just under the armpit (the arm's lowest point at the torso's edge), the sides are fabric.
        P = g.acc(p['attributes']['POSITION']); armpit = P[(np.abs(P[:, 0]) > .19) & (np.abs(P[:, 0]) < .23) & (P[:, 1] > 1.1), 1].min()
        hem = np.percentile(pos[m, 1], 2); cz = np.median(pos[m, 2]); ang = np.degrees(np.arctan2(np.abs(pos[:, 0]), pos[:, 2] - cz))
        # the back is a racerback and the release's back is right: the fill tapers down to nothing toward the back
        # (issue 488 「衣服很奇怪」: square flaps stood out beside the straps)
        t = np.clip((ang - 90) / 25, 0, 1); t = t * t * (3 - 2 * t); top_y = (armpit - .006) * (1 - t) + hem * t
        side = (np.abs(pos[:, 0]) < .19) & (pos[:, 1] > hem) & (pos[:, 1] < top_y) & (ang > 35) & (ang < 145) & is_skin
        out[idx[side]] = base; done['top_sides'] = int(side.sum())
    if top and shorts is not None:
        # the shorts: the photos' shadow in the crotch and the folds' big dark blots evened out on the body, fine weave kept
        b = np.flatnonzero((chroma(ref['bottom']) < 12) & (pos[:, 1] > shorts) & (pos[:, 1] < 1.05) & ~is_skin & (L[:, 0] < 120))
        lum_b = col.mean(1); sb = b[::30]; _, nb = cKDTree(pos[sb]).query(pos[b], k=48)
        fine_b = np.clip(lum_b[b] / np.maximum(np.median(lum_b[sb][nb], 1), 1), .92, 1.08)
        out[idx[b]] = np.median(col[b], 0) * fine_b[:, None]; done['shorts'] = int(len(b))
    if shorts is not None:
        sat = np.linalg.norm(L[:, 1:] - 128, axis=1); skin_sat = np.linalg.norm(lab(skin[None])[0, 1:] - 128)
        legs = (pos[:, 1] < shorts) & ~is_skin & ((L[:, 0] < 120) | (sat < .5 * skin_sat))   # the cuff's grey edge too
        hem = legs & (pos[:, 1] > shorts - .012)
        # the legs' own small folds of light and shade, not the photos' front-to-back light (the scene lights them)
        lum = col.mean(1); li = np.flatnonzero(legs); sub = li[::50]; tree = cKDTree(pos[sub])
        _, nb = tree.query(pos[li], k=64); local = np.median(lum[sub][nb], 1)
        shade = np.ones(len(lum)); shade[li] = np.clip(lum[li] / np.maximum(local, 1), .9, 1.08)
        out[idx[legs]] = skin * shade[legs, None]; out[idx[hem]] = ref['bottom'] * .8; done['legs'] = int(legs.sum())
        # the texels just outside each piece of the atlas are read at its edges: give them the skin too
        m = np.zeros(H * W, np.uint8); m[idx[legs & ~hem]] = 1; m = m.reshape(H, W)
        covered = np.zeros(H * W, np.uint8); covered[idx] = 1; covered = covered.reshape(H, W)
        # the old cuff's shadow line: below the shorts, a texel much darker than the skin round it takes their colour
        below = np.flatnonzero((pos[:, 1] < shorts - .015) & (pos[:, 1] > .1))    # above the feet: toes keep their shade
        new = out[idx[below]]; nl = new.mean(1)
        sub = below[::40]; _, nb = cKDTree(pos[sub]).query(pos[below], k=48)
        ref_l = np.median(out[idx[sub]].mean(1)[nb], 1); dark = (nl < .95 * ref_l) | (nl > 1.035 * ref_l)          # its light edge too
        out[idx[below[dark]]] = np.median(out[idx[sub]][nb[dark]], 1); done['dark_line'] = int(dark.sum())
        # pad every piece outward from its own texels (the old colours past the edges show as seams)
        o3 = out.reshape(H, W, 3).astype(np.float32); have = covered.astype(np.float32)
        for _ in range(6):
            num = cv2.blur(o3 * have[..., None], (3, 3)); den = cv2.blur(have, (3, 3))
            grow = (have == 0) & (den > 0); o3[grow] = num[grow] / den[grow, None]; have[grow] = 1
        out = o3.reshape(-1, 3)
    g.set_image(ii, Image.fromarray(np.clip(out, 0, 255).astype(np.uint8).reshape(H, W, 3)))
    return done

def neat_top(g, lock, radius=.009, creases=.012, hem=None, colour=None, was=None):
    """the top's edges made smooth and its creases taken off (the person, 2026-12-14: 「衣服在肩膀的一環不順，幫忙順一下」).
    Run after clothes(). Where the top is, is smoothed over the body's surface (a Gaussian, sigma `radius` m, over 3D
    neighbours) and cut again at one half: the wiggles of the armholes, the neckline and the hem go, the shapes
    stay. Texels that change side take the top's colour or the skin's nearby; the edge is a clean 1 mm blend.
    Inside the top the fabric's light and shade is held within +-`creases` (the old folds under the bust showed)."""
    import cv2
    p = prim(g, 'Body'); ti = g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = g.j['textures'][ti]['source']; img = np.asarray(g.image(ii).convert('RGB')).astype(float); H, W = img.shape[:2]
    idx, pos = texels(g, p, (W, H)); flat = img.reshape(-1, 3)
    c = (lock.get('model_lock', lock).get('build') or {}).get('colours') or {}; ref = hex_rgb(was or c.get('top', '#a2656b'))
    lab = lambda x: cv2.cvtColor(np.clip(x, 0, 255).astype(np.uint8).reshape(-1, 1, 3), cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(float)
    r = np.flatnonzero((pos[:, 1] > .93) & (pos[:, 1] < 1.42) & (np.abs(pos[:, 0]) < .24)); col = flat[idx[r]]; q = pos[r]; L = lab(col)
    top = np.linalg.norm(L[:, 1:] - lab(ref[None])[0, 1:], axis=1) < 10
    arm = np.abs(pos[:, 0]) > .35; skin_ab = lab(np.median(flat[idx[arm]], 0)[None])[0, 1:]
    top &= np.linalg.norm(L[:, 1:] - skin_ab, axis=1) >= 8
    base = np.median(col[top], 0)
    if colour: base = hex_rgb(colour)          # the top in another colour (the person, 2026-12-14: 「衣服顏色是不是太暗」)
    if hem is not None:
        # a level hem `hem` m lower (the person, 2026-12-14: 「側面、45度也要好看」): the old hem ran along the fold under
        # the bust, and from 45 degrees it showed as a flap and a wavy line; lower, it lies flat on the ribs
        chest = np.abs(q[:, 0]) < .2; old = np.percentile(q[top & chest, 1], 3); line = old - hem
        top = np.where(chest & (q[:, 1] < old + .05), q[:, 1] > line, top)
    # samples of the surface, each weighted by the area it stands for (the atlas's pieces differ in texel size)
    sub = np.arange(0, len(r), 80); tree = cKDTree(q[sub]); area = tree.query(q[sub], k=9)[0][:, -1] ** 2
    d, nb = tree.query(q, k=128); w = area[nb] * np.exp(-d ** 2 / (2 * radius ** 2)) + 1e-12
    soft = (top[sub][nb] * w).sum(1) / w.sum(1)
    # the skin near each texel: the median of the nearest skin samples
    sk = sub[~top[sub]]; _, ns = cKDTree(q[sk]).query(q, k=16); near_skin = np.median(col[sk][ns], 1)
    lum = col.mean(1); tp = sub[top[sub]]; _, nt = cKDTree(q[tp]).query(q, k=48); local = np.median(lum[tp][nt], 1)
    fabric = base * np.clip(np.where(top, lum / np.maximum(local, 1), 1), 1 - creases, 1 + creases)[:, None]
    a = np.clip((soft - .5) / .08 + .5, 0, 1)[:, None]            # 0 skin, 1 top; about 1 mm wide
    was_skin = np.where(top[:, None], near_skin, col)
    new = a * fabric + (1 - a) * was_skin
    out = flat.copy(); out[idx[r]] = new
    covered = np.zeros(H * W, np.float32); covered[idx] = 1; o3 = out.reshape(H, W, 3).astype(np.float32); have = covered.reshape(H, W)
    for _ in range(6):
        num = cv2.blur(o3 * have[..., None], (3, 3)); den = cv2.blur(have, (3, 3))
        grow = (have == 0) & (den > 0); o3[grow] = num[grow] / den[grow, None]; have[grow] = 1
    g.set_image(ii, Image.fromarray(np.clip(o3, 0, 255).astype(np.uint8)))
    return dict(to_top=int(((soft > .5) & ~top).sum()), to_skin=int(((soft <= .5) & top).sum()), top=int(top.sum()))


def recolour_shorts(g, colour, lo=.60, hi=1.07):
    """the shorts in another colour (the person, 2026-12-14: 「褲子？」 after the top's): the dark, colourless texels
    between the shorts' hem and the waist take `colour`, each keeping its own light and shade within a tenth"""
    import cv2
    p = prim(g, 'Body'); ti = g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = g.j['textures'][ti]['source']; img = np.asarray(g.image(ii).convert('RGB')).astype(float); H, W = img.shape[:2]
    idx, pos = texels(g, p, (W, H)); flat = img.reshape(-1, 3); r = np.flatnonzero((pos[:, 1] > lo) & (pos[:, 1] < hi) & (np.abs(pos[:, 0]) < .25))
    col = flat[idx[r]]; lum = col.mean(1); m = (lum < 110) & (np.ptp(col, axis=1) < 28); ref = np.median(lum[m])
    out = flat.copy(); out[idx[r[m]]] = hex_rgb(colour) * np.clip(lum[m] / ref, .88, 1.1)[:, None]
    covered = np.zeros(H * W, np.float32); covered[idx] = 1; o3 = out.reshape(H, W, 3).astype(np.float32); have = covered.reshape(H, W)
    for _ in range(6):
        num = cv2.blur(o3 * have[..., None], (3, 3)); den = cv2.blur(have, (3, 3))
        grow = (have == 0) & (den > 0); o3[grow] = num[grow] / den[grow, None]; have[grow] = 1
    g.set_image(ii, Image.fromarray(np.clip(o3, 0, 255).astype(np.uint8))); return int(m.sum())


def wrists(g, radius=.10, iters=120, thumb=0):
    """Smooths the skin around each wrist (the person, 2026-12-14: 「手腕不正常」「拇指到手肘」): the release's
    hand meets the forearm in a sharp notch on the thumb side, seen when the arms are raised. Taubin smoothing
    on the welded body mesh, fading out by `radius` from the wrist joint; weights and UVs are kept."""
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float); I = g.acc(p['indices']).astype(int).reshape(-1, 3)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Q = P[wid].copy(); n = len(Q); T = inv[I]
    e = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; e = np.unique(np.sort(e, 1), axis=0)
    from scipy.sparse import coo_matrix
    A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.asarray(A.sum(1)).ravel(); f = np.zeros(n)
    for side in ('Left', 'Right'):
        jpos = np.linalg.inv(IB[names.index(side + 'Hand')])[:3, 3]
        d = np.linalg.norm(Q - jpos, axis=1); t = np.clip(1 - d / radius, 0, 1); f = np.maximum(f, t * t * (3 - 2 * t))
    X = Q.copy()
    if thumb:
        # the thumb's root: plain Laplacian (fills the notch between the wrist and the thumb), 4 cm around the
        # point between the wrist joint and the thumb's first joint
        h = np.zeros(n)
        for side in ('Left', 'Right'):
            c = (np.linalg.inv(IB[names.index(side + 'Hand')])[:3, 3] + np.linalg.inv(IB[names.index(side + 'HandThumb1')])[:3, 3]) / 2
            d = np.linalg.norm(Q - c, axis=1); t = np.clip(1 - d / .06, 0, 1); h = np.maximum(h, t * t * (3 - 2 * t))
        # outward only: a point in a hollow moves out toward its neighbours, a ridge stays
        v0 = X[T[:, 0]]; fn0 = np.cross(X[T[:, 1]] - v0, X[T[:, 2]] - v0); Nn = np.zeros_like(X)
        for k in range(3): np.add.at(Nn, T[:, k], fn0)
        Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
        for _ in range(thumb):
            L = A @ X / np.maximum(deg, 1)[:, None] - X; out = np.maximum((L * Nn).sum(1), 0)
            X = X + .5 * h[:, None] * out[:, None] * Nn
    for _ in range(iters):
        for lam in (.5, -.53):
            L = A @ X / np.maximum(deg, 1)[:, None] - X; X = X + lam * f[:, None] * L
    moved = np.linalg.norm(X - Q, axis=1)
    g.set_acc(p['attributes']['POSITION'], X[inv])
    # normals of the moved skin, from the welded faces
    v0, v1, v2 = X[T[:, 0]], X[T[:, 1]], X[T[:, 2]]; fn = np.cross(v1 - v0, v2 - v0); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, T[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    old = g.acc(p['attributes']['NORMAL']).astype(float); hit = f[inv] > 0
    old[hit] = N[inv][hit]; g.set_acc(p['attributes']['NORMAL'], old.astype(np.float32))
    return float(moved.max()), int((f > 0).sum())


def close_wrists(g, window=.016, ds=.002, nb=36, reach=(-.09, .04), most=.012):
    """Fills narrow hollows in each wrist's outline (the person, 2026-12-14: 「拇指到手肘」, a picture circling the
    hollow on the thumb side between the forearm and the hand). Around the forearm's line, every slice along it is
    measured by angle; the outline's radius is closed (dilate then erode, `window` long) along the arm, so hollows
    shorter than the window fill and the wrist's own narrowing stays. Outer points move out to it, at most `most`."""
    from scipy.ndimage import grey_closing
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float); I = g.acc(p['indices']).astype(int).reshape(-1, 3)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    X = P.copy(); total = 0
    for side in ('Left', 'Right'):
        h, f, t = J(side + 'Hand'), J(side + 'ForeArm'), J(side + 'HandThumb1')
        ax = (h - f) / np.linalg.norm(h - f); u = t - h; u -= ax * (u @ ax); u /= np.linalg.norm(u); v = np.cross(ax, u)
        ids = [names.index(side + n) for n in ('Hand', 'ForeArm', 'HandThumb1', 'HandThumb2')]
        mine = (np.isin(Jn, ids) * W).sum(1) > .5
        rel = P - h; s_ = rel @ ax; a_ = rel @ u; b_ = rel @ v; r = np.hypot(a_, b_); th = np.arctan2(b_, a_)
        sel = mine & (s_ > reach[0]) & (s_ < reach[1])
        si = np.clip(((s_ - reach[0]) / ds).astype(int), 0, int((reach[1] - reach[0]) / ds)); ti = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        R = np.full((si.max() + 1, nb), np.nan)
        for a, b, rr in zip(si[sel], ti[sel], r[sel]):
            if not (R[a, b] >= rr): R[a, b] = rr
        for b in range(nb):  # empty slices take their neighbours along the arm
            col = R[:, b]; ok = ~np.isnan(col)
            if ok.sum() > 1: R[:, b] = np.interp(np.arange(len(col)), np.flatnonzero(ok), col[ok])
        R = np.nan_to_num(R); C = grey_closing(R, size=(int(window / ds) | 1, 1))
        fill = np.clip(C - R, 0, most)
        k = sel & (r > .75 * R[si, ti])  # only the outline moves
        ramp = np.clip(np.minimum(s_ - reach[0], reach[1] - s_) / .015, 0, 1)
        dr = fill[si, ti] * ramp * k
        X += (dr * np.cos(th))[:, None] * u + (dr * np.sin(th))[:, None] * v; total = max(total, dr.max())
    # moves are per raw vertex; points split at UV seams share a position, so they get the same move
    key = np.round(P / 1e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); cnt = np.bincount(inv); D /= cnt[:, None]
    X = P + D[inv]; g.set_acc(p['attributes']['POSITION'], X)
    return float(total)

def thumb_roots(g, near=.03, rings=2, iters=300):
    """The hollow at each wrist's thumb side (the person, 2026-12-14: a picture circling it): the skin there is
    pulled in where the thumb's first bone takes most of the weight right at the wrist. Those points (thumb weight
    over 0.3, within `near` of the wrist joint) and `rings` rings around them are relaxed to the smooth surface
    their border spans (plain Laplacian, border fixed), which fills the hollow without touching the thumb or palm."""
    from scipy.sparse import coo_matrix
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float); I = g.acc(p['indices']).astype(int).reshape(-1, 3)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Q = P[wid].copy(); n = len(Q); T = inv[I]
    e = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0)
    A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); deg = np.asarray(A.sum(1)).ravel()
    mask = np.zeros(n, bool); seeds = 0
    for side in ('Left', 'Right'):
        th = (np.isin(Jn, [names.index(side + 'HandThumb1')]) * W).sum(1)[wid]
        s = (th > .3) & (np.linalg.norm(Q - J(side + 'Hand'), axis=1) < near); seeds += int(s.sum()); m = s.copy()
        for _ in range(rings): m = m | (A @ m.astype(float) > 0)
        mask |= m
    X = Q.copy()
    for _ in range(iters):
        L = A @ X / np.maximum(deg, 1)[:, None] - X; X[mask] += .5 * L[mask]
    moved = np.linalg.norm(X - Q, axis=1).max()
    g.set_acc(p['attributes']['POSITION'], X[inv])
    v0 = X[T[:, 0]]; fn = np.cross(X[T[:, 1]] - v0, X[T[:, 2]] - v0); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, T[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    ring = mask.copy()
    for _ in range(2): ring = ring | (A @ ring.astype(float) > 0)
    old = g.acc(p['attributes']['NORMAL']).astype(float); hit = ring[inv]; old[hit] = N[inv][hit]; g.set_acc(p['attributes']['NORMAL'], old.astype(np.float32))
    return float(moved), seeds, int(mask.sum())

def loft_wrists(g, s0=-.035, s1=.04, nb=24, slab=.005):
    """Reshapes each wrist between a clean forearm ring (s0 before the wrist joint) and the hand's base (s1 after)
    (the person, 2026-12-14: a picture circling the thumb side of the wrist, 「拇指到手肘」). The release's
    forearm ends in a flange 5 cm out on the thumb side and then a bite 2 cm in; the outline is set to run straight
    from one ring to the other, by angle around the arm. Only the outline moves (inner points keep their depth)."""
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    X = P.copy(); most = 0
    for side in ('Left', 'Right'):
        h, f, t = J(side + 'Hand'), J(side + 'ForeArm'), J(side + 'HandThumb1')
        ax = (h - f) / np.linalg.norm(h - f); u = t - h; u -= ax * (u @ ax); u /= np.linalg.norm(u); v = np.cross(ax, u)
        ids = [names.index(side + n) for n in ('Hand', 'ForeArm', 'HandThumb1', 'HandThumb2')]
        mine = (np.isin(Jn, ids) * W).sum(1) > .5
        r = P - h; s_ = r @ ax; a = r @ u; b = r @ v; R = np.hypot(a, b); th = np.arctan2(b, a)
        tb = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        def ring(at):
            out = np.full(nb, np.nan)
            for k in range(nb):
                m = mine & (np.abs(s_ - at) < slab) & (tb == k)
                if m.any(): out[k] = R[m].max()
            ok = ~np.isnan(out); xs = np.arange(3 * nb) - nb
            return np.interp(np.arange(nb), xs[np.tile(ok, 3)], np.tile(out, 3)[np.tile(ok, 3)])
        A0, A1 = ring(s0), ring(s1)
        inside = mine & (s_ > s0) & (s_ < s1)
        sb = np.floor((s_ - s0) / slab).astype(int)
        for k in range(nb):
            for q in np.unique(sb[inside & (tb == k)]):
                m = inside & (tb == k) & (sb == q); Rs = R[m].max()
                w = np.clip((s0 + (q + .5) * slab - s0) / (s1 - s0), 0, 1); want = A0[k] * (1 - w) + A1[k] * w
                outer = m & (R > .8 * Rs)
                scale = want / Rs; newR = R[outer] * scale
                d = (newR - R[outer]); most = max(most, np.abs(d).max())
                X[outer] += (d * np.cos(th[outer]))[:, None] * u + (d * np.sin(th[outer]))[:, None] * v
    key = np.round(P / 1e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]
    g.set_acc(p['attributes']['POSITION'], P + D[inv]); return float(most)

def loft_wrists2(g, s0=-.035, s1=.04, nb=24, slab=.005, blur=(1.5, 1.5)):
    """Like loft_wrists, but smooth: the wanted radius over the measured one is a scale field on (along the arm,
    around it), blurred, read bilinearly at every point, and applied to every point's radius (not only the outline),
    fading to 1 at both rings with a smoothstep. No steps between bins, no crease between outline and inner points."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    X = P.copy(); most = 0
    for side in ('Left', 'Right'):
        h, f, t = J(side + 'Hand'), J(side + 'ForeArm'), J(side + 'HandThumb1')
        ax = (h - f) / np.linalg.norm(h - f); u = t - h; u -= ax * (u @ ax); u /= np.linalg.norm(u); v = np.cross(ax, u)
        ids = [names.index(side + n) for n in ('Hand', 'ForeArm', 'HandThumb1', 'HandThumb2')]
        mine = (np.isin(Jn, ids) * W).sum(1) > .5
        r = P - h; s_ = r @ ax; R = np.hypot(r @ u, r @ v); th = np.arctan2(r @ v, r @ u)
        ns = int(round((s1 - s0) / slab)) + 1; ss = s0 + np.arange(ns) * slab
        tb = ((th + np.pi) / (2 * np.pi) * nb)
        M = np.full((ns, nb), np.nan)
        for i, at in enumerate(ss):
            for k in range(nb):
                m = mine & (np.abs(s_ - at) < slab) & (tb.astype(int) % nb == k)
                if m.any(): M[i, k] = R[m].max()
        for i in range(ns):  # fill empty bins around the ring
            row = M[i]; ok = ~np.isnan(row)
            if ok.any(): xs = np.arange(3 * nb) - nb; M[i] = np.interp(np.arange(nb), xs[np.tile(ok, 3)], np.tile(row, 3)[np.tile(ok, 3)])
        for k in range(nb):
            col = M[:, k]; ok = ~np.isnan(col); M[:, k] = np.interp(np.arange(ns), np.flatnonzero(ok), col[ok])
        w = np.linspace(0, 1, ns)[:, None]; want = M[0] * (1 - w) + M[-1] * w
        S = want / M; S = gaussian_filter(np.tile(S, (1, 3)), blur, mode='nearest')[:, nb:2 * nb]
        S = 1 + (S - 1) * (np.sin(np.pi * w) ** 0.5)  # 1 at both rings
        inside = mine & (s_ > s0) & (s_ < s1)
        si = (s_[inside] - s0) / slab; ti = tb[inside] - .5
        St = np.tile(S, (1, 3))
        sc = map_coordinates(St, [si, ti + nb], order=1, mode='nearest')
        d = R[inside] * (sc - 1); most = max(most, np.abs(d).max())
        X[inside] += (d * np.cos(th[inside]))[:, None] * u + (d * np.sin(th[inside]))[:, None] * v
    key = np.round(P / 1e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]
    g.set_acc(p['attributes']['POSITION'], P + D[inv]); return float(most)

def mirror_wrist(g, s0=-.15, s1=.05, nb=36, slab=.004, blur=(1.5, 1.0), src='Left', dst='Right', thumb_only=1.0):
    """The right wrist's outline set to the left wrist's, mirrored (the person, 2026-12-14: 「不是很順」 after
    v0.17.25; the left wrist has no hollow). Around each forearm's line the outline's radius is measured by
    (along the arm, angle from the thumb); the right's points are scaled by left / right, the scale field blurred,
    read bilinearly, faded to 1 at both ends, applied to every point (outline and inside alike)."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    ns = int(round((s1 - s0) / slab)) + 1
    def frame(side):
        h, f, t = J(side + 'Hand'), J(side + 'ForeArm'), J(side + 'HandThumb1')
        ax = (h - f) / np.linalg.norm(h - f); u = t - h; u -= ax * (u @ ax); u /= np.linalg.norm(u); v = np.cross(ax, u)
        if side == 'Left': v = -v  # mirrored: the angle runs the same way on both arms
        ids = [names.index(side + n) for n in ('Hand', 'ForeArm', 'HandThumb1', 'HandThumb2')]
        mine = (np.isin(Jn, ids) * W).sum(1) > .5
        r = P - h; s_ = r @ ax; R = np.hypot(r @ u, r @ v); th = np.arctan2(r @ v, r @ u)
        tb = (th + np.pi) / (2 * np.pi) * nb
        M = np.full((ns, nb), np.nan)
        for i in range(ns):
            at = s0 + i * slab
            for k in range(nb):
                m = mine & (np.abs(s_ - at) < slab) & (tb.astype(int) % nb == k)
                if m.any(): M[i, k] = R[m].max()
        for i in range(ns):
            row = M[i]; ok = ~np.isnan(row)
            if ok.any(): xs = np.arange(3 * nb) - nb; M[i] = np.interp(np.arange(nb), xs[np.tile(ok, 3)], np.tile(row, 3)[np.tile(ok, 3)])
        for k in range(nb):
            col = M[:, k]; ok = ~np.isnan(col); M[:, k] = np.interp(np.arange(ns), np.flatnonzero(ok), col[ok])
        return dict(h=h, u=u, v=v, mine=mine, s=s_, R=R, th=th, tb=tb, M=M)
    A, B = frame(src), frame(dst)
    S = A['M'] / B['M']; S = gaussian_filter(np.tile(S, (1, 3)), blur, mode='nearest')
    w = np.linspace(0, 1, ns)[:, None]; S = 1 + (S - 1) * np.sin(np.pi * np.clip(np.minimum(w, 1 - w) / .45, 0, .5)) ** 2
    cen = -np.pi + (np.arange(3 * nb) - nb + .5) * 2 * np.pi / nb; S = 1 + (S - 1) * np.clip(np.cos(cen), 0, 1)[None] ** thumb_only  # the thumb's half only
    inside = B['mine'] & (B['s'] > s0) & (B['s'] < s1)
    sc = map_coordinates(S, [(B['s'][inside] - s0) / slab, B['tb'][inside] - .5 + nb], order=1, mode='nearest')
    R, th = B['R'][inside], B['th'][inside]; d = R * (sc - 1)
    X = P.copy(); X[inside] += (d * np.cos(th))[:, None] * B['u'] + (d * np.sin(th))[:, None] * B['v']
    key = np.round(P / 1e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]
    g.set_acc(p['attributes']['POSITION'], P + D[inv]); return float(np.abs(d).max())

def smooth_wrists(g, s0=-.12, s1=.05, nb=36, slab=.004, sigma_s=3.5, sigma_t=1.0, fade=.35):
    """Both wrists' outlines smoothed all the way round (the person, 2026-12-14: 「不是很順」, then a report
    「這隻手也歪歪的」 on the other wrist). Around each forearm's line the outline's radius R(along, angle) is
    measured, smoothed along the arm (sigma_s slabs) and a little around it, and every point (outline and inside)
    is scaled by smoothed / measured; the scale fades to 1 at both ends. Steps, notches and flanges shorter than
    the smoothing go; the arm's own taper stays."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    ns = int(round((s1 - s0) / slab)) + 1; X = P.copy(); most = 0
    for side in ('Left', 'Right'):
        h, f, t = J(side + 'Hand'), J(side + 'ForeArm'), J(side + 'HandThumb1')
        ax = (h - f) / np.linalg.norm(h - f); u = t - h; u -= ax * (u @ ax); u /= np.linalg.norm(u); v = np.cross(ax, u)
        ids = [names.index(side + n) for n in ('Hand', 'ForeArm', 'HandThumb1', 'HandThumb2')]
        mine = (np.isin(Jn, ids) * W).sum(1) > .5
        r = P - h; s_ = r @ ax; R = np.hypot(r @ u, r @ v); th = np.arctan2(r @ v, r @ u); tb = (th + np.pi) / (2 * np.pi) * nb
        M = np.full((ns, nb), np.nan)
        for i in range(ns):
            for k in range(nb):
                m = mine & (np.abs(s_ - (s0 + i * slab)) < slab) & (tb.astype(int) % nb == k)
                if m.any(): M[i, k] = R[m].max()
        for i in range(ns):
            row = M[i]; ok = ~np.isnan(row)
            if ok.any(): xs = np.arange(3 * nb) - nb; M[i] = np.interp(np.arange(nb), xs[np.tile(ok, 3)], np.tile(row, 3)[np.tile(ok, 3)])
        for k in range(nb):
            col = M[:, k]; ok = ~np.isnan(col); M[:, k] = np.interp(np.arange(ns), np.flatnonzero(ok), col[ok])
        Mt = np.tile(M, (1, 3)); Sm = gaussian_filter(Mt, (sigma_s, sigma_t), mode='nearest')
        S = Sm / Mt; w = np.linspace(0, 1, ns)[:, None]
        S = 1 + (S - 1) * np.sin(np.pi * np.clip(np.minimum(w, 1 - w) / fade, 0, .5)) ** 2
        inside = mine & (s_ > s0) & (s_ < s1)
        sc = map_coordinates(S, [(s_[inside] - s0) / slab, tb[inside] - .5 + nb], order=1, mode='nearest')
        d = R[inside] * (sc - 1); most = max(most, np.abs(d).max())
        X[inside] += (d * np.cos(th[inside]))[:, None] * u + (d * np.sin(th[inside]))[:, None] * v
    key = np.round(P / 1e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]
    g.set_acc(p['attributes']['POSITION'], P + D[inv]); return float(most)


def round_arms(g, much=.85, trim=.95, slab=.01, ease=(.06, .20), end=.05, nb=24):
    """the arms round in section (the person, 2026-12-14, on a side view: 「手臂不是圓形」, then 「手臂就是太方的，有角」):
    the upper arm was 6 cm thick but 9 to 10 cm deep, and once those two were made equal the section was still a
    lozenge: its outline stood 3.2 cm from the middle one way and 4.5 cm another (1.4 times), with corners.
    In 1 cm slices along each arm's bones, about the section's own middle, the outline's distance R(angle) is
    measured in 24 directions; every point is scaled along its own direction by (one radius) / R(angle), the share
    `much` of the way. The one radius is `trim` times the mean of R round the section, the same for both arms.
    Eased in from 6 to 20 cm past the shoulder joint, off before the wrist."""
    from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    X = P.copy(); rep = {}; both = {}
    for side in ('Left', 'Right'):
        a, e, h = J(side + 'Arm'), J(side + 'ForeArm'), J(side + 'Hand'); L1, L2 = np.linalg.norm(e - a), np.linalg.norm(h - e)
        ax1, ax2 = (e - a) / L1, (h - e) / L2; bis = ax1 + ax2; bis /= np.linalg.norm(bis)
        ids = [names.index(side + n) for n in ('Arm', 'ForeArm', 'Hand')]; share = (np.isin(Jn, ids) * W).sum(1); mine = share > .5
        fore = (P - e) @ bis > 0; o = np.where(fore[:, None], e, a); ax = np.where(fore[:, None], ax2, ax1)
        r = P - o; along = (r * ax).sum(1); s_ = np.where(fore, L1 + along, along); perp = r - along[:, None] * ax
        up = np.array([0, 1.0, 0]); u = up - (ax @ up)[:, None] * ax; u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(ax, u)
        pu, pv = (perp * u).sum(1), (perp * v).sum(1); ns = int((L1 + L2 - end) / slab); si = (s_ / slab).astype(int); ok = mine & (si >= 0) & (si < ns); wide = (share > .15) & (si >= 0) & (si < ns)
        lo = np.full((ns, 2), np.inf); hi = np.full((ns, 2), -np.inf)
        for c, q in enumerate((pu, pv)): np.minimum.at(lo[:, c], si[ok], q[ok]); np.maximum.at(hi[:, c], si[ok], q[ok])
        good = np.isfinite(lo[:, 0]) & (hi[:, 0] - lo[:, 0] > .02); k = np.arange(ns)
        fill = lambda y: gaussian_filter1d(np.interp(k, k[good], y[good]), 1.5, mode='nearest')
        cu, cv = fill((lo[:, 0] + hi[:, 0]) / 2), fill((lo[:, 1] + hi[:, 1]) / 2)
        t = np.clip(s_ / slab - .5, 0, ns - 1); du, dv = pu - np.interp(t, k, cu), pv - np.interp(t, k, cv)
        R = np.hypot(du, dv); th = np.arctan2(dv, du); tb = (th + np.pi) / (2 * np.pi) * nb
        M = np.full((ns, nb), np.nan); np.fmax.at(M, (si[ok], tb[ok].astype(int) % nb), R[ok])
        for i_ in range(ns):
            row = M[i_]; gd = ~np.isnan(row)
            if gd.sum() >= 4: xs = np.arange(3 * nb) - nb; M[i_] = np.interp(np.arange(nb), xs[np.tile(gd, 3)], np.tile(row, 3)[np.tile(gd, 3)])
            else: M[i_] = np.nan
        for c in range(nb):
            col = M[:, c]; gd = ~np.isnan(col); M[:, c] = np.interp(k, k[gd], col[gd])
        Ms = gaussian_filter(np.tile(M, (1, 3)), (1.5, 1.2), mode='nearest')      # the outline, its measuring grain off
        both[side] = dict(o=o, ax=ax, u=u, v=v, along=along, s_=s_, du=du, dv=dv, R=R, tb=tb, t=t, ok=wide, soft=step(share, .15, .7), ns=ns, L=L1 + L2, cu=cu, cv=cv, M=Ms, mean=Ms[:, nb:2 * nb].mean(1))
    n = min(b['ns'] for b in both.values()); rt = trim * sum(b['mean'][:n] for b in both.values()) / 2     # one radius for both arms
    for side, b in both.items():
        k = np.arange(n); x = (k + .5) * slab; w = much * step(x, *ease) * step(-x, -(b['L'] - end), -(b['L'] - end - .06))
        ok = b['ok'] & (b['s_'] < n * slab); t = np.clip(b['t'][ok], 0, n - 1)
        Rhere = map_coordinates(b['M'][:n], [t, b['tb'][ok] - .5 + nb], order=1, mode='nearest')
        f = 1 + np.interp(t, k, w) * b['soft'][ok] * (np.interp(t, k, rt) / np.maximum(Rhere, 1e-4) - 1)
        nu, nv = np.interp(t, k, b['cu'][:n]) + b['du'][ok] * f, np.interp(t, k, b['cv'][:n]) + b['dv'][ok] * f
        X[ok] = b['o'][ok] + b['along'][ok, None] * b['ax'][ok] + nu[:, None] * b['u'][ok] + nv[:, None] * b['v'][ok]
        m = int(.18 / slab); row = b['M'][m, nb:2 * nb]; rep[side] = (round(float(row.max() / row.min()), 2), round(200 * float(rt[m]), 1))
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]; X = P + D[inv]
    I = g.acc(p['indices']).astype(int).reshape(-1, 3); N = g.acc(p['attributes']['NORMAL']).astype(float)
    Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
    for c in range(3): np.add.at(NN, T[:, c], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = np.linalg.norm(X - P, axis=1) > 5e-5; N[hit] = carry(N, P, I, NN[inv], hit)
    g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N.astype(np.float32))
    return rep


def smooth_arms(g, sigma=.045, slab=.006, nb=24, ends=(.11, .05), fade=.25, forearm=.9):
    """the arms' outlines smooth from shoulder to wrist (the person, 2026-12-14: 「手的形狀不順，特別是做動作的時候」): the
    upper arm had been slimmed and the forearm not, so the arm stepped out at the elbow and bulged below it.
    Around the upper arm's bone and the forearm's bone the outline's radius R(along the arm, angle) is measured,
    smoothed along the arm (sigma m) and a little around it, and every point is scaled by smoothed / measured
    about its bone; the scale fades to 1 near the shoulder and the wrist (the wrists have their own pass)."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    Jn = g.acc(p['attributes']['JOINTS_0']).astype(int); W = g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    X = P.copy(); most = 0.0; prof = {}
    for side in ('Left', 'Right'):
        a, e, h = J(side + 'Arm'), J(side + 'ForeArm'), J(side + 'Hand'); L1, L2 = np.linalg.norm(e - a), np.linalg.norm(h - e)
        ax1, ax2 = (e - a) / L1, (h - e) / L2; bis = ax1 + ax2; bis /= np.linalg.norm(bis)
        ids = [names.index(side + n) for n in ('Arm', 'ForeArm', 'Hand')]; share = (np.isin(Jn, ids) * W).sum(1); mine = share > .5
        fore = (P - e) @ bis > 0; o = np.where(fore[:, None], e, a); ax = np.where(fore[:, None], ax2, ax1)
        r = P - o; along = (r * ax).sum(1); s_ = np.where(fore, L1 + along, along); perp = r - along[:, None] * ax
        up = np.array([0, 1.0, 0]); u = up - (ax @ up)[:, None] * ax; u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(ax, u)
        R = np.linalg.norm(perp, axis=1); th = np.arctan2((perp * v).sum(1), (perp * u).sum(1)); tb = (th + np.pi) / (2 * np.pi) * nb
        s0, s1 = ends[0], L1 + L2 - ends[1]; ns = int(round((s1 - s0) / slab)) + 1; M = np.full((ns, nb), np.nan)
        si = np.round((s_ - s0) / slab).astype(int); ok = mine & (si >= 0) & (si < ns)
        np.fmax.at(M, (si[ok], tb[ok].astype(int) % nb), R[ok])
        for i in range(ns):
            row = M[i]; good = ~np.isnan(row)
            if good.any(): xs = np.arange(3 * nb) - nb; M[i] = np.interp(np.arange(nb), xs[np.tile(good, 3)], np.tile(row, 3)[np.tile(good, 3)])
        for k in range(nb):
            col = M[:, k]; good = ~np.isnan(col); M[:, k] = np.interp(np.arange(ns), np.flatnonzero(good), col[good])
        # the scale is the outline smoothed over `sigma` divided by the outline smoothed just enough (1.2 cm, 30 degrees)
        # to drop the measuring's own grain: divided by the raw outline, that grain came out as fine ribs on the skin
        Mt = np.tile(M, (1, 3)); S = gaussian_filter(Mt, (sigma / slab, 2.0), mode='nearest') / gaussian_filter(Mt, (2.0, 2.0), mode='nearest')
        w = np.linspace(0, 1, ns)[:, None]; S = 1 + (S - 1) * np.sin(np.pi * np.clip(np.minimum(w, 1 - w) / fade, 0, .5)) ** 2
        # the forearm slimmer to go with the slimmed upper arm: full at 7 cm past the elbow, easing in from 6 cm
        # before it and out to nothing at the wrist's end
        x = s0 + np.arange(ns) * slab - L1; thin = np.interp(x, [-.06, .07, L2 - ends[1]], [1, forearm, 1])
        S = S * gaussian_filter(thin, 2.0, mode='nearest')[:, None]
        # the change starts past the armpit (11 cm out from the shoulder joint): there the skin is partly the trunk's,
        # and scaling it about the arm's bone left a crease, or ribs where the bones' shares differ point to point
        ok = (share > .15) & (si >= 0) & (si < ns)
        sc = 1 + (map_coordinates(S, [(s_[ok] - s0) / slab, tb[ok] - .5 + nb], order=1, mode='nearest') - 1) * step(share[ok], .15, .7)
        X[ok] = o[ok] + along[ok, None] * ax[ok] + perp[ok] * sc[:, None]; most = max(most, float((R[ok] * np.abs(sc - 1)).max()))
        prof[side] = (M.mean(1), (M * S[:, nb:2 * nb]).mean(1))
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    D = np.zeros((inv.max() + 1, 3)); np.add.at(D, inv, X - P); D /= np.bincount(inv)[:, None]; X = P + D[inv]
    I = g.acc(p['indices']).astype(int).reshape(-1, 3); N = g.acc(p['attributes']['NORMAL']).astype(float)
    Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
    for k in range(3): np.add.at(NN, T[:, k], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = np.linalg.norm(X - P, axis=1) > 5e-5; N[hit] = carry(N, P, I, NN[inv], hit)
    g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N.astype(np.float32))
    return most, prof


def elbow_weights(g, half=.045, joints=(('Arm', 'ForeArm', 'Hand'),)):
    """the elbows bend rounder (the person, 2026-12-14, on the forearm-turn pose: 「要有彎曲的看」): how much of each
    point near the elbow follows the forearm went from 0 to 1 over 4 cm on the upper arm's side but only 2 cm on
    the forearm's, so the bent elbow kept a corner on the outside. Now it eases evenly over `half` m either side of
    the joint (measured across the plane that halves the elbow's angle). Only the split between the upper arm's
    and the forearm's bones changes; any other bone's share of a point stays."""
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float)
    sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [g.j['nodes'][i]['name'] for i in sk['joints']]; J = lambda n: np.linalg.inv(IB[names.index(n)])[:3, 3]
    ja, wa = p['attributes']['JOINTS_0'], p['attributes']['WEIGHTS_0']; Jn = g.acc(ja).astype(int); W = g.acc(wa).astype(float); n = 0
    for side in ('Left', 'Right'):
      for up, mid_, down in joints:        # any hinge: (bone above, bone below, the next one down, for the hinge's own plane)
        a, e, h = J(side + up), J(side + mid_), J(side + down); bis = (e - a) / np.linalg.norm(e - a) + (h - e) / np.linalg.norm(h - e); bis /= np.linalg.norm(bis)
        ia, ie = names.index(side + up), names.index(side + mid_); x = (P - e) @ bis
        tot = ((Jn == ia) | (Jn == ie)) * W; T = tot.sum(1)
        near = np.linalg.norm(P - e, axis=1) < .16
        for v in np.flatnonzero((T > .5) & (np.abs(x) < half + .03) & near):
            f = float(step(np.array([x[v]]), -half, half)[0]); want = {ia: (1 - f) * T[v], ie: f * T[v]}
            keep = [(Jn[v, c], W[v, c]) for c in range(4) if Jn[v, c] not in (ia, ie) and W[v, c] > 0]
            new = sorted(keep + [kv for kv in want.items() if kv[1] > 1e-4], key=lambda kv: -kv[1])[:4]
            tw = sum(w for _, w in new); Jn[v] = 0; W[v] = 0
            for c, (j, w) in enumerate(new): Jn[v, c] = j; W[v, c] = w / tw
            n += 1
    A = g.j['accessors'][ja]; V = g.j['bufferViews'][A['bufferView']]; assert not V.get('byteStride') or V['byteStride'] == 4
    dt = CT[A['componentType']]; b = bytearray(g.views[A['bufferView']]); data = Jn.astype(dt).tobytes(); o = A.get('byteOffset', 0); b[o:o + len(data)] = data; g.views[A['bufferView']] = bytes(b)
    g.set_acc(wa, W); return n


def face_map(g):
    """the head texture, its texels on the 3D face, the face drawn from the front out of them, and MediaPipe's 478
    points on that picture: (img, idx, pos, face, ix, iy, pic, L)"""
    import facemesh, cv2
    p = prim(g, 'Head'); ti = g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = g.j['textures'][ti]['source']; img = g.image(ii).convert('RGB')
    idx, pos = texels(g, p, img.size); col = np.asarray(img).reshape(-1, 3)[idx]
    face = pos[:, 2] > np.percentile(pos[:, 2], 60); fp = pos[face]
    px = 2500.0; x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2])
    pic = np.full((h, w, 3), 255, np.uint8); pic[iy[order], ix[order]] = col[face][order]
    L = facemesh.find(cv2.cvtColor(pic, cv2.COLOR_RGB2BGR)); assert L is not None, 'no face found on the GLB'
    return ii, img, idx, pos, face, ix, iy, pic, np.asarray(L)[:, :2] * [w, h]


OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
        172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
EYE_L = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7]
EYE_R = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]
BROW_L = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]; BROW_R = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
NOSE = [48, 115, 220, 45, 4, 275, 440, 344, 278, 294, 460, 326, 2, 97, 240, 64]


def face_masks(shape, L):
    """soft masks on the front picture: skin, the smile lines, under the eyes, the cheeks' apples, the eyes"""
    import cv2
    h, w = shape; ew = np.linalg.norm(L[33] - L[133]); poly = lambda ids: L[ids].astype(np.int32)
    def m(draw, blur):
        a = np.zeros((h, w), np.uint8); draw(a); a = a.astype(np.float32) / 255
        k = int(blur * ew) | 1; return cv2.GaussianBlur(a, (k, k), 0) if blur else a
    keep = m(lambda a: [cv2.fillPoly(a, [poly(x)], 255) for x in (EYE_L, EYE_R, BROW_L, BROW_R, LIPS, NOSE)], 0)
    keep = cv2.GaussianBlur(cv2.dilate(keep, np.ones((int(.12 * ew),) * 2)), (int(.15 * ew) | 1,) * 2, 0)
    oval = m(lambda a: cv2.fillPoly(a, [poly(OVAL)], 255), .3)
    skin = np.clip(oval - keep, 0, 1)
    tone = np.clip(m(lambda a: cv2.fillPoly(a, [poly(OVAL)], 255), 1.4) * 1.3 - .15, 0, 1) * (1 - .5 * keep)
    y = np.arange(h, dtype=np.float32)[:, None]; mouth, chin = L[14, 1], L[152, 1]   # down to nothing at the chin: the neck is the body's
    tone = tone * np.clip((chin - y) / max(chin - mouth, 1), 0, 1)
    down = np.array([0, 1.0]); out = lambda i, j: (L[i] - L[j]) / np.linalg.norm(L[i] - L[j])
    def folds(a):
        for alar, corner, mid in ((129, 61, 1), (358, 291, 1)):
            o = out(alar, 1); A = L[alar] + o * .12 * ew; B = L[corner] + out(corner, 0) * .22 * ew + down * .25 * ew
            cv2.line(a, tuple(A.astype(int)), tuple(B.astype(int)), 255, int(.30 * ew))
    fold = m(folds, .35) * skin
    def under(a):
        for lid in ([33, 7, 163, 144, 145, 153, 154, 155, 133], [263, 249, 390, 373, 374, 380, 381, 382, 362]):
            top = L[lid] + down * .10 * ew; bot = L[lid[::-1]] + down * .55 * ew
            cv2.fillPoly(a, [np.r_[top, bot].astype(np.int32)], 255)
    eyebag = m(under, .25) * skin
    def apples(a):
        for e, o in ((EYE_L, -1), (EYE_R, 1)):
            c = L[e].mean(0) + down * 1.0 * ew + np.array([o * .15 * ew, 0])
            cv2.circle(a, tuple(c.astype(int)), int(.55 * ew), 255, -1)
    cheek = m(apples, .7) * skin
    eye = m(lambda a: [cv2.fillPoly(a, [poly(x)], 255) for x in (EYE_L, EYE_R)], .04)
    return dict(skin=skin, tone=tone, fold=fold, eyebag=eyebag, cheek=cheek, eye=eye), ew


def face_glow(g, fold=.75, lines=.75, skin=.35, lift=.6, pink=.07, eye=.10, shine=None, px=8000.0):
    """the person, 2026-12-14: 減少法令紋、眼下細紋；皮膚細緻有光澤、保留質感；眼神明亮；氣色粉嫩. Done on the face
    drawn from the front out of the head texture's texels at 0.125 mm a pixel (the texture is an atlas of pieces: a
    blur on it mixes neighbouring pieces), weighted by masks found by MediaPipe on that picture: the middle band of
    detail (folds, fine lines) is taken out, the finest grain kept; under the eyes lifted to the cheeks' brightness;
    a light pink. The change at each pixel is added to every texel drawn there."""
    import cv2
    ii, img, idx, pos, face, ix0, iy0, pic0, L = face_map(g); W, H = img.size
    fp = pos[face]; fi = idx[face]; s = px / 2500.0; L = L * s
    x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2])
    src = np.asarray(img).reshape(-1, 3)
    A = np.zeros((h, w, 3), np.float32); A[iy[order], ix[order]] = src[fi[order]] / 255.0
    have = np.zeros((h, w), np.float32); have[iy, ix] = 1
    M, ew = face_masks((h, w), L); mm = px / 1000.0
    def G(X, sig):
        k = int(6 * sig) | 1; num = cv2.GaussianBlur(X * have[..., None], (k, k), sig); den = cv2.GaussianBlur(have, (k, k), sig)
        return num / np.maximum(den, 1e-6)[..., None]
    A = np.where(have[..., None] > 0, A, G(A, 1.5))     # the few pixels no texel landed on
    have = np.ones_like(have) * (A.sum(2) > 0)
    fine, mid, big = G(A, .35 * mm), G(A, 1.2 * mm), G(A, 4 * mm)
    wt = {k: v[..., None] for k, v in M.items()}
    take = np.clip(skin * wt['skin'] + fold * wt['fold'] + lines * wt['eyebag'], 0, .9)
    B = A - take * (fine - big)                         # folds and fine lines out; the grain finer than .35 mm stays
    lum = lambda X: X @ np.array([.299, .587, .114], np.float32)
    ref = np.median(lum(big)[M['cheek'] > .5])
    gain = np.clip(ref / np.maximum(lum(big), 1e-3), 1, 1.25)[..., None]; B = B * (1 + lift * wt['eyebag'] * (gain - 1))
    tone = np.array([1.035, 1.0, 1.01], np.float32)    # 粉嫩: a little red and light on the skin, more on the cheeks
    B = B * (1 + wt['tone'] * (tone - 1)) * (1 + .02 * wt['tone'])
    blush = np.array([.93, .62, .62], np.float32); B = B + pink * wt['cheek'] * (blush - B)
    if eye:                                             # 眼神明亮: the whites whiter, the iris clearer, a little light
        l = lum(B)[..., None]; white = np.clip((l - .45) / .25, 0, 1)
        B = B + eye * wt['eye'] * (white * (np.array([.97, .96, .96], np.float32) - B) + (1 - white) * .5 * (B - mid) + .15 * B)
    zb = np.full((h, w), -np.inf); np.maximum.at(zb, (iy, ix), fp[:, 2])
    seen = np.clip(1 - (zb[iy, ix] - fp[:, 2]) / .002, 0, 1)[:, None]   # only texels the front picture shows
    D = (B - A)[iy, ix] * seen
    flat = src.astype(np.float32).copy(); np.add.at(flat, fi, 0)
    flat[fi] = np.clip(src[fi] + 255 * D, 0, 255)
    g.set_image(ii, Image.fromarray((flat + .5).astype(np.uint8).reshape(H, W, 3)))
    if shine is not None:
        for m in g.j['materials']:
            if m['name'] == 'Head': m['pbrMetallicRoughness']['roughnessFactor'] = shine
    return dict(eye_width_px=round(float(ew), 1)), M, pic0, L


def bangs(g, n=520, px=5000.0, seed=7, cover=1.0):
    """thin see-through bangs (goal 2026-12-14 「把她變成20歲」: the hair was all pulled back off a bare forehead).
    Strands are drawn on the face seen from the front, from just inside the hairline down toward the brows, in
    loose clumps with gaps, each in the hair's own colour, with a faint shadow on the skin; the change goes to
    every texel the front view shows, as face_glow does. The eyes and brows are not covered."""
    import cv2
    ii, img, idx, pos, face, ix0, iy0, pic0, L = face_map(g); W, H = img.size
    fp = pos[face]; fi = idx[face]; L = L * (px / 2500.0); rng = np.random.default_rng(seed)
    x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2])
    src = np.asarray(img).reshape(-1, 3)
    A = np.zeros((h, w, 3), np.float32); A[iy[order], ix[order]] = src[fi[order]] / 255.0
    have = np.zeros((h, w), np.float32); have[iy, ix] = 1
    num = cv2.GaussianBlur(A * have[..., None], (7, 7), 1.5); den = cv2.GaussianBlur(have, (7, 7), 1.5)
    A = np.where(have[..., None] > 0, A, num / np.maximum(den, 1e-6)[..., None])
    ew = np.linalg.norm(L[33] - L[133]); mm = px / 1000.0; cx = L[10, 0]
    lum = cv2.GaussianBlur(A @ np.array([.299, .587, .114], np.float32), (0, 0), .8 * mm)
    brow_y = min(L[BROW_L + BROW_R][:, 1].min(), L[105, 1], L[334, 1])
    skin_l = np.median(lum[int(brow_y - .5 * ew):int(brow_y - .2 * ew), int(cx - .5 * ew):int(cx + .5 * ew)])
    top = max(int(L[10, 1] - 1.6 * ew), 0); hair_px = A[top:int(L[10, 1] - .5 * ew), int(cx - ew):int(cx + ew)].reshape(-1, 3)
    hair_px = hair_px[(hair_px @ [.299, .587, .114]) < .6 * skin_l]; hair = np.median(hair_px, 0); thr = (skin_l + hair @ [.299, .587, .114]) / 2
    xl, xr = L[54, 0] + .05 * ew, L[284, 0] - .05 * ew
    def hairline(x):                                    # the lowest hair above the brows in this column
        col = lum[:int(brow_y), int(np.clip(x, 0, w - 1))]; dark = np.flatnonzero(col < thr)
        return dark.max() if len(dark) else L[10, 1]
    alpha = np.zeros((h, w), np.float32); csum = np.zeros((h, w, 3), np.float32); wsum = np.zeros((h, w), np.float32)
    clumps = np.sort(rng.uniform(xl, xr, 22))
    for k in range(int(n * cover)):
        c = clumps[rng.integers(len(clumps))]; xr0 = np.clip(c + rng.normal(0, .16 * ew), xl, xr); t = (xr0 - cx) / max(xr - cx, 1)
        y0 = hairline(xr0) - rng.uniform(.05, .3) * ew; brow = np.interp(xr0, *zip(*sorted(L[BROW_L + BROW_R].tolist())))
        y2 = min(brow, brow_y + .25 * ew) - rng.uniform(.12, .75) * ew * (1 + .5 * abs(t))
        if y2 - y0 < .25 * ew: continue
        x2 = xr0 + (c - xr0) * .6 + t * .10 * ew + rng.normal(0, .03 * ew); xm = (xr0 + x2) / 2 + rng.normal(0, .07 * ew) - t * .12 * ew
        u = np.linspace(0, 1, 40)[:, None]; P0, P1, P2 = np.array([xr0, y0]), np.array([xm, (y0 + y2) / 2]), np.array([x2, y2])
        pts = (1 - u) ** 2 * P0 + 2 * u * (1 - u) * P1 + u ** 2 * P2
        shade = hair * np.array([1.3, 1.02, .9]) * rng.uniform(.85, 1.3);  width = rng.uniform(.2, .45) * mm; a0 = rng.uniform(.3, .65)
        layer = np.zeros((h, w), np.float32)
        for j in range(len(pts) - 1):
            f = j / (len(pts) - 1); cv2.line(layer, tuple(np.round(pts[j] * 16).astype(int)), tuple(np.round(pts[j + 1] * 16).astype(int)),
                                             float(a0 * (1 - .65 * f ** 2)), max(int(round(width * (1 - .6 * f))), 1), cv2.LINE_AA, 4)
        csum += shade * layer[..., None]; wsum += layer; alpha = alpha + layer * (1 - alpha)
    alpha = cv2.GaussianBlur(alpha, (0, 0), .12 * mm); csum = cv2.GaussianBlur(csum, (0, 0), .12 * mm); wsum = cv2.GaussianBlur(wsum, (0, 0), .12 * mm)
    shadow = np.roll(cv2.GaussianBlur(alpha, (0, 0), .5 * mm), int(.4 * mm), 0)
    colour = np.where(wsum[..., None] > 1e-4, csum / np.maximum(wsum, 1e-4)[..., None], hair)
    B = A * (1 - .14 * shadow[..., None] * (1 - alpha[..., None])); B = B * (1 - alpha[..., None]) + colour * alpha[..., None]
    zb = np.full((h, w), -np.inf); np.maximum.at(zb, (iy, ix), fp[:, 2])
    seen = np.clip(1 - (zb[iy, ix] - fp[:, 2]) / .002, 0, 1)[:, None]
    flat = src.astype(np.float32).copy(); flat[fi] = np.clip(src[fi] + 255 * (B - A)[iy, ix] * seen, 0, 255)
    g.set_image(ii, Image.fromarray((flat + .5).astype(np.uint8).reshape(H, W, 3)))
    return float((alpha > .3).mean())


INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]


def face_paint(g, aegyo=1.0, lips=1.0, px=8000.0):
    """the person, 2026-12-14: 「目標就是年輕漂亮」, items 1 and 2 of the list. 臥蠶: a thin soft band of light right
    under each lower lid and a faint shade below it. Lips: a little more rose, a small light on the lower lip.
    Painted on the face seen from the front and carried to the texels it shows, as face_glow does. Light is
    added toward white (never past it): the first try multiplied, and the skin's red ran out into orange."""
    import cv2
    ii, img, idx, pos, face, ix0, iy0, pic0, L = face_map(g); W, H = img.size
    fp = pos[face]; fi = idx[face]; L = L * (px / 2500.0)
    x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2])
    src = np.asarray(img).reshape(-1, 3)
    A = np.zeros((h, w, 3), np.float32); A[iy[order], ix[order]] = src[fi[order]] / 255.0
    have = np.zeros((h, w), np.float32); have[iy, ix] = 1
    num = cv2.GaussianBlur(A * have[..., None], (9, 9), 1.5); den = cv2.GaussianBlur(have, (9, 9), 1.5)
    A = np.where(have[..., None] > 0, A, num / np.maximum(den, 1e-6)[..., None]); B = A.copy()
    ew = np.linalg.norm(L[33] - L[133]); down = np.array([0, 1.0])
    soft = lambda m, sig: cv2.GaussianBlur(m, (0, 0), sig * ew).astype(np.float32)[..., None] / 255
    if aegyo:
        band = np.zeros((h, w), np.uint8); shade = np.zeros((h, w), np.uint8)
        for lid in ([33, 7, 163, 144, 145, 153, 154, 155, 133], [263, 249, 390, 373, 374, 380, 381, 382, 362]):
            q = L[lid][2:-2]
            cv2.polylines(band, [(q + down * .10 * ew).astype(np.int32)], False, 255, max(int(.07 * ew), 1))
            cv2.polylines(shade, [(L[lid][1:-1] + down * .23 * ew).astype(np.int32)], False, 255, max(int(.04 * ew), 1))
        B = 1 - (1 - B) * (1 - .22 * aegyo * soft(band, .045)); B = B * (1 - .06 * aegyo * soft(shade, .06))
    if lips:
        m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [L[LIPS].astype(np.int32)], 255); cv2.fillPoly(m, [L[INNER].astype(np.int32)], 0)
        teeth = (A @ np.array([.299, .587, .114], np.float32) > .78)[..., None]          # no rose on the teeth
        k = soft(m, .025) * (1 - teeth); rose = np.array([.84, .36, .44], np.float32); B = B + .20 * lips * k * (rose - B)
        gl = np.zeros((h, w), np.uint8); c = (L[17] * .55 + L[14] * .45).astype(int); cv2.ellipse(gl, tuple(c), (int(.16 * ew), int(.035 * ew)), 0, 0, 360, 255, -1)
        B = 1 - (1 - B) * (1 - .16 * lips * soft(gl, .035) * k)
    zb = np.full((h, w), -np.inf); np.maximum.at(zb, (iy, ix), fp[:, 2])
    seen = np.clip(1 - (zb[iy, ix] - fp[:, 2]) / .002, 0, 1)[:, None]
    flat = src.astype(np.float32).copy(); flat[fi] = np.clip(src[fi] + 255 * (B - A)[iy, ix] * seen, 0, 255)
    g.set_image(ii, Image.fromarray((flat + .5).astype(np.uint8).reshape(H, W, 3)))
    return float(np.abs(B - A).max())


def ears(g, keep=.5):
    """the ears held closer to the head (the person, 2026-12-14: 「正面的耳朵不夠漂亮」: from the front they stood out
    like flaps). Around each ear (a soft region in height and depth), whatever lies further out than the side of
    the face in front of it is drawn in toward that side, down to `keep` of its distance at the ear's middle; the
    order of the surfaces is kept, so nothing folds. The face, the hair above and the neck do not move."""
    p = prim(g, 'Head'); P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
    I = g.acc(p['indices']).astype(int).reshape(-1, 3); X = P.copy(); mid = np.median(P[P[:, 2] > .05, 0])
    ys = np.arange(1.43, 1.55, .005); most = 0.0
    for sx in (1, -1):
        root = np.array([np.max(sx * (P[(np.abs(P[:, 1] - y) < .004) & (P[:, 2] > -.008) & (P[:, 2] < .012), 0] - mid), initial=.07) for y in ys])
        root = np.convolve(np.pad(root, 2, 'edge'), np.ones(5) / 5, 'valid'); r = np.interp(P[:, 1], ys, root)
        d = sx * (P[:, 0] - mid) - r
        wgt = np.exp(-((P[:, 1] - 1.478) / .030) ** 2 / 2 - ((P[:, 2] + .032) / .024) ** 2 / 2) * (d > 0)
        nd = d * (1 - (1 - keep) * wgt); X[:, 0] = np.where(d > 0, mid + sx * (r + nd), X[:, 0]); most = max(most, float((d - nd).max()))
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
    for k in range(3): np.add.at(NN, T[:, k], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = np.abs(X[:, 0] - P[:, 0]) > 5e-5; N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
    g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32))
    return most


def relax(g, parts, weight, iters=30, lam=.5, mu=-.53, plain=False):
    """smooth the surface where `weight(points)` is above 0 (the person, 2026-12-14: 「側面、45度也要好看」): each point
    moves toward the middle of its neighbours and back out a little less (Taubin: creases and notches go, the
    volume stays). Points of the given parts at the same place are one point, so a seam between parts stays closed."""
    prims = [prim(g, n) for n in parts]; Ps = [g.acc(p['attributes']['POSITION']).astype(float) for p in prims]
    off = np.cumsum([0] + [len(P) for P in Ps]); P = np.vstack(Ps)
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    X = P[wid].copy(); T = np.vstack([inv[g.acc(p['indices']).astype(int).reshape(-1, 3) + o] for p, o in zip(prims, off)])
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.unique(np.vstack([E, E[:, ::-1]]), axis=0)
    deg = np.bincount(E[:, 0], minlength=len(X)).astype(float)[:, None]; w = np.clip(weight(X), 0, 1)[:, None]; X0 = X.copy()
    # an edge with one triangle is a part's open edge (the head's lower rim, the body's neck hole): its points stay,
    # and their neighbours move half as much, or the rim would pull in and open a gap
    U = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1); u, c = np.unique(U, axis=0, return_counts=True)
    rim = np.zeros(len(X), bool); rim[u[c == 1].ravel()] = True; near = np.zeros(len(X), bool); near[E[rim[E[:, 1]], 0]] = True
    w[near] *= .5; w[rim] = 0
    for _ in range(iters):
        for f in ((lam,) if plain else (lam, mu)):       # plain: no push back out, for a surface folded over itself
            S = np.zeros_like(X); np.add.at(S, E[:, 0], X[E[:, 1]]); X = X + f * w * (S / np.maximum(deg, 1) - X)
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); NN = np.zeros_like(X)
    for k in range(3): np.add.at(NN, T[:, k], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); moved = np.linalg.norm(X - X0, axis=1)
    f0 = np.cross(X0[T[:, 1]] - X0[T[:, 0]], X0[T[:, 2]] - X0[T[:, 0]]); NN0 = np.zeros_like(X0)
    for k in range(3): np.add.at(NN0, T[:, k], f0)
    NN0 /= np.maximum(np.linalg.norm(NN0, axis=1, keepdims=True), 1e-12)
    for p, a, b in zip(prims, off[:-1], off[1:]):
        N = g.acc(p['attributes']['NORMAL']).astype(float); hit = moved[inv[a:b]] > 2e-5; N[hit] = N[hit] + NN[inv[a:b]][hit] - NN0[inv[a:b]][hit]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        g.set_acc(p['attributes']['POSITION'], X[inv[a:b]]); g.set_acc(p['attributes']['NORMAL'], N.astype(np.float32))
    return float(moved.max())


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def under_chin(Q):      # the underside of the chin and jaw and the top of the neck's front, where head and body meet
    return step(Q[:, 1], 1.345, 1.365) * step(-Q[:, 1], -1.425, -1.405) * step(Q[:, 2], -.005, .02) * step(-np.abs(Q[:, 0]), -.075, -.055)


def jaw_surfaces(g):
    """Head skin, the jaw beneath it and any separate skin moving with mouthOpen."""
    head, body = prim(g, 'Head'), prim(g, 'Body')
    mesh = g.j['meshes'][0]
    names = mesh.get('extras', {}).get('targetNames', [])
    surfaces = [head, body]
    from luna_mouth import MOUTH_LAYOUTS
    if names in MOUTH_LAYOUTS:
        from weld_seam import read
        for p in mesh['primitives']:
            # Lashes and hair can share Head's material, but never open with the jaw.
            if p is head or p.get('material') != head['material']:
                continue
            if np.any(read(g, p['targets'][0]['POSITION'])):
                surfaces.append(p)
    return surfaces


def shape_split_jaw(g, surfaces, field):
    """Move the skin in Luna's closed pose without changing either speech target."""
    from luna_mouth import points
    closed = [points(g, p) for p in surfaces]
    offsets = np.cumsum([0] + [len(q) for q in closed])
    triangles = [g.acc(p['indices']).astype(int).reshape(-1, 3) for p in surfaces]

    # At rest the inside of the lower lip folds into a line. Keep that fold
    # still and blend back to the full field over the next centimetre.
    Q = np.vstack(closed)
    D = field(Q)
    for skin, tri in zip(closed[2:], triangles[2:]):
        edges = np.stack((tri, np.roll(tri, -1, axis=1)), axis=2).reshape(-1, 2)
        a, b = edges.T
        folded = np.linalg.norm(skin[a] - skin[b], axis=1) < 1e-5
        if folded.any():
            distance = cKDTree(skin[np.unique(edges[folded])]).query(Q)[0]
            t = step(distance, .002, .012)
            D *= (t*t*(3 - 2*t))[:, None]

    # Do not round the thin lip triangles onto one another. Compute normals
    # together across the welded jaw, but apply each point's own displacement.
    P = np.vstack([g.acc(p['attributes']['POSITION']) for p in surfaces]).astype(float)
    N = np.vstack([g.acc(p['attributes']['NORMAL']) for p in surfaces]).astype(float)
    I = np.vstack([tri + off for tri, off in zip(triangles, offsets)])
    X = P + D
    moved = np.linalg.norm(D, axis=1)
    hit = moved > 1e-5
    N[hit] = carry(N, P, I, geo_normals(X, I), hit)
    for p, start, end in zip(surfaces, offsets, offsets[1:]):
        g.set_acc(p['attributes']['POSITION'], X[start:end].astype(np.float32))
        g.set_acc(p['attributes']['NORMAL'], N[start:end].astype(np.float32))
    return float(moved.max())


def shape_field(g, f):
    """2026-12-16: one smooth change of shape, fitted to several outlines at once (fit_outlines.py). f: {sigma, centres
    [[x, y, z]...] in m with x >= 0, move [[dy, dz]...] in m}. Each centre moves what is near it up or down and front or
    back, never sideways, so the front view keeps its width; both sides alike; head and neck move together."""
    C = np.array(f['centres'], float); V = np.array(f['move'], float); most = 0.0
    def field(Q):
        A = np.c_[np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]]; D = np.zeros_like(Q)
        near = np.where((Q[:, 1] > C[:, 1].min() - 4 * f['sigma']) & (Q[:, 1] < C[:, 1].max() + 4 * f['sigma']))[0]
        for at in (C, C * [-1, 1, 1]):                       # the mirrored centres too, so the middle has no crease
            w = np.exp(-((A[near][:, None] - at[None]) ** 2).sum(2) / (2 * f['sigma'] ** 2)); D[near, 1:] += w @ V
        return D
    surfaces = jaw_surfaces(g)
    if len(surfaces) > 2:
        return shape_split_jaw(g, surfaces, field)
    for p in surfaces:
        P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
        I = g.acc(p['indices']).astype(int).reshape(-1, 3)
        key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        D = field(P[wid]); X = P[wid] + D; T = inv[I]
        fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); NN = np.zeros_like(X)
        for k in range(3): np.add.at(NN, T[:, k], fn)
        NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = (np.linalg.norm(D, axis=1) > 1e-5)[inv]
        N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
        g.set_acc(p['attributes']['POSITION'], X[inv]); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32)); most = max(most, float(np.linalg.norm(D, axis=1).max()))
    return most


def neck_zone(Q, cz, low=1.300, wide=.085):
    """0..1: the neck, from above the collar up to the jaw: in front to the corner under the chin, behind the jaw up
    to below the ears"""
    th = np.degrees(np.abs(np.arctan2(Q[:, 0], Q[:, 2] - cz))); top = 1.372 + .046 * step(th, 60, 115)
    return step(Q[:, 1], low, low + .025) * (1 - step(Q[:, 1], top - .004, top + .012)) * step(-np.hypot(Q[:, 0], Q[:, 2] - cz), -wide - .012, -wide)


def neck_even(g, soft=.009, iters=40):
    """2026-12-16 「脖子痕跡明顯」: a crease ran round the neck 3 cm below the jaw, where the body's coarse rows meet its
    fine ones (the jaw's change had pulled it slanting), and a ridge down the middle of its front. The neck's surface
    is relaxed a little, and its normals are the mean of the surface's within `soft` m, so light runs over it evenly."""
    prims = [prim(g, n) for n in ('Head', 'Body')]; P = g.acc(prims[1]['attributes']['POSITION']).astype(float)
    Z = (P[:, 1] > 1.28) & (P[:, 1] < 1.41) & (np.abs(P[:, 0]) < .09); cz = P[Z, 2].mean(); zone = lambda Q: neck_zone(Q, cz)
    most = relax(g, ('Head', 'Body'), lambda Q: neck_zone(Q, cz, 1.335, .060), iters=iters, lam=.5, mu=-.51)     # not the collar: its edge is in the texture
    Ps = [g.acc(p['attributes']['POSITION']).astype(float) for p in prims]; off = [0, len(Ps[0])]; A = np.vstack(Ps)
    I = np.vstack([g.acc(p['indices']).astype(int).reshape(-1, 3) + o for p, o in zip(prims, off)])
    # area-weighted face normals, spread evenly: the mean over the surface near each point
    a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]; fn = np.cross(b - a, c - a) / 2
    near = (np.abs(a[:, 1] - 1.36) < .11) & (np.abs(a[:, 0]) < .13); a, b, c, fn = a[near], b[near], c[near], fn[near]; n = 5; pts, nor = [], []
    for i in range(n):
        for j in range(n - i):
            u, v = (i + 1 / 3) / n, (j + 1 / 3) / n; pts.append(a + (b - a) * u + (c - a) * v); nor.append(fn)
    pts, nor = np.vstack(pts), np.vstack(nor); tree = cKDTree(pts)
    for p, Q in zip(prims, Ps):
        N = g.acc(p['attributes']['NORMAL']).astype(float); w = zone(Q); hit = np.flatnonzero(w > 1e-3)
        for k, q in zip(hit, tree.query_ball_point(Q[hit], 2.5 * soft)):
            m = nor[q]; f = np.exp(-((pts[q] - Q[k]) ** 2).sum(1) / (2 * soft ** 2)) * (m @ N[k] > 0); t = (m * f[:, None]).sum(0); t /= max(np.linalg.norm(t), 1e-12)
            t = N[k] * (1 - w[k]) + t * w[k]; N[k] = t / max(np.linalg.norm(t), 1e-12)
        g.set_acc(p['attributes']['NORMAL'], N.astype(np.float32))
    return most


def neck_tone(g, shade=.3, much=.9, soft=.008, pink=1.5):
    """2026-12-16 「脖子痕跡明顯」, its colours: under the jaw the skin was yellow and dark (the light of the photos it
    came from), pink below, and the border between them looked like a stain. The broad colour of the neck's skin
    becomes the one colour of its lower part; its fine grain stays, and so does a part (1 - shade) of the shadow
    under the jaw."""
    import cv2
    ps = []; P = g.acc(prim(g, 'Body')['attributes']['POSITION']).astype(float); Z = (P[:, 1] > 1.28) & (P[:, 1] < 1.41) & (np.abs(P[:, 0]) < .09); cz = P[Z, 2].mean()
    for n in ('Head', 'Body'):
        p = prim(g, n); ii = g.j['textures'][g.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
        img = np.asarray(g.image(ii).convert('RGB')); idx, pos = texels(g, p, img.shape[1::-1]); k = (pos[:, 1] > 1.29) & (pos[:, 1] < 1.45) & (np.hypot(pos[:, 0], pos[:, 2] - cz) < .12)
        lab = cv2.cvtColor((img.reshape(-1, 3)[idx[k]][None] / 255).astype(np.float32), cv2.COLOR_RGB2LAB)[0]; ps.append([ii, img, idx, k, pos[k], lab])
    Q = np.vstack([x[4] for x in ps]); C = np.vstack([x[5] for x in ps]); skin = (C[:, 0] > 55) & (C[:, 1] < 24)      # not hair, not the top
    cell = np.round(Q[skin] / .003).astype(int); _, inv, cnt = np.unique(cell, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
    mean = lambda A: np.stack([np.bincount(inv, A[:, i]) / cnt for i in range(3)], 1); cp, cc = mean(Q[skin]), mean(C[skin]); tree = cKDTree(cp)
    base = np.median(C[skin & (Q[:, 1] > 1.325) & (Q[:, 1] < 1.35) & (Q[:, 2] > cz)], 0) + [0, pink, -.7]     # a touch toward the face's
    pts = np.vstack([g.acc(prim(g, n)['attributes']['POSITION']) for n in ('Head', 'Body')]); nor = np.vstack([g.acc(prim(g, n)['attributes']['NORMAL']) for n in ('Head', 'Body')]); near = cKDTree(pts)
    for ii, img, idx, k, pos, lab in ps:
        th = np.degrees(np.abs(np.arctan2(pos[:, 0], pos[:, 2] - cz))); top = 1.397 + .010 * step(th, 25, 45) + .022 * step(th, 45, 90)
        w = much * step(pos[:, 1], 1.305, 1.330) * (1 - step(pos[:, 1], top, top + .020)) * step(lab[:, 0], 50, 62) * (1 - step(lab[:, 1], 20, 26))
        front = nor[near.query(pos)[1]][:, 2]; w = w * np.where(pos[:, 1] > 1.375, 1 - step(front, .15, .5) * (th < 75), 1) * (1 - step(th, 110, 135) * step(pos[:, 1], 1.385, 1.405)); m = np.flatnonzero(w > 1e-3)
        d, j = tree.query(pos[m], k=40); f = np.exp(-d ** 2 / (2 * soft ** 2)); low = (cc[j] * f[..., None]).sum(1) / f.sum(1)[:, None]
        new = lab[m] + w[m, None] * (base - low) * [shade, 1, 1]; rgb = cv2.cvtColor(new[None].astype(np.float32), cv2.COLOR_LAB2RGB)[0]
        H, W = img.shape[:2]; o = img.reshape(-1, 3).astype(np.float32).copy(); t = idx[k][m]; o[t] = np.clip(rgb, 0, 1) * 255; o = o.reshape(H, W, 3)
        have = np.zeros(H * W, np.float32); have[idx] = 1; have = have.reshape(H, W); hot = np.zeros(H * W, np.uint8); hot[t] = 1; hot = cv2.dilate(hot.reshape(H, W), np.ones((15, 15))) > 0
        for _ in range(6):                                                                     # the margin round each piece
            num = cv2.blur(o * have[..., None], (3, 3)); den = cv2.blur(have, (3, 3)); grow = (have == 0) & (den > 0) & hot; o[grow] = num[grow] / den[grow, None]; have[grow] = 1
        g.set_image(ii, Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)))
    return base


def under_bust(Q):      # the lower and outer edge of the bust down to the ribs
    return step(Q[:, 1], 1.035, 1.06) * step(-Q[:, 1], -1.15, -1.12) * step(Q[:, 2], .0, .03) * step(-np.abs(Q[:, 0]), -.2, -.17)


def crotch(g, lift=.045, half=.04):
    """the crotch higher, so the trunk from waist to crotch is not long and the legs not short (the person,
    2026-12-14: 「她腰到胯下怎麼那麼長？」): it sat at 0.708 m, 42.9 % of her height, where about 46 % is usual;
    waist to crotch was 31 cm. Near the middle (within `half` m either side) the surface between the legs is
    raised by up to `lift`, most at the crotch's own height, easing to nothing 9 cm below it and 10 cm above it:
    the legs part higher up. The bones stay; the shorts ride with the skin."""
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
    I = g.acc(p['indices']).astype(int).reshape(-1, 3); y0 = P[np.abs(P[:, 0]) < .012, 1].min()
    w = step(-np.abs(P[:, 0]), -half, -.008) * step(P[:, 1], y0 - .09, y0 - .005) * step(-P[:, 1], -(y0 + lift + .10), -(y0 + lift + .005))
    X = P.copy(); X[:, 1] += lift * w
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
    for k in range(3): np.add.at(NN, T[:, k], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = w > 1e-4; N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
    g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32))
    return float(y0), float(X[np.abs(X[:, 0]) < .012, 1].min())


def thin_back(g, mm=25.0, mid=-.03, out=(.13, .21)):
    """the upper back less thick from the side (the person, 2026-12-14, on a side view: 「背部太厚」): it stood 5.8 cm
    behind the small of the back. Behind the shoulders' line (z = mid) the body is drawn forward in proportion to
    how far back a point is, by up to `mm` at the shoulder blades' height, down to nothing at the waist, the neck
    and out at the arms. One smooth field: nothing folds, the top's back rides with the skin."""
    p = prim(g, 'Body'); P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
    I = g.acc(p['indices']).astype(int).reshape(-1, 3)
    ys = np.arange(1.0, 1.42, .01); mdl = np.abs(P[:, 0]) < .12
    back = np.array([P[mdl & (np.abs(P[:, 1] - y) < .008), 2].min(initial=mid - .05) for y in ys]); back = np.convolve(np.pad(back, 2, 'edge'), np.ones(5) / 5, 'valid')
    zb = np.interp(P[:, 1], ys, back); f = np.clip((mid - P[:, 2]) / np.maximum(mid - zb, .02), 0, 1)
    w = step(P[:, 1], 1.03, 1.17) * step(-P[:, 1], -1.38, -1.28) * step(-np.abs(P[:, 0]), -out[1], -out[0])
    X = P.copy(); X[:, 2] += mm / 1000 * w * f
    key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
    for k in range(3): np.add.at(NN, T[:, k], fn)
    NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); hit = np.abs(X[:, 2] - P[:, 2]) > 5e-5; N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
    g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32))
    return float((X[:, 2] - P[:, 2]).max())


def cheeks(g, mm=2.5):
    """臉頰更飽滿、青春圓潤: each cheek pushed out along its normal by up to `mm` (a soft bump on the apple and
    below it); the eyes, nose and mouth stay where they are"""
    ii, img, idx, pos, face, ix, iy, pic, L = face_map(g)
    fp = pos[face]; tree = cKDTree(np.c_[ix, iy]); to3 = lambda q: fp[tree.query(q)[1]]
    ew3 = np.linalg.norm(to3(L[33]) - to3(L[133]))
    C = []
    for e, o in ((EYE_L, -1), (EYE_R, 1)):
        c2 = L[e].mean(0); ew = np.linalg.norm(L[33] - L[133])
        C.append((to3(c2 + np.array([o * .2 * ew, 1.05 * ew])), .55 * ew3, 1.0))
        C.append((to3(c2 + np.array([o * .45 * ew, 1.75 * ew])), .7 * ew3, .7))
    keep3 = [to3(L[i]) for i in (1, 61, 291, 13, 14)] + [to3(L[EYE_L].mean(0)), to3(L[EYE_R].mean(0))]
    for name in ('Head',):
        p = prim(g, name); P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
        I = g.acc(p['indices']).astype(int).reshape(-1, 3)
        key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        Q = P[wid]; Nq = np.zeros_like(Q); np.add.at(Nq, inv, N); Nq /= np.maximum(np.linalg.norm(Nq, axis=1, keepdims=True), 1e-9)
        d = np.zeros(len(Q))
        for c, s, a in C: d = np.maximum(d, a * np.exp(-np.sum((Q - c) ** 2, 1) / (2 * s * s)))
        for k in keep3: d *= 1 - np.exp(-np.sum((Q - k) ** 2, 1) / (2 * (.35 * ew3) ** 2))
        d *= (Nq[:, 2] > .1)
        X = Q + (mm / 1000) * d[:, None] * Nq
        T = inv[I]; v0, v1, v2 = X[T[:, 0]], X[T[:, 1]], X[T[:, 2]]; fn = np.cross(v1 - v0, v2 - v0); NN = np.zeros_like(X)
        for k in range(3): np.add.at(NN, T[:, k], fn)
        NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12)
        hit = d[inv] > 1e-3; N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
        g.set_acc(p['attributes']['POSITION'], X[inv]); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32))
    return float(mm * d.max())

def jaw(g, mm=4.0, chin=2.0):
    """a younger lower face (goal 2026-12-14 「把她變成20歲」): the jaw's corners and sides drawn in toward the middle by up
    to `mm`, the chin raised by `chin` mm; the mouth, nose and eyes stay. One smooth field over space moves the
    head and the neck under it alike, so the seam between them stays closed."""
    ii, img, idx, pos, face, ix, iy, pic, L = face_map(g)
    fp = pos[face]; tree = cKDTree(np.c_[ix, iy]); to3 = lambda q: fp[tree.query(q)[1]]
    ew = np.linalg.norm(to3(L[33]) - to3(L[133])); mid = to3(L[152])[0]
    side = [(to3(L[i]), 1.0 * ew, a) for i, a in ((172, 1.0), (136, .85), (150, .55), (397, 1.0), (365, .85), (379, .55), (58, .6), (288, .6))]
    keep = [to3(L[i]) for i in (61, 291, 13, 14, 1)]
    def field(Q):
        d = np.zeros(len(Q))
        for c, s, a in side: d = np.maximum(d, a * np.exp(-np.sum((Q - c) ** 2, 1) / (2 * s * s)))
        up = np.exp(-np.sum((Q - to3(L[152])) ** 2, 1) / (2 * (.8 * ew) ** 2))
        for k in keep:
            f = 1 - np.exp(-np.sum((Q - k) ** 2, 1) / (2 * (.45 * ew) ** 2)); d *= f; up *= f
        front = np.clip((Q[:, 2] - to3(L[172])[2] + 1.5 * ew) / (1.0 * ew), 0, 1)       # not the back of the neck
        out = np.zeros_like(Q); out[:, 0] = -np.sign(Q[:, 0] - mid) * np.clip(np.abs(Q[:, 0] - mid) / (.3 * ew), 0, 1) * d * front * mm / 1000
        out[:, 1] = up * front * chin / 1000
        return out
    most = 0.0
    for name in ('Head', 'Body'):
        p = prim(g, name); P = g.acc(p['attributes']['POSITION']).astype(float); N = g.acc(p['attributes']['NORMAL']).astype(float)
        I = g.acc(p['indices']).astype(int).reshape(-1, 3); D = field(P); X = P + D; hit = np.linalg.norm(D, axis=1) > 5e-5
        key = np.round(P / 1e-5).astype(np.int64); _, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        Xw = X[wid]; T = inv[I]; fn = np.cross(Xw[T[:, 1]] - Xw[T[:, 0]], Xw[T[:, 2]] - Xw[T[:, 0]]); NN = np.zeros_like(Xw)
        for k in range(3): np.add.at(NN, T[:, k], fn)
        NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-12); N2 = N.copy(); N2[hit] = carry(N, P, I, NN[inv], hit)
        g.set_acc(p['attributes']['POSITION'], X); g.set_acc(p['attributes']['NORMAL'], N2.astype(np.float32)); most = max(most, float(np.abs(D).max()))
    return most


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('out'); ap.add_argument('--lock')
    ap.add_argument('--cup', type=float); ap.add_argument('--eyes', type=float); ap.add_argument('--height', type=float, default=165.0)
    ap.add_argument('--shorts', type=float, help='shorts: the legs below this height (m) become skin'); ap.add_argument('--top', action='store_true'); ap.add_argument('--wrists', action='store_true')
    ap.add_argument('--even', type=int, default=0, help="the bust's moves evened over the surface this many passes (no fold under the bust)")
    ap.add_argument('--firm', type=float, help='the bust firmer, not sagging: the firmness slider (locked 0.5)'); ap.add_argument('--firm-targets', help='JSON of breast targets to lay over it')
    ap.add_argument('--belly', type=float, help='2026-12-14 「腹部那邊要瘦一點」: the waist slider set to this (locked 1.0) and the tummy flattened as much')
    ap.add_argument('--top-colour', help="the top's colour, #rrggbb"); ap.add_argument('--top-was', help="the top's colour in the file being changed, if not the lock's")
    ap.add_argument('--hem', type=float, help="the top's hem level and this many metres lower")
    ap.add_argument('--crotch', type=float, help='the crotch raised by this many metres')
    ap.add_argument('--back-out', type=float, default=.13, help='how far out from the middle (m) the back is drawn forward in full')
    ap.add_argument('--back', type=float, help='the upper back drawn forward by up to this many mm')
    ap.add_argument('--arm-trim', type=float, default=.95, help="the round arm's radius as a share of the mean of its half thickness and half depth"); ap.add_argument('--forearm', type=float, default=.9, help='the forearm slimmed to this share')
    ap.add_argument('--shorts-colour', help="the shorts' colour, #rrggbb")
    ap.add_argument('--round-arms', type=float, help="the arms' sections made round: the share of the way (0.85)")
    ap.add_argument('--arms', type=float, help="the arms' outlines smoothed along the arm over this many metres (0.045)")
    ap.add_argument('--knees', type=float, help='the knees bend rounder: as --elbows'); ap.add_argument('--wrist-blend', type=float, help='the wrists turn evenly: as --elbows, forearm to hand')
    ap.add_argument('--elbows', type=float, help='the elbows bend rounder: the half width (m) over which a point goes from the upper arm to the forearm')
    ap.add_argument('--relax', type=int, help='the fold under the bust smoothed: how many passes')
    ap.add_argument('--bangs', type=float, help='thin bangs on the forehead: 1 = the usual amount')
    ap.add_argument('--cheeks', type=float, default=2.5); ap.add_argument('--chin', type=float, default=2.0)
    ap.add_argument('--shape-field', help='2026-12-16: a JSON file from fit_outlines.py: one smooth change fitted to the front, 45-degree and side outlines together')
    ap.add_argument('--neck-even', action='store_true', help='2026-12-16 「脖子痕跡明顯」: the crease round the neck and the ridge down its front evened out')
    ap.add_argument('--pretty', type=float, help='2026-12-14 「目標就是年輕漂亮」: 臥蠶, pinker lips, the ears held closer to the head; 1 = the usual amount')
    ap.add_argument('--neat', action='store_true', help="the top's edges smooth, its creases off")
    ap.add_argument('--young', type=float, help='2026-12-14 goal 「把她變成20歲」: 1 = the full change of the body (slimmer calves, thighs, hips and upper arms, a toned belly)')
    ap.add_argument('--face', action='store_true', help='2026-12-14: softer folds and lines, brighter eyes, pinker skin with a sheen, fuller cheeks')
    a = ap.parse_args(); g = Glb(a.glb); work = os.path.splitext(a.out)[0] + '_work'; os.makedirs(work, exist_ok=True)
    if a.cup is not None:
        print('bust: largest move %.1f mm, template lined up by %.1f mm' % tuple(1000 * x for x in bust(g, json.load(open(a.lock)), a.cup, a.height, work, even=a.even)))
    if a.firm is not None:
        # 胸型要挺不要下垂 (the person, 2026-12-14): the model's firmness slider (locked 0.5) and its own breast targets,
        # from the bust as it stands after --cup
        lk = copy.deepcopy(json.load(open(a.lock))); (lk.get('model_lock', lk))['sliders']['cupsize'] = a.cup if a.cup is not None else (lk.get('model_lock', lk))['sliders']['cupsize']
        print('bust firmer: largest move %.1f mm' % (1000 * reshape(g, lk, a.height, work, 'firm', sliders={'firmness': a.firm}, targets=json.loads(a.firm_targets) if a.firm_targets else None, even=a.even)[0]))
    if a.belly is not None:
        print('belly: largest move %.1f mm, template lined up by %.1f mm' % tuple(1000 * x for x in reshape(
            g, json.load(open(a.lock)), a.height, work, 'belly', targets={'torso/measure-waist-circ-incr': a.belly,
            'stomach/stomach-pregnant-decr': round(1 - a.belly, 3)}, reach=.12, even=a.even)))
    if a.young:
        print('young body: largest move %.1f mm' % (1000 * reshape(g, json.load(open(a.lock)), a.height, work, 'young', targets=young_targets(json.load(open(a.lock)), a.young), limbs=True, even=a.even)[0]))
    if a.relax:       # before the clothes are painted, so the top's hem is drawn level on the smoothed surface
        print('the fold under the bust smoothed: largest move %.1f mm' % (1000 * relax(g, ('Body',), under_bust, a.relax)))      # plain smoothing (no push back out) was tried at 25 passes: it caved the bust's lower half in
    if a.crotch:      # before the clothes are painted, so the shorts' hem stays level
        print('crotch raised: from %.3f m to %.3f m' % crotch(g, a.crotch))
    if a.eyes:
        c, pic = eyes(g, a.eyes); Image.fromarray(pic).save(os.path.join(work, 'face_from_texels.png'))
        print('eyes x%.2f at' % a.eyes, [np.round(x[0], 3).tolist() for x in c], 'eye widths mm', [round(1000 * x[1], 1) for x in c])
    if a.top or a.shorts is not None:
        print('clothes', clothes(g, json.load(open(a.lock)), a.shorts, a.top))
    if a.neat:
        print('top neat', neat_top(g, json.load(open(a.lock)), hem=a.hem, colour=a.top_colour, was=a.top_was))
    if a.shorts_colour:
        print('shorts recoloured: %d texels' % recolour_shorts(g, a.shorts_colour))
    if a.wrists:
        print('right wrist set to the mirrored left, moved at most %.1f mm' % (1000 * mirror_wrist(g)))
        print('wrists: largest move %.1f mm over %d points' % ((lambda r: (1000 * r[0], r[1]))(wrists(g, radius=.07, iters=150))))
        print('both wrists smoothed all round, moved at most %.1f mm' % (1000 * smooth_wrists(g, sigma_s=7, s1=.055)))
        wrists(g, radius=.07, iters=60)
    if a.face:
        print('face', face_glow(g, shine=.55)[0], 'cheeks out by %.1f mm' % cheeks(g, a.cheeks))
    if a.pretty:
        print('臥蠶 and lips: largest change %.2f' % face_paint(g, a.pretty, a.pretty), '; ears in by up to %.1f mm' % (1000 * ears(g, 1 - .5 * a.pretty)))
    if a.bangs:
        print('bangs: share of the front picture covered %.3f' % bangs(g, cover=a.bangs))
    if a.young:
        print('jaw in, chin up: largest move %.1f mm' % (1000 * jaw(g, 4.0 * a.young, a.chin * a.young)))
    if a.back:
        print('upper back forward by up to %.1f mm' % (1000 * thin_back(g, a.back, out=(a.back_out, a.back_out + .08))))
    if a.round_arms:
        print('arms round in section: 18 cm down the arm, the outline\'s furthest / nearest distance from the middle before, and the diameter now (cm):', [round_arms(g, a.round_arms, trim=a.arm_trim if k == 0 else 1.0) for k in range(3)])   # three passes: each measures the outline anew
    if a.arms:
        m_, pr = smooth_arms(g, a.arms, forearm=a.forearm); print('arms smoothed: largest move %.1f mm; mean radius along the left arm, cm, before:' % (1000 * m_), np.round(100 * pr['Left'][0][::5], 1).tolist(), 'after:', np.round(100 * pr['Left'][1][::5], 1).tolist())
    if a.elbows:
        print('elbows: the bones\' shares set anew at %d points' % elbow_weights(g, a.elbows))
    if a.knees:
        print('knees: the bones\' shares set anew at %d points' % elbow_weights(g, a.knees, joints=(('UpLeg', 'Leg', 'Foot'),)))
    if a.wrist_blend:
        print('wrists: the bones\' shares set anew at %d points' % elbow_weights(g, a.wrist_blend, joints=(('ForeArm', 'Hand', 'HandMiddle1'),)))
    if a.shape_field:      # last: it was fitted to the finished shape
        print('shape field: largest move %.1f mm' % (1000 * shape_field(g, json.load(open(a.shape_field)))))
    if a.neck_even:
        print('neck evened: largest move %.1f mm' % (1000 * neck_even(g))); print('neck tone (Lab):', neck_tone(g).round(1))
    g.save(a.out); print(a.out)
