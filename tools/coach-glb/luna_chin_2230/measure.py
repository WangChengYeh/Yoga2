"""Fixed three-view registration and silhouette measurements for Yoga2 #2230.

Use the two full-head.mjs folders as inputs. The facial landmarks below were
read by hand on the AI references (mirror oblique and side) and on the original #2222 renders.
Their coordinates use the original render_views frame, translated by OFFSET
on the full-head canvases. No points on the updated contour determine the fit.
"""
import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
sys.path.insert(1, str(HERE.parent))
from outlines import figure, ours

OFFSET = np.array([150, 200])
PX_PER_MM = 3
VIEWS = {'deg45': 'ai-45-flat.png', 'side': 'ai-side.png', 'front': 'ai-front.png'}

# Each row is AI (x,y), then render (x,y). Profile: visible pupil, nose tip,
# nostril. Oblique: both pupils, nose tip, near nostril and alar crease.
# Front: both pupils, nasal base, both nostrils.
ANCHORS = {
    'front': [(524, 559, 362, 747), (728, 559, 554, 747), (625, 727, 458, 888),
              (590, 711, 431, 881), (658, 711, 483, 881)],
    'side': [(908, 495, 672, 749), (1013, 617, 753, 853), (970, 637, 726, 882)],
    'deg45': [(513, 378, 547, 748), (638, 373, 684, 748), (636, 481, 679, 871),
              (593, 490, 631, 878), (570, 491, 612, 882)],
}

# Endpoints on mirrored AI, then endpoints on the initial images. Eye corners
# and visible nose span use the neutral frame. Mouth uses smile-*.png to compare
# smiles. In profile the far eye and far mouth corner are not visible.
FEATURES = {
    'front': {
        'image left eye': (476, 564, 569, 575, 306, 754, 405, 762),
        'image right eye': (683, 575, 780, 563, 514, 762, 607, 754),
        'nose span': (560, 708, 692, 709, 404, 879, 511, 879),
        'smile': (528, 767, 729, 763, 365, 927, 549, 925),
    },
    'side': {
        'visible eye': (855, 502, 915, 508, 646, 754, 681, 762),
        'ala to tip': (930, 642, 1013, 617, 692, 890, 753, 853),
        'visible smile': (860, 704, 970, 703, 652, 927, 707, 940),
    },
    'deg45': {
        'near eye': (456, 384, 535, 389, 490, 752, 570, 761),
        'far eye': (606, 386, 652, 378, 650, 761, 705, 755),
        'nose span': (558, 496, 622, 490, 604, 886, 674, 883),
        'smile': (491, 537, 617, 542, 531, 928, 665, 930),
    },
}


def registration(view):
    """Least-squares rotation, uniform scale and translation. Never stretch."""
    pairs = np.array(ANCHORS[view], dtype=float)
    src, dst = pairs[:, :2], pairs[:, 2:]
    x = src - src.mean(0)
    y = dst - dst.mean(0)
    a = (x * y).sum() / (x * x).sum()
    b = (x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]).sum() / (x * x).sum()
    linear = np.array([[a, -b], [b, a]])
    return np.c_[linear, dst.mean(0) - src.mean(0) @ linear.T]


def transform(points, matrix):
    return points @ matrix[:, :2].T + matrix[:, 2]


def read(path):
    im = cv2.imread(str(path))
    if im is None:
        raise ValueError(f'Missing image {path}')
    return im


def target(view, refs):
    im = read(refs / VIEWS[view])
    if view != 'front':
        im = im[:, ::-1].copy()
    return im, transform(figure(im), registration(view))


def outline(view, folder):
    im = read(folder / f'{view}.png')
    if im.shape[:2] != (1440, 1200):
        raise ValueError('Use 1200x1440 full-head.mjs renders at 3 px/mm')
    return im, ours(im) - OFFSET


def arc(view, curve):
    """Continuous arc between the sides of the neck, sampled every 0.5 px.

    The two cut heights stop above the shoulders in their respective portraits.
    Both builds and the AI use identical cuts. No artificial closing edge.
    """
    keep = curve[:, 1] < (1170 if view == 'side' else 1120)
    start = np.argmin(keep)
    points = np.roll(curve, -start, axis=0)
    edges = np.flatnonzero(np.diff(np.roll(keep, -start).astype(int))) + 1
    head = max(np.split(points, edges)[1::2], key=len)
    lengths = np.r_[0., np.cumsum(np.linalg.norm(np.diff(head, axis=0), axis=1))]
    steps = np.arange(0., lengths[-1], .5)
    return np.column_stack([np.interp(steps, lengths, p) for p in head.T])


def regions(view, curve):
    """Partition each entire visible arc in the same projected coordinates."""
    x, y = curve.T
    if view == 'front':
        return np.select([y < 390, y < 580, y < 745, y < 900, y < 990, y < 1050],
                         ['top', 'upper sides', 'temples', 'ears', 'lower cheek', 'jaw sides'],
                         default='neck')
    side = view == 'side'
    front = x > 410
    bun = (x < (282 if side else 376)) & (y < 588)
    neck = front & (y > 1000) & (x <= (543 if side else 554))
    chin = front & (y >= (980 if side else 956)) & (x > (640 if side else 603))
    jaw = front & (y > 1000) & ~neck & ~chin
    return np.select([
        bun, y < 548, ~front & (y < 968), ~front, y < 735, y < 904,
        chin, jaw, neck,
    ], [
        'bun', 'crown', 'back of head', 'nape', 'forehead', 'nose' if side else 'cheek',
        'mouth to chin', 'chin to neck', 'front neck',
    ], default='lips' if side else 'lower cheek')


def compare(view, reference, predicted):
    """Directional nearest distances and symmetric mean, reported in mm."""
    values = {}
    for name, a, b in [('model_to_ai', predicted, reference), ('ai_to_model', reference, predicted)]:
        distances = cKDTree(b).query(a)[0] / PX_PER_MM
        parts = regions(view, a)
        for part in ['entire arc', *np.unique(parts)]:
            d = distances if part == 'entire arc' else distances[parts == part]
            values.setdefault(str(part), {})[name] = float(d.mean())
    for part, result in values.items():
        if len(result) != 2:
            raise ValueError(f'{view} has an empty contour section: {part}')
        result['mean'] = (result['model_to_ai'] + result['ai_to_model']) / 2
    return {k: {n: round(s, 3) for n, s in r.items()} for k, r in values.items()}


def follow(points, before, after):
    # Locate the same endpoint on the updated render with normalised template
    # correlation. A low confidence or boundary hit is reported, not hidden.
    moved, confidence = [], []
    for u, v in points.astype(int) + OFFSET:
        w, d = 13, 12
        patch = before[v-w:v+w+1, u-w:u+w+1]
        area = after[v-w-d:v+w+d+1, u-w-d:u+w+d+1]
        scores = cv2.matchTemplate(area, patch, cv2.TM_CCOEFF_NORMED)
        _, score, _, (i, j) = cv2.minMaxLoc(scores)
        moved.append([i-d, j-d])
        confidence.append(score)
    delta = np.array(moved)
    return points + delta, min(confidence), bool(np.abs(delta).max() == 12)


def features(view, neutral, smiles):
    """Projected spans and midpoint offsets; not anatomical dimensions."""
    out = {}
    for name, endpoints in FEATURES[view].items():
        ai, base = np.array(endpoints, dtype=float).reshape(2, 2, 2)
        ref = transform(ai, registration(view))
        current, score, edge = follow(base, *(smiles if 'smile' in name else neutral))
        markers = np.stack([ref, base, current])
        size = np.linalg.norm(markers[:, 1] - markers[:, 0], axis=1) / PX_PER_MM
        offsets = (markers[1:] - ref).mean(1) / PX_PER_MM
        out[name] = {
            'span_mm_ai_before_after': size.round(2).tolist(),
            'center_offset_mm_before_after_minus_ai': offsets.round(2).tolist(),
            'minimum_patch_correlation': round(score, 3),
            'review_tracking': edge or score < .85,
            'points_px_ai_before_after': markers.round(2).tolist(),
        }
    return out


def evaluate(view, opts):
    ref, q = target(view, opts.refs)
    ai = arc(view, q)
    before, p = outline('smile-' + view, opts.before)
    after, r = outline('smile-' + view, opts.after)
    base, current = arc(view, p), arc(view, r)
    M = registration(view)
    anchors = np.array(ANCHORS[view])
    residual = transform(anchors[:, :2], M) - anchors[:, 2:]
    smiles = [before, after]
    neutral = [read(folder / f'{view}.png') for folder in (opts.before, opts.after)]
    report = {
        'calibration_mirrored_ai_to_render_views': M.tolist(),
        'anchor_rms_mm': round(float(np.sqrt((residual ** 2).sum(1).mean()) / PX_PER_MM), 3),
        'features': features(view, neutral, smiles),
        'before_mm': compare(view, ai, base),
        'after_mm': compare(view, ai, current),
    }
    samples = None
    if view == 'front':
        from frontal import measure_front
        ai_face = cv2.warpAffine(ref, M, (900, 1200), flags=cv2.INTER_CUBIC,
                                 borderMode=cv2.BORDER_REPLICATE)
        images = [ai_face] + [im[200:1400, 150:1050] for im in smiles]
        report['frontal_smiles'], samples = measure_front(images)
        print(report['frontal_smiles'])
    print(view)
    for part, score in report['before_mm'].items():
        print(f"{part:16} {score['mean']:7.3f} -> {report['after_mm'][part]['mean']:7.3f} mm")
    if opts.targets:
        np.savetxt(opts.out / f'{view}-target.txt', q[q[:, 1] < 1210], fmt='%.3f')
    if not opts.noplots:
        from overlays import draw, draw_features
        draw(view, ref, M, before, after, ai, base, current, report, opts.out)
        draw_features(view, ref, M, neutral, smiles, report, samples, opts.out)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('--refs', type=Path, default=HERE)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--targets', action='store_true')
    parser.add_argument('--noplots', action='store_true')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    results = {view: evaluate(view, args) for view in VIEWS}
    (args.out / 'contours.json').write_text(json.dumps(results, indent=2) + '\n', encoding='utf-8')
