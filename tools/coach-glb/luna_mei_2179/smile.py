"""#2179. Correct Mei's mouth surround and enamel without moving a vertex."""
from io import BytesIO

import numpy as np
from PIL import Image

from weld_seam import read, write_dense


def ramp(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def corner_weights(g, part, index):
    """Feather both sides of the overlap between the cheek and the lip sheet."""
    if index == 15:
        # Each of the 30 visible rows runs across the face, from one cheek to
        # the other. The lining after row 29 and the lip centres get zero.
        count = g.j['accessors'][part['attributes']['POSITION']]['count']
        row, col = divmod(np.arange(count), 101)
        edge = np.minimum(col, 100 - col)
        side = ramp(12, 4, edge) * ramp(22, 10, row)
        below = .48 * ramp(21, 12, edge) * ramp(10, 15, row) * ramp(24, 15, row)
        seam = ramp(16, 23, row) * ramp(28, 24, row) * ramp(34, 22, edge)
        return np.maximum(side, below), seam

    # The folded lip patch only exposes its skin when the lips meet. Sample
    # that layer closed and the face at the 0.21 preview smile, in mm.
    rest = read(g, part['attributes']['POSITION']).astype(float)
    delta = read(g, part['targets'][1]['POSITION'])
    x, y, z = (rest * 1000 + delta * (1000 if index == 20 else 210)).T
    u = abs(x - 2.94)
    front = ramp(49, 61, z)
    if index == 20:
        mask = (ramp(20, 32, u) * ramp(52, 38, u) * ramp(1410, 1429, y)
                * ramp(1455, 1435, y) * front)
        return mask, np.zeros_like(x)
    mask = (ramp(20, 37, u) * ramp(54, 43, u) * ramp(1416, 1437, y)
            * ramp(1458, 1444, y) * front)
    seam = (-.68 * ramp(9, 22, u) * ramp(50, 35, u) * ramp(1405, 1416, y)
            * ramp(1425, 1418, y) * front)
    return mask, seam


def smile(g, patch):
    """Apply to the original #2207 GLB once, before compact packing."""
    parts = g.j['meshes'][0]['primitives'] + [patch]
    names = [g.j['materials'][parts[i]['material']]['name'] for i in (1, 15, 16, 20)]
    if names != ['Head', 'Head', 'TeethPhoto', 'LipPatch']:
        raise ValueError('Expected the Mei face, lips, crowns and folded patch')

    for i in (1, 15, 20):
        corner, seam = corner_weights(g, parts[i], i)
        key = parts[i]['attributes']['COLOR_0']
        color = read(g, key).copy()
        scale = 255 if color.dtype == np.uint8 else 1
        rgb = color[:, :3].astype(float) / scale
        # Correct local yellow-green and split the remaining difference
        # across the two overlaid surfaces. Preserve grain and alpha.
        rgb *= (1 + corner[:, None] * [.017, -.051, .049]
                + seam[:, None] * [-.004, -.036, -.034])
        rgb = np.clip(rgb, 0, 1)
        color[:, :3] = np.rint(rgb * 255) if scale == 255 else rgb
        write_dense(g, key, color)

    # The eight crowns sample a small enamel swatch in TeethPhoto. Gently
    # neutralize its warmth so the brightest highlights retain detail when
    # the linear vertex multipliers reach 1. The PNG alpha never changes.
    view = next(im['bufferView'] for im in g.j['images'] if im['name'] == 'TeethPhoto')
    atlas = np.array(Image.open(BytesIO(g.views[view])))
    if atlas.shape != (388, 290, 4):
        raise ValueError('Unexpected enamel atlas')
    y, x = np.indices(atlas.shape[:2])
    mask = ramp(57, 68, x) * ramp(91, 80, x) * ramp(205, 213, y) * ramp(252, 240, y)
    tint = atlas[:, :, :3] + mask[:, :, None] * [6, 18, 23]
    atlas[:, :, :3] = np.rint(tint).clip(0, 255).astype('u1')
    output = BytesIO()
    Image.fromarray(atlas).save(output, format='PNG', compress_level=9)
    g.views[view] = output.getvalue()

    key = parts[16]['attributes']['COLOR_0']
    enamel = read(g, key).astype(float)
    # Preserve the highlights, and lift the sides of the smile slightly.
    enamel *= (1 + .072 * ramp(.85, .24, enamel[:, 0]))[:, None] * [1, 1.201, 1.377]
    write_dense(g, key, np.clip(enamel, 0, 1))
