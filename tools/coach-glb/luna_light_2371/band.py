"""Measure the pale band in the fixed low.mjs cheek crops."""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def band(path, flip, x0, x1, y0, y1):
    im = np.asarray(Image.open(path).convert('RGB'))
    if im.shape[:2] != (830, 640):
        raise ValueError(f'Expected the low.mjs camera. Got {im.shape}')
    if flip:
        im = im[:, ::-1]
    lightness = gaussian_filter(im @ [0.2126, 0.7152, 0.0722], sigma=(1.8, 2.0))
    return lightness[y0 + 3 : y1 + 3, x0:x1] - lightness[y0 - 3 : y1 - 3, x0:x1]


# Reflections use x' = 639 - x. Keep the lip corners, nose and
# silhouette out of these windows. Compute on the original PNGs.
REGIONS = [
    ('right', False, 155, 225, 435, 490),
    ('left', True, 155, 225, 435, 490),
    ('front', False, 140, 201, 460, 517),
    ('front', True, 140, 201, 460, 517),
]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folders', type=Path, nargs='+')
    parser.add_argument('--speech', action='store_true', help='also read low.mjs --speech frames')
    args = parser.parse_args()
    for folder in args.folders:
        for prefix in ['', 'opening-', 'speech-', 'pause-'] if args.speech else ['']:
            print(folder, prefix or 'rest')
            for side, flip, *bounds in REGIONS:
                if prefix and side == 'front':
                    continue  # The open mouth can enter the frontal measurement windows.
                path = folder / (prefix + side + '.png')
                delta = abs(band(path, flip, *bounds))
                label = side + (' (flipped)' if flip else '')
                print(
                    f'{label}: mean {delta.mean():.3f}, p90 {np.percentile(delta, 90):.3f}, '
                    f'max {delta.max():.3f}'
                )
