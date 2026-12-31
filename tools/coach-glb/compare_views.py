"""Is the coach's face the face in the AI pictures she was made after? The GLB turned to the same angle, against each picture.

    python3 tools/coach-glb/compare_views.py <folder of render_views.mjs> --pic45 45.png --pic90 side.png [--glb public/models/luna-v2.glb]
                                             [--pic-front front.png] [--before <folder of the build before>] [--record] [--out compare]

An AI picture is seldom at exactly 45 or 90 degrees, and 3 degrees move the eyes and mouth by 2-3 mm: so each picture is held against
the views from -9 to 9, 33 to 57 and 83 to 96 degrees, and the nearest one is measured. Each picture is laid on ours (size, turn, place; mirrored
when she looks the other way) by the whole outline from brow to chin and, at 45 degrees, MediaPipe's eyes and nose: the place that
suits the model best, so what is still apart there is no fault of the laying. (Laid by brow to upper lip alone, two people's faces came
out a tenth larger or smaller, and the chin 3 mm up or down.) Then, in mm, what is judged (match-limits.json):
  45, side    the outline from below the mouth to the chin, and under the chin
  side        the top of the head with the bun, and the back of the head
  front       the cheeks, the jaw and chin (there they lie before her neck: MediaPipe's points in the picture, and ours where
              the depth of her skin jumps, as MediaPipe draws a round chin on a square one), the top of the head
The top and back are measured both ways: what the model lacks and what it has too much. The rest is printed with a dash and not
judged: the top and back of the head at 45 degrees (a near camera makes what is behind smaller: in luna_mei_2179/ai-45.png her
face is turned 42 degrees and the back of her head fits 30, against her own side picture; from the side it is all as far away), the brow (her hair hangs over it), and the eyes, brows, nose and mouth, as MediaPipe reads a drawn face up to 5 mm off.
Draw the views with --smile (render_views.mjs) when she smiles in the pictures. Measured against pictures of herself at half and a
third of the size, turned 3 to 4 degrees, a model is .2 to .6 mm off, under the chin up to .8, cheeks 1.3, the top and back of the head 2.5 mm: the method's own error.
Exit 1 when a number is over its limit. --record writes tools/coach-glb/luna-match.json (what was measured, passed or not), for the
pull request: tests/face-match.test.js lets no Luna in without it.
Writes <out>-front.png, <out>-45.png and <out>-side.png: the picture, this build, both outlines (red the picture, blue this build), the build before.
Needs: pip install -r scripts/coach/requirements-face.txt scipy pillow   (Python 3.12; nothing outside this repository)."""
import argparse, hashlib, json, os, sys
import cv2, numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from outlines import matrix, face

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
RECORD = os.path.join(ROOT, 'tools', 'coach-glb', 'luna-match.json')
MM = 3.0                                    # pixels a millimetre in render_views.mjs
FEATURES = {'eyes': [33, 133, 159, 145, 263, 362, 386, 374], 'brows': [70, 105, 107, 336, 334, 300], 'nose': [1, 2, 98, 327, 168], 'mouth': [61, 291, 0, 17, 37, 267]}
HOLD = [33, 133, 263, 362, 1, 168, 2]       # what the picture is laid on ours by, with the outline
ZONES = {'45': {'brow to cheek': (681, 846, 530), 'cheek to chin': (940, 1075, 600), 'under the chin': (1040, 1150, 600)},
         'side': {'brow to nose': (640, 900, 560), 'mouth to chin': (940, 1075, 600), 'under the chin': (1040, 1150, 560)}}     # rows from, to; right of (the neck is left out: how she holds her head moves it)
# the whole head, in the same rows and columns (she looks to the right): both ways, what the model lacks and what it has too much
WHOLE = {v: {'top of the head': (-300, 560, -300, 1200), **({'cheeks': (700, 950, -300, 1200)} if v == 'front' else {'back of the head': (560, 1000, -300, 450)})} for v in ('front', '45', 'side')}
JAW = [288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58]     # MediaPipe's, for the front: there her chin lies before her neck, and no outline shows it
OFF = 300                                   # where the 900 x 1200 of the other pictures lies in a near- picture
VIEWS = {'front': {d: f'near-{d}' for d in (-9, -6, -3, 0, 3, 6, 9)}, '45': {d: f'near-{d}' for d in range(33, 58, 3)}, 'side': {d: f'near-{d}' for d in (83, 86, 90, 93, 96)}}
LIMITS = json.load(open(os.path.join(ROOT, 'tools', 'coach-glb', 'match-limits.json')))
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
        172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]


class Unfit(Exception):
    """the picture cannot be measured, and why"""


def outline(im):
    """the figure's outline in a picture with a plain background; thin strands of hair left out"""
    c = im.astype(float); h, w = im.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; at = np.zeros((h, w), bool); at[5:h // 25 + 5] = True; at[5:h // 3, 3:15] = True; at[5:h // 3, -15:-3] = True
    # a studio's wall is darker towards its edges: one colour with a slope each way, her hair at the edge left out
    A = np.stack([np.ones((h, w)), xx / w, yy / h], -1); keep = at & (np.abs(c - np.median(c[at], 0)).max(2) < 40)
    if keep.sum() < .5 * at.sum(): raise Unfit('its background is not one plain colour')
    for _ in range(4): fit = np.linalg.lstsq(A[keep], c[keep], rcond=None)[0]; off = np.abs(c - A @ fit).max(2); keep = at & (off < 14)
    if keep.sum() < .5 * at.sum(): raise Unfit('its background is not one plain colour')
    m = (np.abs(cv2.GaussianBlur(im, (0, 0), 1).astype(float) - np.clip(A @ fit, 0, 255)).max(2) > 18).astype(np.uint8); k = max(3, round(h * .016)) | 1
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))); n, l, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2: raise Unfit('nobody is in it')
    q = max(cv2.findContours((l == 1 + np.argmax(st[1:, 4])).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0, :].astype(float)
    return gaussian_filter1d(q, 2, axis=0, mode='wrap')


def profile(c, top=640, bottom=1075, n=400):
    """the front of her face, from brow to chin: the furthest point to the right in each row"""
    right = {}
    for x, y in c: right[round(y)] = max(right.get(round(y), -1), x)
    rows = np.array(sorted(right)); y = np.linspace(top, bottom, n); return np.c_[np.interp(y, rows, [right[r] for r in rows]), y]


_seen = {}


def parts(view, im):
    """(outline, MediaPipe's points at 45 degrees) of a picture, read once"""
    if id(im) not in _seen: _seen[id(im)] = (im, outline(im), face(im) if view != 'side' else None)
    return _seen[id(im)][1:]


def lay(view, pic, ours):
    """(matrix that puts the picture on ours, what is left, its outline, its points)"""
    (b, LB), (a, LA) = parts(view, pic), parts(view, ours); A = a[(a[:, 1] > 700) & (a[:, 1] < 950)][::4] if view == 'front' else profile(a, n=150)
    if view != 'side':
        if LA is None or LB is None: raise Unfit('MediaPipe finds no face in it')
        M = cv2.estimateAffinePartial2D(LB[HOLD].astype(np.float32), LA[HOLD].astype(np.float32))[0]; starts = [[np.hypot(*M[:, 0]), np.arctan2(M[1, 0], M[0, 0]), *M[:, 2]]]
    else:
        up = b[b[:, 1] < b[:, 1].min() + .75 * np.ptp(b[:, 1])]; nose, ours_nose = up[np.argmax(up[:, 0])], A[np.argmax(A[:, 0])]; k = (ours_nose[1] - a[:, 1].min()) / max(nose[1] - b[:, 1].min(), 1); starts = []
        for s in k * np.array([.85, 1, 1.15]):
            for t in (-.07, 0, .07): starts.append([s, t, *(ours_nose - matrix([s, t, 0, 0])[:, :2] @ nose)])
    def gap(p):
        M = matrix(p); d = cKDTree(b @ M[:, :2].T + M[:, 2]).query(A)[0] / np.sqrt(len(A))
        return np.r_[d, ((LB[HOLD] @ M[:, :2].T + M[:, 2] - LA[HOLD]) / np.sqrt(2 * len(HOLD))).ravel() * .5] if view != 'side' else d
    best = min((least_squares(gap, s, loss='soft_l1', x_scale=[.05, .05, 10, 10]) for s in starts), key=lambda r: r.cost); M = matrix(best.x)
    move = lambda q: None if q is None else q @ M[:, :2].T + M[:, 2]
    return M, best.cost, move(b), move(LB), a, LA


def part(im):
    """the face of a near- picture, in the rows and columns of the other pictures"""
    return im[OFF:OFF + 1200, OFF:OFF + 900]


def chin(depth):
    """the edge of her jaw and chin from the front, in the rows and columns of the other pictures: down each column from her
    mouth, the first place where what lies 2 mm lower is 8 mm further away"""
    v = depth[:, :, 0].astype(int); q = []
    for x in range(560, 941, 2):
        for y in range(1150 if abs(x - 750) > 75 else 1260, 1420):
            if v[y, x] > 0 and v[y, x] - v[y + 6, x] > 7: q.append((x, y + 3)); break
    assert len(q) > 100, 'no chin in the depth picture'; return np.array(q, float) - OFF


def corner_at(q):
    """the sharpest turn of a chin's edge, degrees over 8 mm: a round chin (ai-front.png of luna_chin_2230) 13, a square one 22 and more"""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))] / MM; t = np.arange(0, s[-1], .5); k = 16
    p = gaussian_filter1d(np.c_[np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 3, axis=0, mode='nearest'); a, b = p[k:-k] - p[:-2 * k], p[2 * k:] - p[k:-k]
    turn = np.degrees(np.abs(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)))); mid = p[k:-k]
    i = np.where(np.abs(mid[:, 0] - 450) < 132, turn, -1).argmax()
    if abs(mid[i, 0] - 450) >= 132: raise Unfit('no central chin arc')
    return round(float(turn[i]), 1), mid[i]


def corner(q):
    return corner_at(q)[0]


def landmark_jaw(points):
    """Use the same contour interpolation on both photographs, after alignment."""
    jaw = points[JAW]
    jaw = jaw[np.argsort(jaw[:, 0])]
    x = np.arange(jaw[0, 0], jaw[-1, 0], 2)
    return np.c_[x, CubicSpline(jaw[:, 0], jaw[:, 1])(x)]


def jaw_control(model, picture):
    """Diagnostic only. The smooth landmarks cannot replace the mesh corner check."""
    a, b = landmark_jaw(model), landmark_jaw(picture)
    distances = [cKDTree(p).query(q)[0] / MM for p, q in ((a, b), (b, a))]
    return dict(mean_mm=round(max(float(d.mean()) for d in distances), 2),
                p90_mm=round(max(float(np.percentile(d, 90)) for d in distances), 2),
                model_deg=corner(a), picture_deg=corner(b),
                chin_drop_mm=round(float(model[152, 1] - picture[152, 1]) / MM, 2))


def against(view, pic, views, depths=None):
    """the numbers of one picture against the nearest of the GLB's views ({degrees: picture}), and the picture as it was laid"""
    found, why, parts_of = [], None, {d: part(v) for d, v in views.items()}
    for flip in (False, True):                  # she may look the other way in the picture
        im = cv2.flip(pic, 1) if flip else pic
        for deg, ours in parts_of.items():
            try: found.append((lay(view, im, ours), im, flip, deg))
            except Unfit as e: why = why or e; break
    if not found: raise why
    (M, _, b, LB, a, LA), im, flip, deg = min(found, key=lambda f: f[0][1]); k, turn = float(np.hypot(*M[:, 0])), float(np.degrees(np.arctan2(M[1, 0], M[0, 0]))); tree = cKDTree(b); mm = {}
    if k > LIMITS['larger']: raise Unfit(f'her head is too small in it: it had to be made {k:.1f} times larger (limit {LIMITS["larger"]}); give head and shoulders')
    whole = outline(views[deg]) - OFF; ahead = cKDTree(whole)
    for name, (y0, y1, x0, x1) in WHOLE[view].items():
        inside = lambda q: q[(q[:, 1] > y0) & (q[:, 1] < y1) & (q[:, 0] > x0) & (q[:, 0] < x1)]
        each = [t.query(inside(q))[0] / MM for t, q in ((tree, whole), (ahead, b)) if len(inside(q))]
        mm[name] = [round(max(float(d.mean()) for d in each), 2), round(max(float(np.percentile(d, 90)) for d in each), 2)] if len(each) == 2 else [99.0, 99.0]
    if view == 'front':                     # both ways too: a square chin's corners stand out from a round one, and no point of the round one is far from them
        edge = chin(depths[deg]); round_one = landmark_jaw(LB); x = round_one[:, 0]
        each = [cKDTree(p).query(q)[0] / MM for p, q in ((edge, round_one), (round_one, edge[(edge[:, 0] > x[0]) & (edge[:, 0] < x[-1])]))]
        mm['jaw and chin'] = [round(max(float(d.mean()) for d in each), 2), round(max(float(np.percentile(d, 90)) for d in each), 2)]
    for name, (y0, y1, x0) in ZONES.get(view, {}).items():
        d = tree.query(a[(a[:, 1] > y0) & (a[:, 1] < y1) & (a[:, 0] > x0)])[0] / MM; mm[name] = [round(float(d.mean()), 2), round(float(np.percentile(d, 90)), 2)]
    if view != 'side':
        for name, ids in FEATURES.items(): d = np.linalg.norm(LA[ids] - LB[ids], axis=1) / MM; mm[name] = [round(float(d.mean()), 2), round(float(d.max()), 2)]
    M = M + np.array([[0, 0, OFF], [0, 0, OFF]]); laid = cv2.warpAffine(im, M, (1500, 1650), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    more = {'corner': corner(edge), 'corner in the picture': corner(round_one)} if view == 'front' else {}
    if view == 'front':
        more['landmark_control'] = jaw_control(LA, LB)
        more['depth_corner_xy_px'] = (corner_at(edge)[1] + OFF).round(1).tolist()
    return {**more, 'degrees': deg, 'larger': round(k, 3), 'turn': round(turn, 2), 'mirrored': flip, 'mm': mm}, laid, whole + OFF, b + OFF


def judged(view, name):
    """its limit, or None: only printed"""
    return None if view == '45' and name in WHOLE['45'] else LIMITS['mm'].get(name)


def over(view, got):
    """the limits this picture's numbers do not keep"""
    bad = [f'{view}: her head is {got["turn"]}° over in the picture (limit {LIMITS["turn"]}°)'] if abs(got['turn']) > LIMITS['turn'] else []
    if abs(got['degrees'] - {'front': 0, '45': 45, 'side': 90}[view]) > LIMITS['degrees']: bad.append(f'{view}: the picture is seen from {got["degrees"]} degrees (limit {LIMITS["degrees"]} either side)')
    if view == 'front' and not got['corner'] <= LIMITS['corner']: bad.append(f'front: depth edge turns {got["corner"]}° over 8 mm (limit {LIMITS["corner"]}°, picture landmarks {got["corner in the picture"]}°)')
    for name, (mean, most) in got['mm'].items():
        lim = judged(view, name)
        if lim and not (mean <= lim[0] and most <= lim[1]): bad.append(f'{view} {name}: mean {mean} mm, P90 {most} mm (limits {lim[0]} and {lim[1]})')
    return bad


def widths(L):
    e = (L[[33, 133]].mean(0), L[[263, 362]].mean(0)); ed = np.linalg.norm(e[1] - e[0]); ey = (e[0][1] + e[1][1]) / 2; o = L[OVAL]; out = []
    for k in (0, .3, .6, .9, 1.2, 1.5):
        y = ey + k * ed; xs = [p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1]) for p, q in zip(o, np.roll(o, -1, 0)) if (p[1] - y) * (q[1] - y) <= 0 and p[1] != q[1]]; out.append((max(xs) - min(xs)) / ed)
    return np.array(out)


def read(path):
    im = cv2.imread(path); assert im is not None, f'no picture: {path}'; return im


sha = lambda path: hashlib.sha256(open(path, 'rb').read()).hexdigest()

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('views'); ap.add_argument('--pic45', required=True); ap.add_argument('--pic90', required=True); ap.add_argument('--pic-front')
    ap.add_argument('--glb', default=os.path.join(ROOT, 'public', 'models', 'luna-v2.glb')); ap.add_argument('--before'); ap.add_argument('--out', default='compare'); ap.add_argument('--record', action='store_true'); O = ap.parse_args()
    drawn = json.load(open(os.path.join(O.views, 'glb.json')))['sha256']; bad = []
    if drawn != sha(O.glb): sys.exit(f'{O.views} was drawn from another GLB ({drawn[:16]}): run render_views.mjs again')
    now = {'glb': drawn, 'pictures': {}}
    for view, path in (('front', O.pic_front), ('45', O.pic45), ('side', O.pic90)):
        if not path: continue
        views = {d: read(f'{O.views}/{n}.png') for d, n in VIEWS[view].items()}
        depths = {d: read(f'{O.views}/depth-{d}.png') for d in views} if view == 'front' else None
        try: got, laid, a, b = against(view, read(path), views, depths)
        except Unfit as e: bad.append(f'{view}: {os.path.basename(path)} cannot be used: {e}'); continue
        ours = views[got['degrees']]; both = ours.copy()
        if depths: cv2.polylines(both, [np.round(chin(depths[got['degrees']]) + OFF).astype(np.int32)], False, (200, 90, 20), 2, cv2.LINE_AA)
        cv2.polylines(both, [np.round(b * 8).astype(np.int32)], True, (40, 40, 220), 2, cv2.LINE_AA, 3); cv2.polylines(both, [np.round(a * 8).astype(np.int32)], True, (200, 90, 20), 2, cv2.LINE_AA, 3)
        rows = [('picture', laid), ('this build', ours), ('both outlines', both)] + ([('before', read(f'{O.before}/{VIEWS[view][got["degrees"]]}.png'))] if O.before else [])
        for name, im in rows: cv2.putText(im, name, (20, 40), cv2.FONT_HERSHEY_SIMPLEX, .9, (255, 255, 255), 6, cv2.LINE_AA); cv2.putText(im, name, (20, 40), cv2.FONT_HERSHEY_SIMPLEX, .9, (0, 0, 0), 2, cv2.LINE_AA)
        cv2.imwrite(f'{O.out}-{view}.png', np.hstack([im for _, im in rows]))
        if view == 'front':
            print('Front jaw control (same MediaPipe method, positive drop = model lower):', got['landmark_control'])
            print('Depth turn at (x,y) px in near view:', got['depth_corner_xy_px'])
        print('Top/back measure the external silhouette including hair and bun, not skull depth.')
        wrong = over(view, got); bad += wrong; now['pictures'][view] = {'file': os.path.relpath(path, ROOT), 'sha256': sha(path), **got}
        print(f'\n{view}: {path}  (seen from {got["degrees"]} degrees, {got["larger"]} times larger, turned {got["turn"]}°{", mirrored" if got["mirrored"] else ""})')
        for name, (mean, most) in got['mm'].items(): print(f'{"FAIL" if any(w.startswith(f"{view} {name}:") for w in wrong) else " ok " if judged(view, name) else "  - "}  {name:16} {mean:5.2f} mm   {"at most" if name in FEATURES else "9 in 10 under"} {most:.2f} mm')
    if 'front' in now['pictures']: print(f'\nfront: depth edge turn {now["pictures"]["front"]["corner"]}°, picture landmarks {now["pictures"]["front"]["corner in the picture"]}° (limit {LIMITS["corner"]}°)')
    if O.pic_front:
        L, F = face(read(f'{O.views}/near-0.png')), face(read(O.pic_front))
        print('\nfront: ' + ('no face found' if L is None or F is None else "the face's width against the picture, eyes to chin: " + ' '.join(f'{100 * x:+.1f}%' for x in widths(L) / widths(F) - 1)))
    print('\n' + '\n'.join(bad) + f'\n\n{len(bad)} limit(s) not kept' if bad else f'\nthe face is the face in the pictures. Now look at the pictures {O.out}-*.png')
    if O.record: open(RECORD, 'w').write(json.dumps({**now, 'over': bad}, indent=1, ensure_ascii=False) + '\n'); print('recorded in tools/coach-glb/luna-match.json')
    sys.exit(1 if bad else 0)
