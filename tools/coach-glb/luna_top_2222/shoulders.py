"""Trace the back armholes on the skin, continuously across the UV seams."""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import binary_dilation
from scipy.spatial import cKDTree


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0., 1.)
    return t * t * (3 - 2 * t)


def shoulders(original, used, coords):
    pixel, x, y, z = coords.T
    row, col = np.unravel_index(pixel.astype(int), used.shape)
    # Follow the surface from the narrowest back section over the shoulder.
    # View height alone would fold back on itself at the top.
    u = abs(x - 1.1)
    along = y - 1300 + .79 * np.maximum(z + 92, 0)
    path = CubicSpline(
        [-84, -65, -45, -27, -15, 0, 12, 25, 39, 52, 65, 80],
        [51.5, 53, 58.3, 65.4, 72.8, 84.6, 92.4, 98.1, 101.0, 101.1, 100.9, 105.0])
    margin = path(along) - u
    w = smooth(-82, -48, along) * smooth(5, -5, z) * smooth(23, 15, abs(margin))
    w *= smooth(1160, 1190, y)
    pos = coords[:, 1:4]
    rgb = original[row, col].astype(float)
    r, g, b = rgb.T
    edit = w > 0
    def pick(mask):
        groups = cKDTree(pos[mask]).query(pos[edit], k=32)[1]
        return np.mean(rgb[mask][groups], axis=1)
    shirt = pick((r > 190) & (r < 207) & (b - r > 23) & (margin > 4))
    skin = pick((r - b > 54) & (abs(g - 173) < 9) & (abs(b - 151) < 10) & (margin < -5))
    cloth = smooth(-1.1, 1.1, margin[edit, None])
    color = skin + cloth * (shirt - skin)
    out = original.copy()
    out[row[edit], col[edit]] = np.rint(rgb[edit] + (color - rgb[edit]) * w[edit,None])
    mask = np.zeros(used.shape, bool)
    mask[row[edit], col[edit]] = True
    j, i = np.nonzero(binary_dilation(mask, iterations=5) & ~used.astype(bool))
    nearest = cKDTree(np.c_[row,col]).query(np.c_[j,i])[1]
    keep = edit[nearest]
    out[j[keep],i[keep]] = out[row[nearest[keep]], col[nearest[keep]]]
    return out
