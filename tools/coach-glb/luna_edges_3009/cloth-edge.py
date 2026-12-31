#!/usr/bin/env python3
"""How even the painted edges of Luna's clothes are: python3 cloth-edge.py public/models/luna-v2.glb
Each edge is followed on the standing body, every half millimetre, and compared with its own smooth curve (a cubic
fitted over 24 mm). worst: the farthest it leaves that curve, mm. Exit 1 when an edge is worse than MOST."""
import io, json, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from scipy.signal import savgol_filter
MOST, STEP = .6, .5
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = np.dtype(t).itemsize; w = v.get('byteStride') or k * s
    return np.ndarray((a['count'], k), t, B, o, (w, s)).copy()
m = next(i for i, x in enumerate(j['materials']) if x['name'] == 'Body'); p = next(q for q in j['meshes'][0]['primitives'] if q.get('material') == m)
tex = j['textures'][j['materials'][m]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; v = j['bufferViews'][j['images'][tex]['bufferView']]
T = np.asarray(Image.open(io.BytesIO(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')).astype(float); H, W = T.shape[:2]
V = np.c_[acc(p['attributes']['POSITION']) * 1000, acc(p['attributes']['TEXCOORD_0'])].astype(float); F = V[acc(p['indices']).reshape(-1, 3).astype(int)]
F = F[(F[:, :, 1].max(1) > 940) & (F[:, :, 1].min(1) < 1330) & (np.abs(F[:, :, 0]).max(1) < 200)]; P = []
for t in F:  # points on each triangle, no farther apart than half a millimetre
    c = max(2, int(np.ceil(max(np.linalg.norm(t[a, :3] - t[b, :3]) for a, b in ((0, 1), (1, 2), (2, 0))) / STEP))); a, b = np.meshgrid(np.arange(c + 1), np.arange(c + 1)); k = a + b <= c
    P.append(t[0] + a[k][:, None] / c * (t[1] - t[0]) + b[k][:, None] / c * (t[2] - t[0]))
P = np.concatenate(P); C = np.stack([map_coordinates(T[..., c], [P[:, 4] * H - .5, P[:, 3] * W - .5], order=1, mode='nearest') for c in range(3)], 1)
skin = (C[:, 2] - C[:, 0] < -8) & (C.mean(1) > 120); x, y, front = P[:, 0], P[:, 1], P[:, 2] > 0
def edge(name, where, along, across, lo, hi):
    b = np.arange(lo, hi, STEP); s, z = P[where], skin[where]; i = np.floor((s[:, along] - lo) / STEP).astype(int); o = np.lexsort((s[:, across], i)); s, z, i = s[o], z[o], i[o]
    at = np.searchsorted(i, np.arange(len(b) + 1)); e = np.full(len(b), np.nan)
    for q in range(len(b)):
        r = slice(at[q], at[q + 1]); g = z[r]
        if len(g) > 7 and g.any() and not g.all(): c = np.cumsum(np.where(g, 1, -1)); e[q] = s[r][np.argmax(np.abs(2 * c - c[-1])), across]
    ok = np.isfinite(e); e = np.interp(b, b[ok], e[ok]); r = np.abs(e - savgol_filter(e, 49, 3))[12:-12]; k = r.argmax()
    print(f"{'ok  ' if r.max() <= MOST else 'BAD '}{name:28s} worst {r.max():.2f} mm at {'xy'[along]} = {b[12 + k]:.0f}   mean {r.mean():.2f}"); return r.max() <= MOST
good = [edge('neckline, front', front & (y > 1270) & (y < 1320), 0, 1, -45, 45)]
for side, n in ((-1, 'right'), (1, 'left')):
    good.append(edge(f'armhole, front, her {n}', front & (x * side > 70) & (x * side < 160), 1, 0, 1215, 1295))
    good.append(edge(f'armhole, back, her {n}', ~front & (x * side > 30) & (x * side < 125), 1, 0, 1175, 1290))
for name, lo, hi in (('hem of the top', 1040, 1110), ('waistband of the shorts', 950, 1010)):
    for f, n in ((front, 'front'), (~front, 'back')): good.append(edge(f'{name}, {n}', f & (y > lo) & (y < hi), 0, 1, -95, 95))
sys.exit(0 if all(good) else 1)
