"""Proof that an edit changed what it was meant to change and left the rest of the coach alone: any two builds, before and after.

    python3 tools/coach-glb/same_but.py before.glb after.glb [--may "Body [0/1] positions" ...] [--report report.json]

FAIL: something locked changed. WARN: allowed, but to be known. Exit 1 on failure.
A face edit needs no --may. Another edit names what it was meant to change, by the words of the FAIL line (part of them is
enough; only a change of a value can be allowed, never a skeleton, triangles turned over, a gap at the neck or a lost part).
A --may that nothing needed is a FAIL too: the edit did not do what it says.
"""
import argparse
import json
import re
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree

import glb_edit as E
from weld_seam import read


NEVER = re.compile(r'^(nodes|skins|animations|materials|textures|samplers|scenes|skeleton|mesh |--may|seam)|turned over|(JOINTS|WEIGHTS)_0|\] triangles$|\]$|count')


def surface(before, after, name, label, triangles, say):
    moved = np.any(before != after, axis=1)
    if name == 'Body' and moved.any():
        low = before[moved, 1].min()
        largest = np.linalg.norm(after - before, axis=1).max() * 1000
        say(None if low > 1.365 else False, f'{label} below the chin',
            f'{moved.sum()} points moved, {largest:.2f} mm at most, lowest at {low:.3f} m')
    if name not in ('Head', 'Body'):
        say(not moved.any(), f'{label} positions', f'{moved.sum()} moved')
        if not moved.any():
            return

    def crosses(points):
        a, b, c = points[triangles].transpose(1, 0, 2)
        return np.cross(b-a, c-a)

    u, v = crosses(before), crosses(after)
    un, vn = np.linalg.norm(u, axis=1), np.linalg.norm(v, axis=1)
    valid = un > 1e-12
    turned = int(((u * v).sum(1)[valid] < 0).sum())
    flat = int((vn[valid] < .05 * un[valid]).sum())
    say(not (turned or flat), f'{label} triangles turned over or flat', f'{turned}, {flat}')


def features(g, heads, say):
    # Find landmarks only when a Head point moved. Missing pieces or locked
    # deltas already fail without requiring a local MediaPipe installation.
    x, y = [np.vstack([part[i] for part in heads]) for i in (0, 1)]
    move = np.linalg.norm(y - x, axis=1) * 1000
    if not move.any():
        say(True, 'eyes, nose, mouth and hair', 'no Head points moved')
        return
    if np.any((x[:, 2] < 0) & (move >= .01)):
        say(False, 'hair (behind)', 'moved')
        return
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/coach'))
    _, _, _, pos, face, ix, iy, _, landmarks = E.face_map(g)
    at = pos[face][cKDTree(np.c_[ix, iy]).query(landmarks)[1]]
    tree = cKDTree(x)
    for name, ids in (('eyes: outline', E.EYE_L + E.EYE_R),
                      ('nose', E.NOSE + [1, 2, 4, 5, 6, 168, 197, 195]),
                      ('mouth: outline and corners', E.LIPS)):
        value = move[tree.query(at[ids], k=3)[1]].max()
        say(value < .05, name, f'{value:.3f} mm at most')
    hair = (x[:, 1] > at[10, 1] + .015) | (x[:, 2] < 0)
    say(move[hair].max() < .01, 'hair (above the hairline and behind)', f'{move[hair].max():.3f} mm at most')


def seam(heads, bodies, say):
    # Weld coincident vertices across all the Head primitives before looking
    # for their lower open edge. Indices are local to each primitive.
    x, y = [np.vstack([part[i] for part in heads]) for i in (0, 1)]
    offsets = np.cumsum([0] + [len(part[0]) for part in heads[:-1]])
    triangles = np.vstack([part[2] + offset for part, offset in zip(heads, offsets)])
    key = np.unique(np.round(x / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    tri = key[triangles]
    edges = np.stack((tri, np.roll(tri, -1, axis=1)), axis=2).reshape(-1, 2)
    unique, count = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    rim = np.isin(key, unique[count == 1].ravel()) & (x[:, 1] < 1.41)
    gap = [cKDTree(np.vstack([part[i] for part in bodies])).query(points[rim])[0] * 1000
           for i, points in enumerate((x, y))]
    wider = (gap[1] - gap[0]).max()
    say(wider < .02, 'seam head to body', f'{rim.sum()} points, gap grew {max(wider, 0):.4f} mm at most')


def compare(a, b, say):
    for key in ('nodes', 'skins', 'animations', 'materials', 'textures', 'samplers', 'scenes'):
        same = a.j.get(key) == b.j.get(key)
        say(same, key, 'the same' if same else 'changed')
    if a.j['materials'] != b.j['materials']:
        return
    for s, t in zip(a.j['skins'], b.j['skins']):
        same = np.array_equal(read(a, s['inverseBindMatrices']), read(b, t['inverseBindMatrices']))
        say(same, 'skeleton bind matrices', 'the same' if same else 'changed')
    if len(a.j['meshes']) != len(b.j['meshes']):
        say(False, 'mesh count', 'changed')
        return
    names = [m['name'] for m in a.j['materials']]
    layers = {'Head': [], 'Body': []}
    for mi, (mesh, other) in enumerate(zip(a.j['meshes'], b.j['meshes'])):
        ps, qs = mesh['primitives'], other['primitives']
        if len(ps) != len(qs):
            say(False, f'mesh {mi} primitive count', f'{len(ps)} -> {len(qs)}')
            return
        if mesh.get('extras') != other.get('extras') or mesh.get('weights') != other.get('weights'):
            say(False, f'mesh {mi} target names or weights', 'changed')
        targets = mesh.get('extras', {}).get('targetNames', [])
        for i, (p, q) in enumerate(zip(ps, qs)):
            name = names[p['material']]
            label = f'{name} [{mi}/{i}]'
            if p['material'] != q.get('material') or p.get('mode', 4) != q.get('mode', 4):
                say(False, label, 'material or primitive mode changed')
                return
            def locked(left, right, what):
                same = np.array_equal(read(a, left), read(b, right))
                say(same, f'{label} {what}', 'the same' if same else 'changed')

            locked(p['indices'], q['indices'], 'triangles')
            pa, qa = p['attributes'], q['attributes']
            if pa.keys() != qa.keys():
                say(False, label, 'attributes changed')
                return
            for key in pa:
                if key != 'POSITION' and not (key == 'NORMAL' and name in layers):
                    locked(pa[key], qa[key], key)
            pt, qt = p.get('targets', []), q.get('targets', [])
            if len(pt) != len(qt):
                say(False, label, 'target count changed')
                return
            for index, (src, dst) in enumerate(zip(pt, qt)):
                if src.keys() != dst.keys():
                    say(False, label, 'target attributes changed')
                    return
                for key in src:
                    target = targets[index] if index < len(targets) else index
                    locked(src[key], dst[key], f'{target} {key}')
            x, y = read(a, pa['POSITION']).astype(float), read(b, qa['POSITION']).astype(float)
            if x.shape != y.shape or not np.isfinite(y).all():
                say(False, label, 'vertex count changed or non-finite positions')
                return
            triangles = read(a, p['indices']).astype(int).reshape(-1, 3)
            surface(x, y, name, label, triangles, say)
            if name in layers:
                layers[name].append((x, y, triangles))

    if len(a.j['images']) != len(b.j['images']):
        say(False, 'image count', 'changed')
        return
    texture = a.j['materials'][names.index('Head')]['pbrMetallicRoughness']['baseColorTexture']['index']
    for i, (src, dst) in enumerate(zip(a.j['images'], b.j['images'])):
        same = a.views[src['bufferView']] == b.views[dst['bufferView']]
        head = i == a.j['textures'][texture]['source']
        size = b.image(i).size
        say(size == a.image(i).size and (same or head), f'picture {i}',
            ('the same' if same else 'changed') + f', {size[0]} x {size[1]}')
    features(a, layers['Head'], say)
    seam(layers['Head'], layers['Body'], say)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('before')
    parser.add_argument('after')
    parser.add_argument('--may', action='append', default=[], help='what the edit was meant to change, by the words of its FAIL line')
    parser.add_argument('--report')
    args = parser.parse_args()
    rows, used = [], set()

    def say(ok, name, value):
        allowed = [] if ok is not False or NEVER.search(name) else [m for m in args.may if m in name]
        used.update(allowed)
        ok = None if allowed else ok
        rows.append(dict(result='WARN' if ok is None else 'ok' if ok else 'FAIL', check=name, value=value))

    compare(E.Glb(args.before), E.Glb(args.after), say)
    for m in args.may:
        if m not in used:
            say(False, f'--may "{m}"', 'nothing there needed it')
    fail = sum(r['result'] == 'FAIL' for r in rows)
    warn = sum(r['result'] == 'WARN' for r in rows)
    for r in rows:
        print(f"{r['result']:5}{r['check']:48}{r['value']}")
    print(f'Fail = {fail}, Warn = {warn}')
    if args.report:
        Path(args.report).write_text(json.dumps(dict(fail=fail, warn=warn, checks=rows), indent=1, ensure_ascii=False))
    sys.exit(int(fail > 0))


if __name__ == '__main__':
    main()
