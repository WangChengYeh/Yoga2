"""Check for isolated cloth/skin islands around both thigh hems of #2179."""
from pathlib import Path
import sys
import numpy as np
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb, prim


def ring(p, uv, faces, y, side):
    """Intersect the thigh with a horizontal plane, then trace rays from inside it."""
    heights = p[faces, 1]
    tri = faces[(heights.min(1) <= y) & (heights.max(1) > y) & (side * p[faces, 0].mean(1) > 0)]
    a, b = tri.ravel(), np.roll(tri, -1, axis=1).ravel()
    hit = (p[a, 1] > y) != (p[b, 1] > y)
    a, b = a[hit], b[hit]
    weight = ((y - p[a, 1]) / (p[b, 1] - p[a, 1]))[:, None]

    def endpoints(coords):
        return (coords[a] * (1 - weight) + coords[b] * weight).reshape(-1, 2, coords.shape[1])

    segment = endpoints(p[:, [0, 2]]) - [side * .099, -.018]
    angle = np.arange(680) * (2 * np.pi / 680)
    offset = segment @ np.array([np.cos(angle), -np.sin(angle)])
    forward = segment[:, 0] @ np.array([np.sin(angle), np.cos(angle)])
    hits = (offset[:, 0] * offset[:, 1] <= 0) & (forward > 0)
    if not hits.any(0).all():
        raise ValueError('Uncovered section of thigh')
    i = hits.argmax(0)
    lo, hi = offset[i, :, np.arange(len(angle))].T
    t = (lo / (lo - hi))[:, None]
    tex = endpoints(uv)[i]
    return tex[:, 0] + t * (tex[:, 1] - tex[:, 0])


def skin_weight(rgb):
    # The warm part of src/show-kit/twin.js. Only red-dominant hues can be warm.
    def smooth(t):
        u = np.clip(t, 0., 1.)
        return u * u * (3 - 2 * u)

    hi = rgb.max(-1)
    delta = hi - rgb.min(-1)
    red, green, blue = np.moveaxis(rgb, -1, 0)
    hue = ((green - blue) / np.maximum(delta, 1e-4) / 6) % 1
    return ((hi == red) * smooth(hue / .015) * (1 - smooth((hue - .085) / .02))
            * smooth((delta / hi - .2) / .07))


def check(path):
    model = Glb(path)
    body = prim(model, 'Body')
    tex = np.asarray(model.image(0))
    pos = model.acc(body['attributes']['POSITION'])
    uv = model.acc(body['attributes']['TEXCOORD_0']) * tex.shape[0]
    tri = model.acc(body['indices']).reshape(-1, 3)
    ring_faces = pos[tri, 1]
    tri = tri[(ring_faces.min(1) <= .706) & (ring_faces.max(1) >= .671)]
    samples = [np.vstack([ring(pos, uv, tri, y, side) for side in (-1, 1)])
               for y in np.arange(671, 706, .2) * .001]
    v, u = np.moveaxis(np.array(samples), -1, 0)[::-1] - .5

    def sample(channel):
        s = channel.astype('f') / 255
        linear = np.where(s < .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
        return map_coordinates(linear, [v, u], order=1) ** (1 / 2.2)

    rgb = np.stack([sample(channel) for channel in np.moveaxis(tex, -1, 0)], axis=-1)
    for name, level in [('original red', rgb[..., 0]), ('show twin skin', skin_weight(rgb))]:
        changes = np.count_nonzero(np.diff(level < .5, axis=0), axis=0)
        bad = (changes != 1) | (level[0] < .5) | (level[-1] >= .5)
        print(f'{name} — {np.count_nonzero(bad)} of {len(changes)} radial profiles lack a single transition')


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        print(arg)
        check(arg)
