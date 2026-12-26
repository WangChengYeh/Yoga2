"""Compare projected contours at fixed cameras, before registering to the AI portraits."""

from pathlib import Path
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scipy.spatial import cKDTree
from compare_views import MM, VIEWS, outline, read


def check(before, after):
    cv2.setNumThreads(1)
    for tag, views in VIEWS.items():
        for angle, name in views.items():
            paths = [root / (name + '.png') for root in (before, after)]
            a, b = [outline(read(str(p))) for p in paths]
            # The intensity-based detector can move by a fraction of a pixel
            # at the silhouette even for the same geometry.
            distance = np.r_[cKDTree(a).query(b)[0], cKDTree(b).query(a)[0]]
            print(f'{name} mean {distance.mean() / MM:.5f} mm, max {distance.max() / MM:.5f} mm')
            if tag == 'front':
                depth = f'depth-{angle}.png'
                if (before / depth).read_bytes() != (after / depth).read_bytes():
                    raise ValueError(f'Different jaw depth in {depth}')


if __name__ == '__main__':
    check(*map(Path, sys.argv[1:]))
