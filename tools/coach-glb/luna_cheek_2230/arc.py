"""Measure frontal lower-cheek bow for #2230. Run arc.py before.glb after.glb.

At each height measure the horizontal distance out from the chord joining
the two endpoints on that side. A positive midpoint bows out. The minimum
over the interior also reveals a local dent away from the midpoint.
This bind-space diagnostic supplements the normal render and pose checks.
"""
import argparse
from pathlib import Path
import sys

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d

TOOLS = Path(__file__).resolve().parents[1]
REFS = TOOLS / 'luna_chin_2230'
sys.path[:0] = [str(TOOLS), str(REFS)]
from measure import OFFSET, PX_PER_MM, registration, transform
from weld_seam import Glb, prim, read

# Fixed 1 mm slices below the earlobe down to the jaw/neck transition.
HEIGHTS = np.arange(1448, 1419, -1)


def reference():
    """Use the existing eye/nose registration. Exclude stray hairs on teal."""
    im = cv2.imread(str(REFS / 'ai-front.png'))
    if im is None:
        raise FileNotFoundError(REFS / 'ai-front.png')
    skin = (im[:, :, 2] >= im[:, :, 1]).astype(np.uint8)
    skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    y, x = np.nonzero(skin)
    u, v = transform(np.column_stack((x, y)), registration('front')).T
    # full-head.mjs has its top at 1816 2/3 mm and 3 px/mm. Registration
    # returns coordinates in the smaller render_views frame.
    # Include three extra rows at either end for the smoothing kernel.
    heights = np.arange(HEIGHTS[0] + 3, HEIGHTS[-1] - 4, -1)
    rows = 5450 - OFFSET[1] - heights * PX_PER_MM
    sides = []
    for row in rows:
        band = u[np.abs(v - row) < 1.4]
        sides.append([-band.min(), band.max()])
    # Smooth only the pixel quantisation of the reference, never the GLBs.
    return gaussian_filter1d(np.array(sides) / PX_PER_MM, .8, axis=0)[3:-3]


def edges(g, name, closed):
    part = prim(g, name)
    index = g.j['meshes'][0]['extras']['targetNames'].index('mouthClosed')
    p = read(g, part['attributes']['POSITION']).astype(float)
    p += closed * read(g, part['targets'][index]['POSITION']).astype(float)
    p *= 1000
    faces = read(g, part['indices']).reshape(-1, 3)
    y = p[faces, 1]
    faces = faces[(y.min(1) <= HEIGHTS.max()) & (y.max(1) > HEIGHTS.min())]
    return p[faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)]


def profile(g, closed):
    """Intersect triangle edges with each plane, including the neck."""
    segments = np.concatenate([edges(g, name, closed) for name in ('Head', 'Body')])
    a, b = segments.transpose(1, 0, 2)
    sides = []
    for h in HEIGHTS:
        hit = (a[:, 1] > h) != (b[:, 1] > h)
        start = a[hit]
        step = b[hit] - start
        x = start[:, 0] + (h - start[:, 1]) * step[:, 0] / step[:, 1]
        sides.append([-x.min(), x.max()])
    return np.array(sides)


def report(label, sides):
    bow = sides - np.linspace(sides[0], sides[-1], len(sides))
    mid = bow[len(bow) // 2]
    low = bow[1:-1].min(axis=0)
    print(f'{label:14} {mid[0]:+7.3f} {mid[1]:+7.3f} {mid.mean():+7.3f}'
          f' {low[0]:+7.3f} {low[1]:+7.3f}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    print('Bow (mm)         mid L   mid R    mean   min L   min R')
    report('AI smile', reference())
    for label, path in [('before', args.before), ('after', args.after)]:
        model = Glb(path)
        report(label + ' smile', profile(model, .21))
        report(label + ' idle', profile(model, 1.))
