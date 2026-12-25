"""Seat the two lateral edges of the lip sheets behind the cheeks."""
import numpy as np

from jaw_normals import ramp
from weld_seam import read, write_dense


def seat_rims(g):
    """Apply after the head build has reattached LipPatch. Work in millimetres."""
    parts = g.j['meshes'][0]['primitives']
    for index, material in [(15, 'Head'), (20, 'LipPatch')]:
        part = parts[index]
        if g.j['materials'][part['material']]['name'] != material:
            raise ValueError(f'Expected {material} at primitive {index}')
        pos = part['attributes']['POSITION']
        close = part['targets'][1]['POSITION']
        x, y, z = (read(g, pos).astype(float) + read(g, close).astype(float)).T * 1000
        # Leave the lip line and both corners in place. At the far edges let
        # the cheek cover the return of the sheet, including in a profile view.
        wing = ramp(28.5, 37, np.abs(x - 2.946)) * ramp(34, 58, z)
        if index == 15:
            # Preserve the join on the lower jaw and both expression deltas.
            key, inset = pos, 2.4 * wing * ramp(1416, 1426, y)
        else:
            # The lip cover folds to a single point while speaking.
            key, inset = close, 2.8 * wing
        out = read(g, key).copy()
        out[:, 2] -= inset / 1000
        write_dense(g, key, out)
