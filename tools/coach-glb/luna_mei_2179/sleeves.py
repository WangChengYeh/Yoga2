"""Repaint the armhole edges in the posed surface of Luna Mei (#2179)."""
import subprocess
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import binary_dilation
from scipy.spatial import cKDTree


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def opening(points, rest):
    # Three related curves, in mm. Blend the front x(y) into the side z(y)
    # across the turn of the torso. The arm weights differ on the two sides.
    x, y, z = points.T
    left = x > 0
    width = CubicSpline(
        [1280, 1300, 1320, 1340, 1360, 1378, 1392, 1405],
        [172, 169, 161, 149, 134, 120, 114, 119])(y + 2) - 3.8
    width[left] = CubicSpline(
        [1300, 1320, 1330, 1340, 1347, 1352, 1356, 1360, 1364, 1368, 1373, 1378, 1385, 1392, 1405],
        [169, 160.5, 150, 139.1, 130, 123.9, 119.6, 116.7, 115.5, 114.8, 114.1, 113.6, 113.3, 114.3, 119])(y[left])
    depth = CubicSpline(
        [1220, 1240, 1250, 1265, 1280, 1300, 1320, 1340],
        [-77, -31, -12, 8, 25, 50, 61, 68])(y + np.where(left, 0, 5))
    # Give the rest pose a small say where the left arm stretches most.
    u, v = rest.T
    neutral = CubicSpline(
        [1190, 1215, 1230, 1240, 1250, 1260, 1270, 1280, 1290, 1300, 1310],
        [163, 155, 148, 138.7, 129.4, 122.8, 118.1, 114.8, 111, 108, 109])(v)
    mix = .15 * left * smooth(1280, 1264, v) * smooth(1223, 1245, v)
    front = (width - abs(x)) * (1 - mix) + (neutral - abs(u)) * mix
    w = smooth(1285, 1332, y)
    distance = front * w + (z - depth) * (1 - w)
    # Stop before the neckline, racerback and unaffected upper straps.
    zone = smooth(1410, 1390, y) * smooth(1235, 1252, y)
    zone *= smooth(-23, 7, z) * smooth(80, 98, abs(x))
    return distance, zone


def sleeves(rgb, source_glb_path):
    """Return a copy of the decoded Body RGB atlas with local sleeve edits."""
    assert rgb.shape == (3960, 3960, 3) and rgb.dtype == np.uint8
    script = Path(__file__).with_name('sleeve-uv.mjs')
    data = subprocess.check_output(['node', str(script), str(source_glb_path)])
    size = rgb.shape[0] * rgb.shape[1]
    used = np.frombuffer(data, np.uint8, count=size).reshape(rgb.shape[:2])
    coords = np.frombuffer(data, np.float32, offset=size).reshape(-1, 6)
    pixel = coords[:, 0].astype(int)
    row, col = np.unravel_index(pixel, used.shape)
    points = coords[:, 1:4]
    distance, fade = opening(points, coords[:, 4:6])
    original = rgb[row, col].astype(float)
    red, green, blue = original.T
    cloth = blue - red >= -8

    # Keep the old lavender and tan. Sample either side of the old seam
    # in 3D so triangles on different UV islands continue the same colour.
    def gap(mask):
        return cKDTree(points[mask]).query(points, distance_upper_bound=15)[0]

    old = gap(~cloth) - gap(cloth)
    narrow = np.maximum(smooth(13, 4, abs(old)), smooth(20, 10, abs(distance)))
    fade *= smooth(69, 58, abs(distance)) * np.where(old * distance <= 0, 1, narrow)
    changed = fade > 0

    def sample(mask):
        near = cKDTree(points[mask]).query(points[changed], 56)[1]
        return original[mask][near].mean(axis=1)

    top = sample((old > 3.5) & (blue - red > 24) & (abs(red - 200) < 7))
    skin = sample((old < -6) & (red - blue > 48) & (red > 205) & (red < 230)
                  & (abs(green - 173) < 7) & (abs(blue - 151) < 7))
    w = smooth(-1.45, 1.45, distance[changed, None])
    before = original[changed]
    after = before + (top * w + skin * (1 - w) - before) * fade[changed, None]
    result = rgb.copy()
    result[row[changed], col[changed]] = np.rint(after)

    # Bilinear filtering can see past a UV boundary. Extend only into
    # unoccupied padding, and only from a changed point on that island.
    mask = np.zeros_like(used, dtype=bool)
    mask[row[changed], col[changed]] = True
    j, i = np.nonzero(binary_dilation(mask, iterations=5) & (used == 0))
    nearest = cKDTree(np.c_[row, col]).query(np.c_[j, i])[1]
    copy = changed[nearest]
    result[j[copy], i[copy]] = result[row[nearest[copy]], col[nearest[copy]]]
    return result
