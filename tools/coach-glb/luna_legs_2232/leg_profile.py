"""Measure standing silhouettes against #2232's three AI images.

python3 leg_profile.py refs before after output
Inputs are ai-{front,side,back}.png and two sets of images from legs.mjs.
Only the rendered profile is mirrored. No pose fitting or independent
left/right scaling. All heights and widths refer to projected millimetres.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d

VIEWS = ('front', 'side', 'back')
HEIGHT = 1646.417310  # #2230 bind-space crown to sole, mm
Y = np.arange(100, 676)
BANDS = {'lower calf': (140, 280), 'upper calf': (280, 390),
         'knee': (390, 490), 'thigh': (490, 650)}
LANDMARKS = (150, 200, 250, 300, 350, 400, 420, 454, 500, 550, 600, 650)


def sample(path, view, reference=False):
    rgb = np.array(Image.open(path).convert('RGB'))
    if not reference:
        if rgb.shape[:2] != (1740, 900):
            raise ValueError(f'Expected a 1 px/mm render from legs.mjs at {path}')
        if view == 'side':
            rgb = rgb[:, ::-1]
    # Against each image's own uniform backdrop, ignoring subpixel fringes.
    background = np.median(rgb[0], axis=0).astype(np.int16)
    mask = np.max(np.abs(rgb.astype(np.int16) - background), axis=2) > 24
    top, bottom = np.flatnonzero(mask.sum(axis=1) >= 5)[[0, -1]]
    if reference:
        scale, floor = (bottom - top + 1) / HEIGHT, bottom + .5
    else:
        scale, floor = 1., 1694.5
        if abs(bottom + .5 - floor) > 2 or abs(top - .5 - floor + HEIGHT) > 2:
            raise ValueError(f'Unexpected render framing at {path}')

    # Keep the two widest runs to avoid counting hands in the thigh rows.
    # A side image shows the outer envelope of both overlapping legs.
    count = 1 if view == 'side' else 2
    rows = np.arange(int(floor - scale * 83), int(floor - scale * 686), -1)
    edges = []
    for row in rows:
        spans = np.flatnonzero(np.diff(np.r_[False, mask[row], False])).reshape(-1, 2)
        widths = np.ptp(spans, axis=1)
        pick = np.sort(widths.argsort()[-count:])
        if len(pick) < count or widths[pick].min() < 35 * scale:
            raise ValueError(f'Incomplete leg outline at {path}, row {row}')
        edges.append(spans[pick].ravel() - .5)
    heights = (floor - rows) / scale
    curves = [np.interp(Y, heights, column / scale) for column in np.array(edges).T]
    curves = gaussian_filter1d(np.array(curves), 4., axis=1)
    return rgb, scale, floor, curves


def width(curves):
    return curves[1::2] - curves[::2]


def summarize(curves, reference):
    legs = width(curves)
    profile = legs.mean(axis=0)

    def extremum(low, high, maximum):
        idx = np.flatnonzero((Y >= low) & (Y <= high))
        return idx[(np.argmax if maximum else np.argmin)(profile[idx])]

    peak = extremum(200, 389, True)
    pinch = extremum(390, 470, False)
    taper = profile[(Y >= 150) & (Y <= Y[peak])]
    result = {
        'width_mm': {int(h): float(profile[h-Y[0]]) for h in LANDMARKS},
        'peak_mm': {'height': int(Y[peak]), 'width': float(profile[peak])},
        'pinch_mm': {'height': int(Y[pinch]), 'width': float(profile[pinch])},
        'pinch_below_peak_pct': float(100 * (1 - profile[pinch] / profile[peak])),
        'peak_pct_ankle_to_knee': float(100 * (Y[peak] - 68.15) / (453.7 - 68.15)),
        'calf_taper_mm': float(taper[-1] - taper[0]),
        'taper_reversal_mm': float(np.maximum(-np.diff(taper), 0).sum()),
        'thigh_taper_650_to_500_mm': float(profile[650-Y[0]] - profile[500-Y[0]])
    }
    # A left-facing side view has the anterior contour at smaller x. Positive
    # values lie forward of the chord from 400 to 500 mm above the sole.
    if len(curves) == 2:
        band = (Y >= 400) & (Y <= 500)
        front = curves[0, band]
        prominence = np.linspace(front[0], front[-1], len(front)) - front
        result['anterior_knee_mm'] = {
            'at_454': float(prominence[454 - 400]),
            'peak': float(prominence.max()),
            'height': int(Y[band][prominence.argmax()])
        }
    if reference is not None:
        # Mean absolute projected width error per leg, plus the actual
        # horizontal distance of each edge from its registered AI outline.
        w_error = np.abs(legs - width(reference))
        edge_error = np.abs(curves - reference)
        for name, err in [('width_mae_mm', w_error), ('edge_mae_mm', edge_error)]:
            result[name] = {
                label: float(err[:, (Y >= a) & (Y < b)].mean())
                for label, (a, b) in {'overall': (140, 650), **BANDS}.items()
            }
    return result


def measure(view, refs, before, after):
    photo, scale, floor, ai = sample(refs / f'ai-{view}.png', view, True)
    old, new = [sample(folder / f'{view}.png', view)[3] for folder in (before, after)]
    # One x translation determined only from #2230's distal shins.
    # A common shift preserves stance width and differences in leg angle.
    fixed = (Y >= 125) & (Y <= 150)
    shift = float((ai[:, fixed] - old[:, fixed]).mean())
    old += shift
    new += shift
    record = {
        'ai_px_per_mm': float(scale), 'ai_floor_px': float(floor),
        'model_shift_mm': shift, 'reference': summarize(ai, None),
        'before': summarize(old, ai), 'after': summarize(new, ai)
    }
    return photo, scale, floor, (ai, old, new), record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('refs', 'before', 'after', 'output'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--numbers-only', action='store_true')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    report = {}
    for view in VIEWS:
        data = measure(view, args.refs, args.before, args.after)
        report[view] = record = data[-1]
        for name in ('reference', 'before', 'after'):
            item = record[name]
            print(view, name, 'peak/pinch widths',
                  *(round(item[k]['width'], 1) for k in ('peak_mm', 'pinch_mm')),
                  'mm, peak height', item['peak_mm']['height'], 'mm',
                  'width MAE', round(item.get('width_mae_mm', {}).get('overall', 0), 2))
        if not args.numbers_only:
            from leg_plot import draw
            draw(view, Y, *data, args.output / f'legs-{view}.jpg')
    (args.output / 'legs.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
