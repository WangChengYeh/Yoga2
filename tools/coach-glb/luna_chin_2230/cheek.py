"""Blend the skin at the sides of Mei's lip sheet and on the cheek below it."""
import numpy as np


def cheek(g, blocks):
    from luna_mei_2179.model import patch_jpeg
    rgb = np.array(g.image(1))
    if rgb.shape != (4096, 4096, 3):
        raise ValueError('Expected the 4096 px Head atlas')

    def fade(a, b, value):
        t = np.clip((value-a)/(b-a), 0., 1.)
        return t*t*(3-2*t)

    # Use the lateral ends of the 101-column lip sheet on the Head atlas.
    # Feather out before the actual lips. Widen the blend below each corner.
    v, u = np.mgrid[:328, :888]
    side = np.minimum(u, 888-u)
    width = 106 + 103*fade(93, 210, v)
    band = fade(38, 66, side) * fade(width, .66*width+16, side)
    band *= fade(6, 24, v)
    # Residual RGB at the exposed rows, comparing with the underlying skin
    # in the closed pose and preview smile. Keep the existing skin grain.
    rows = [24, 40, 54, 66, 80, 110, 146, 180, 210, 234, 255]
    cast = [[-1, -1, -1], [0, 0, 0], [1, 1, 1], [2, 2, 3], [2, 2, 3], [3, 2, 3],
            [2, 3, 2], [2, 3, 2], [1, 3, 2], [0, 1, 1], [0, 0, 0]]
    change = np.stack([np.interp(v, rows, c) for c in np.transpose(cast)], axis=-1)
    area = rgb[:328, :888]
    # At full opening the contracted outer edge meets the cheek closer
    # to the centre of the lip sheet. Match the neighbouring skin there
    # too, without touching lip pigment or the centre of the smile.
    exposed = np.exp(-((side - 164 - .39*(v - 210))/32)**2 - ((v - 209)/36)**2)
    pigment = area[..., 0].astype(float) - area[..., 1]
    exposed *= fade(62, 45, pigment)
    area[:] = np.rint(area + exposed[..., None]*[.9, 4.5, 4.4]).clip(0, 255).astype(np.uint8)
    area[:] = np.rint(area + change*band[..., None]).clip(0, 255).astype(np.uint8)

    # At mouthClosed=.21 the cheek shows through beneath both corners.
    # These three UV islands meet at |x - 2.946| ~ 28 mm, y ~ 1415 mm.
    # Axes follow the original UV unwrap so the lift crosses its split.
    islands = [(1815, 786, .156, .987, 1.), (203, 2515, -.495, .869, 1.),
               (2741, 2714, 0., -1., .72)]
    for x, y, ux, uy, strength in islands:
        i, j = (x//8)*8-80, (y//8)*8-80
        dy, dx = np.mgrid[j:j+160, i:i+160] - np.array([y, x])[:, None, None]
        along = dx*ux + dy*uy
        across = dx*uy - dy*ux
        w = fade(1., .28, np.hypot(along/65, across/28))*strength
        patch = rgb[j:j+160, i:i+160]
        # Protect every JPEG block touching the pink lip pigment.
        red = patch[:, :, 0].astype(int) - patch[:, :, 1]
        guard = red.reshape(20, 8, 20, 8).max(axis=(1, 3)) >= 62
        w[guard.repeat(8, 0).repeat(8, 1)] = 0
        tint = patch + w[..., None]*[-.7, 4.8, 5.1]
        patch[:] = np.rint(tint).clip(0, 255).astype(np.uint8)
    view = g.j['images'][1]['bufferView']
    g.views[view] = patch_jpeg(g.views[view], rgb, blocks)
