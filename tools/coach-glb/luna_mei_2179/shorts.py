"""Repaint the skin/cloth transition on each cuff of the #2207 Body atlas."""
import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter


# The y≈688 mm rings on the two thighs cross four charts each.
# Include the margin the bilinear sampler sees along each UV seam.
_CHARTS = [(306, 573, 2660, 2730), (644, 904, 2590, 2720),
           (1352, 1607, 2510, 2620), (2411, 2626, 2850, 2920),
           (2705, 3003, 2760, 2920), (3134, 3405, 2660, 2740),
           (3543, 3760, 2060, 2200), (3470, 3766, 3540, 3700)]

def shorts(rgb):
    out = rgb.copy()
    for x0, x1, y0, y1 in _CHARTS:
        patch = rgb[y0:y1, x0:x1].astype(float)
        skin = median_filter(patch[..., 0], size=(5, 1)) > 132
        h = len(skin) - skin[::-1].argmax(0)
        x = np.arange(len(h))
        edge = gaussian_filter1d(h.astype(float), 3.5)
        # Sample locally, outside the old discoloured fringe.
        def sample(off):
            return gaussian_filter1d(patch[h+off, x], 2.5, axis=0)
        tone = sample(-8)
        fabric = sample(7)
        ypos = np.arange(patch.shape[0])[:,None] + .5
        dist = (edge-ypos)/np.hypot(1., np.gradient(edge))
        t = np.clip(.5 + (dist-.09) / 1.12, 0., 1.)[...,None]
        a = t*t*(3-2*t)
        new = a*tone + (1-a)*fabric
        w = np.clip((6-np.abs(dist))/2, 0., 1.)[...,None]
        out[y0:y1, x0:x1] = np.rint(w*new + (1-w)*patch).astype('u1')
    return out
