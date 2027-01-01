"""Proof that an edit changed what it was meant to change and left the rest of the coach alone: any two builds, before and after.

    python3 tools/coach-glb/same_but.py before.glb after.glb [--may "Body [0/1] positions" ...] [--report report.json]

FAIL: something locked changed. WARN: allowed, but to be known. Exit 1 on failure.
A face edit needs no --may. Another edit names what it was meant to change, by the words of the FAIL line (part of them is
enough; only a change of a value can be allowed, never a skeleton, triangles turned over, a gap at the neck or a lost part).
A --may that nothing needed is a FAIL too: the edit did not do what it says.
Her skin and the seam at the neck are looked at in nine shapes of her mouth: at rest, shut, and as she speaks.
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
from luna_mouth import BASE, SINGING


NEVER = re.compile(r'^(nodes|skins|animations|materials|textures|samplers|scenes|skeleton|mesh |--may|seam)|turned over|(JOINTS|WEIGHTS)_0|\] triangles$|\]$|count')

SKIN = ('Head', 'Body')
REST = (0, 0)


def shapes(targets):
    """The mouths to look at, as (mouthOpen, mouthClosed): at rest, shut, between, and open as in speech."""
    if targets in (BASE, BASE + SINGING):
        return [REST, (0, 1), (0, .5), (0, .21), (.4, .5), (.4, 0), (.8, .6), (.8, 0), (1, 0)]
    return [REST, (.4, 0), (.8, 0), (1, 0)] if targets == ['mouthOpen'] else [REST]


def posed(points, state):
    rest, *moves = points
    return rest + sum((w * m for w, m in zip(state, moves)), np.zeros_like(rest))


def surface(before, after, name, label, triangles, states, say):
    x, y = before[0], after[0]
    moved = np.any(x != y, axis=1)
    if name not in SKIN:
        say(not moved.any(), f'{label} positions', f'{moved.sum()} moved')
        if not moved.any():
            return
    if name == 'Body' and moved.any():
        low = x[moved, 1].min()
        largest = np.linalg.norm(y - x, axis=1).max() * 1000
        say(None if low > 1.365 else False, f'{label} below the chin',
            f'{moved.sum()} points moved, {largest:.2f} mm at most, lowest at {low:.3f} m')

    def crosses(points):
        a, b, c = points[triangles].transpose(1, 0, 2)
        return np.cross(b-a, c-a)

    for state in states:
        u, v = crosses(posed(before, state)), crosses(posed(after, state))
        un, vn = np.linalg.norm(u, axis=1), np.linalg.norm(v, axis=1)
        valid = un > 1e-12
        turned = int(((u * v).sum(1)[valid] < 0).sum())
        # The lips fold flat on purpose between shapes, so thinner is judged at rest only.
        flat = int((vn[valid] < (.05 * un[valid] if state == REST else 1e-15)).sum())
        if state == REST or turned or flat:
            say(not (turned or flat), f'{label} triangles turned over or flat',
                f'{turned}, {flat}, mouth open {state[0]:g}, shut {state[1]:g}')


def features(g, heads, say):
    # Find landmarks only when a Head point moved. Missing pieces or locked
    # deltas already fail without requiring a local MediaPipe installation.
    x, y = [np.vstack([part[i][0] for part in heads]) for i in (0, 1)]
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


def seam(heads, bodies, states, say):
    # Weld coincident vertices across all the Head primitives before looking
    # for their lower open edge. Indices are local to each primitive.
    def joined(parts, i, state):
        return np.vstack([posed(part[i], state) for part in parts])

    x = joined(heads, 0, REST)
    offsets = np.cumsum([0] + [len(part[0][0]) for part in heads[:-1]])
    triangles = np.vstack([part[2] + offset for part, offset in zip(heads, offsets)])
    key = np.unique(np.round(x / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    tri = key[triangles]
    edges = np.stack((tri, np.roll(tri, -1, axis=1)), axis=2).reshape(-1, 2)
    unique, count = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    rim = np.isin(key, unique[count == 1].ravel()) & (x[:, 1] < 1.41)
    # Only where the two touch before the edit. The open edge of the lower face sheet lies elsewhere.
    touch = np.flatnonzero(rim)[cKDTree(joined(bodies, 0, REST)).query(x[rim])[0] < .0001]
    if not len(touch):
        say(False, 'seam head to body', 'the two do not touch before the edit')
        return
    worst = -np.inf
    for state in states:
        gap = [cKDTree(joined(bodies, i, state)).query(joined(heads, i, state)[touch])[0] * 1000 for i in (0, 1)]
        worst = max(worst, (gap[1] - gap[0]).max())
    say(worst < .02, 'seam head to body',
        f'{len(touch)} points, {len(states)} mouths, gap grew {max(worst, 0):.4f} mm at most')


def sport01_weights(before, after):
    """Only the reviewed J4 -> Sport 01 transition; no general --may for weights."""
    import hashlib
    digest = lambda a: hashlib.sha256(a.tobytes()).hexdigest()
    if (before.shape != (18606, 4) or after.shape != before.shape or
            digest(before) != '784a4bda81e7ccad61b645b43987526b28ec21a95957691252af146caa148d45' or
            digest(after) != '69b03dd240194c282824a27ee26af5e2f8a1c8657f5c09673f8d0e38136a1502'):
        return False
    rows = json.loads((Path(__file__).parent / 'body-lab/sport01/weights.json').read_text())
    expected = before.copy()
    for i, *values in rows:
        expected[i] = values
    moved = np.any(before != after, axis=1)
    return (moved.sum() == len(rows) == 604 and np.array_equal(expected, after)
            and np.all(after >= 0) and np.all(np.abs(after.sum(axis=1)-1) < 1e-6)
            and np.max(np.abs(after-before)) < .106)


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
    layers = {name: [] for name in SKIN}
    for mi, (mesh, other) in enumerate(zip(a.j['meshes'], b.j['meshes'])):
        ps, qs = mesh['primitives'], other['primitives']
        if len(ps) != len(qs):
            say(False, f'mesh {mi} primitive count', f'{len(ps)} -> {len(qs)}')
            return
        targets = mesh.get('extras', {}).get('targetNames', [])
        adding = (targets == BASE and other.get('extras') == dict(mesh['extras'], targetNames=BASE + SINGING)
                  and other.get('weights') == mesh.get('weights', []) + [0] * len(SINGING))
        if not adding and (mesh.get('extras') != other.get('extras') or mesh.get('weights') != other.get('weights')):
            say(False, f'mesh {mi} target names or weights', 'changed')
            return
        if adding:
            heads = [q for q in qs if names[q['material']] == 'Head']
            main_head = max(heads, key=lambda q: b.j['accessors'][q['attributes']['POSITION']]['count'])
        states = shapes(targets)
        for i, (p, q) in enumerate(zip(ps, qs)):
            name = names[p['material']]
            label = f'{name} [{mi}/{i}]'
            if p['material'] != q.get('material') or p.get('mode', 4) != q.get('mode', 4):
                say(False, label, 'material or primitive mode changed')
                return
            def locked(left, right, what):
                same = np.array_equal(read(a, left), read(b, right))
                if (not same and label == 'Body [0/0]' and what == 'WEIGHTS_0'
                        and sport01_weights(read(a, left), read(b, right))):
                    say(True, f'{label} {what}', 'Sport 01: 604 verified neck and torso weights')
                    return
                say(same, f'{label} {what}', 'the same' if same else 'changed')

            locked(p['indices'], q['indices'], 'triangles')
            pa, qa = p['attributes'], q['attributes']
            if pa.keys() != qa.keys():
                say(False, label, 'attributes changed')
                return
            for key in pa:
                if key != 'POSITION' and not (key == 'NORMAL' and name in SKIN):
                    locked(pa[key], qa[key], key)
            pt, qt = p.get('targets', []), q.get('targets', [])
            if adding:
                extra = qt[len(BASE):]
                if len(pt) != len(BASE) or len(extra) != len(SINGING):
                    say(False, label, 'incomplete singing targets')
                    return
                for channel, move in zip(SINGING, extra):
                    delta = read(b, move['POSITION'])
                    if (set(move) != {'POSITION'} or delta.shape != read(b, qa['POSITION']).shape
                            or not np.isfinite(delta).all() or (q is main_head and not delta.any())):
                        say(False, label, f'invalid {channel}')
                        return
                qt = qt[:len(BASE)]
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
            if any(a.j['accessors'][k['POSITION']]['count'] != b.j['accessors'][m['POSITION']]['count'] for k, m in ((pa, qa), *zip(pt, qt))):
                say(False, f'{label} vertex count', 'changed')
                return
            x, y = [np.stack([read(g, k['POSITION']) for k in (at, *moves)]).astype(float)
                    for g, at, moves in ((a, pa, pt), (b, qa, qt))]
            if not np.isfinite(y).all():
                say(False, label, 'non-finite positions')
                return
            triangles = read(a, p['indices']).astype(int).reshape(-1, 3)
            surface(x, y, name, label, triangles, states, say)
            if name in SKIN:
                layers[name].append((x, y, triangles))

    if len(a.j['images']) != len(b.j['images']):
        say(False, 'image count', 'changed')
        return
    face = None
    if 'Head' in names:
        texture = a.j['materials'][names.index('Head')]['pbrMetallicRoughness']['baseColorTexture']['index']
        face = a.j['textures'][texture]['source']
    for i, (src, dst) in enumerate(zip(a.j['images'], b.j['images'])):
        same = a.views[src['bufferView']] == b.views[dst['bufferView']]
        size = b.image(i).size
        say(size == a.image(i).size and (same or i == face), f'picture {i}',
            ('the same' if same else 'changed') + f', {size[0]} x {size[1]}')
    if not all(layers.values()):
        # 阿中 and 阿橘 are not made of a Head and a Body: every part of theirs is locked until --may names it.
        say(None, 'face and seam', 'no Head and Body here: not looked at')
        return
    features(a, layers['Head'], say)
    seam(layers['Head'], layers['Body'], states, say)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('before')
    parser.add_argument('after')
    parser.add_argument('--may', action='append', default=[], help='what the edit was meant to change, by the words of its FAIL line')
    parser.add_argument('--report')
    args = parser.parse_args()
    rows, used = [], set()

    def say(ok, name, value):
        ok = None if ok is None else bool(ok)       # numpy's False is not False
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
