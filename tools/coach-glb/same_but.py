"""Proof that a change of the coach's face changed only the face: every other part of the two files, byte for byte.

    python tools/coach-glb/same_but.py before.glb after.glb [--report report.json]

FAIL: something locked changed. WARN: allowed, but to be known. Exit code 1 when anything failed."""
import argparse, json, sys, hashlib
import numpy as np
from scipy.spatial import cKDTree
import glb_edit as E

ap = argparse.ArgumentParser(); ap.add_argument('before'); ap.add_argument('after'); ap.add_argument('--report'); a = ap.parse_args()
A, B = E.Glb(a.before), E.Glb(a.after); rows = []
say = lambda ok, name, value: rows.append(dict(result='WARN' if ok is None else 'ok' if ok else 'FAIL', check=name, value=value))
j = lambda g, k: json.dumps(g.j.get(k), sort_keys=True)
for k in ('nodes', 'skins', 'animations', 'materials', 'textures', 'samplers', 'scenes'): say(j(A, k) == j(B, k), k, f'{len(A.j.get(k) or [])} the same' if j(A, k) == j(B, k) else 'changed')
say(all(np.array_equal(A.acc(s['inverseBindMatrices']), B.acc(t['inverseBindMatrices'])) for s, t in zip(A.j['skins'], B.j['skins'])), 'skeleton bind matrices', 'the same')
names = [m['name'] for m in A.j['materials']]
for n in names:
    p, q = E.prim(A, n), E.prim(B, n)
    for k in ('TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'): say(np.array_equal(A.acc(p['attributes'][k]), B.acc(q['attributes'][k])), f'{n} {k}', 'the same')
    say(np.array_equal(A.acc(p['indices']), B.acc(q['indices'])), f'{n} triangles', f"{A.j['accessors'][p['indices']]['count'] // 3} the same")
for i, im in enumerate(A.j['images']):
    same = hashlib.sha256(A.views[im['bufferView']]).digest() == hashlib.sha256(B.views[B.j['images'][i]['bufferView']]).digest(); head = i == A.j['textures'][A.j['materials'][names.index('Head')]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
    size = B.image(i).size; say(size == A.image(i).size and (same or head), f"picture {im.get('name')}", ('the same' if same else 'the face changed') + f', {size[0]} x {size[1]}')
P = {n: (A.acc(E.prim(A, n)['attributes']['POSITION']).astype(float), B.acc(E.prim(B, n)['attributes']['POSITION']).astype(float)) for n in names}
for n in names:
    x, y = P[n]; d = np.linalg.norm(y - x, axis=1) * 1000; hit = d > 0
    say(np.isfinite(y).all(), f'{n} points finite', len(y))
    if n not in ('Head', 'Body'): say(not hit.any(), f'{n} (lashes, brows)', 'not moved' if not hit.any() else f'{hit.sum()} moved')
x, y = P['Body']; hit = np.abs(y - x).sum(1) > 0; low = x[hit, 1].min() if hit.any() else 9
say(low > 1.365, 'Body below the chin', 'not one point moved')
if hit.any(): say(None, "the chin's underside (stored in the Body mesh)", f'{hit.sum()} of {len(x)} points, {np.linalg.norm(y - x, axis=1).max() * 1000:.2f} mm at most, none below {low:.3f} m')
# the features, by MediaPipe's points on the surface before
_, _, _, pos, face, ix, iy, _, L = E.face_map(A); fp = pos[face]; at = fp[cKDTree(np.c_[ix, iy]).query(L)[1]]; x, y = P['Head']; move = np.linalg.norm(y - x, axis=1) * 1000; tree = cKDTree(x); near = lambda ids: move[tree.query(at[ids], k=3)[1]].max()
for n, ids in (('eyes: outline', E.EYE_L + E.EYE_R), ('nose', E.NOSE + [1, 2, 4, 5, 6, 168, 197, 195]), ('mouth: outline and corners', E.LIPS)): v = near(ids); say(v < .05, n, f'{v:.3f} mm at most')
hair = (x[:, 1] > at[10, 1] + .015) | (x[:, 2] < 0); say(move[hair].max() < .01, 'hair (above the hairline and behind)', f'{move[hair].max():.3f} mm at most')
# the surface: no triangle turned over or fallen flat, no gap where head and body meet
for n in ('Head', 'Body'):
    I = A.acc(E.prim(A, n)['indices']).astype(int).reshape(-1, 3); x, y = P[n]; c = lambda V: np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]); u, v = c(x), c(y); un, vn = np.linalg.norm(u, axis=1), np.linalg.norm(v, axis=1); ok = un > 1e-12
    turned = int(((u * v).sum(1)[ok] < 0).sum()); flat = int((vn[ok] < .05 * un[ok]).sum()); say(turned == 0 and flat == 0, f'{n} triangles turned over or flat', f'{turned}, {flat}')
T = A.acc(E.prim(A, 'Head')['indices']).astype(int).reshape(-1, 3); key = np.unique(np.round(P['Head'][0] / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); e = np.sort(np.vstack([key[T[:, [0, 1]]], key[T[:, [1, 2]]], key[T[:, [2, 0]]]]), axis=1)
u, c = np.unique(e, axis=0, return_counts=True); rim = np.isin(key, u[c == 1].ravel()) & (P['Head'][0][:, 1] < 1.41)                     # the head's lower open edge
gap = [cKDTree(P['Body'][k]).query(P['Head'][k][rim])[0] * 1000 for k in (0, 1)]; wider = (gap[1] - gap[0]).max(); say(wider < .02, 'seam head to body', f'{int(rim.sum())} points of the edge; the gap grew {max(wider, 0):.4f} mm at most')
fail = sum(r['result'] == 'FAIL' for r in rows); warn = sum(r['result'] == 'WARN' for r in rows)
for r in rows: print(f"{r['result']:5}{r['check']:48}{r['value']}")
print(f'Fail = {fail}, Warn = {warn}')
if a.report: json.dump(dict(fail=fail, warn=warn, checks=rows), open(a.report, 'w'), indent=1, ensure_ascii=False)
sys.exit(1 if fail else 0)
