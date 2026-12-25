"""Refine Luna’s lower face, neck, crown, bun and hair on the #2222 model."""
import argparse
from pathlib import Path
from hashlib import sha256
import sys

import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_mei_2179"))
sys.path.insert(1, str(Path(__file__).resolve().parents[1]))
from glb_edit import Glb
from weld_seam import read, write_dense
from luna_willow.compact import save_compact
from lower import lower_face
from angle import angle, fillet, taper
from lip_rims import seat_rims
from cheek import cheek
from complexion import complexion
from flex import jaw_open
from crown import crown
from strands import strands
from jaw_normals import ramp, jaw_normals

BASE = '5ab123154695d9107ee82234fadb079c37b7102ee781db2636cea69b7114f6a7'


def displace(points):
    x, y, z = points.T
    u = abs(x - 2.946)
    # Taper the lower cheek close to the angle. Preserve the lip line and
    # its transition to the smile in the diagonal views.
    cheek = ramp(1387, 1419, y) * ramp(1475, 1420, y) * ramp(-26, 18, z)
    dx = -np.sign(x-2.946) * 5.7 * ramp(37, 60, u) * cheek * ramp(51, 27, z)
    # Lift under the chin, moving progressively less towards the front.
    jaw = ramp(1365, 1386, y) * ramp(1416+.25*u,1392+.25*u,y) * ramp(8, 38, z)
    dy = jaw * (0.4 + 3.8*ramp(63, 37, z) + 1.05*ramp(10, 36, u)*ramp(68, 43, z))
    dx -= np.sign(x-2.946) * 1.8 * ramp(0, 35, u) * jaw * ramp(69, 37, z)
    dz = jaw * (0.1 * ramp(52, 68, z) - 1.05 * ramp(6, 32, u) * ramp(69, 37, z))
    dy += 2.1 * np.exp(-((z-48)/16)**2 - ((y-1386)/13)**2 - (u/25)**2)
    # Soften the transition to the throat while retaining the collar.
    neck = ramp(1310, 1323, y) * ramp(64, 12, z) * ramp(64, 28, u) * ramp(1415, 1386, y)
    dx -= (x-2.946) * .128 * neck
    dz += (14.0 - 3 * ramp(0, -65, z)) * neck
    dz -= 3.3 * ramp(8, 21, u) * np.exp(-((y - 1389)/12)**2 - ((z - 10)/17)**2)
    return np.column_stack((dx, dy, dz))


def build_field():
    # Smooth in space so vertices on either side of a UV split and the different
    # meshes across the smile see the same displacement. Leave the lip edge fixed.
    from scipy.ndimage import gaussian_filter, map_coordinates
    origin = np.array([-88., 1300., -132.])
    atlas = np.mgrid[-88:89:3, 1300:1510:3, -132:106:3]
    warp = displace(atlas.reshape(3, -1).T).reshape(*atlas.shape[1:], 3)
    warp = gaussian_filter(warp, (1.8, 1.52, 1.7, 0), mode='nearest')
    def field(points):
        index = (points - origin).T / 3
        values = np.array([map_coordinates(layer, index, order=1)
                           for layer in warp.transpose(3, 0, 1, 2)]).T
        x, y, z = points.T
        lock = ramp(1413, 1424, y) * ramp(42, 25, abs(x-2.946)) * ramp(50, 65, z)
        # The front and back of the throat can ease in lower than the straps.
        centre = np.maximum(ramp(39, 19, abs(x - 2.946)), ramp(-25, -55, z))
        below = 1356 - 31 * centre
        result = values * ((1 - lock) * ramp(below, 1381, y) * ramp(1489, 1470, y))[:, None]
        # Tuck back the projection of the smile, keeping both corners anchored.
        u = abs(x - 2.946)
        lip = ramp(60, 78, z) * ramp(24, 10, u) * ramp(1418, 1433, y) * ramp(1452, 1439, y)
        tip = np.exp(-((y - 1404)/10)**2 - (u/14)**2) * ramp(52, 73, z)
        result[:, 2] += 0.02 * tip - 1.18 * lip
        chin = ramp(47, 68, z) * ramp(27, 12, u) * ramp(1423, 1416, y) * ramp(1387, 1399, y)
        result[:, 2] += .44 * chin
        result[:, 1] -= .65 * tip + .90 * chin
        return result
    return field


def build(source, output, blocks):
    if sha256(source.read_bytes()).hexdigest() != BASE:
        raise ValueError('Expected the #2222 Luna GLB')
    field = build_field()
    g = Glb(source)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected LipPatch last')
    scalp = g.acc(parts[1]["attributes"]["POSITION"]).astype(float) * 1000
    for part in [parts[i] for i in (0, 1, 7, 8, 9, 15, 16)] + [patch]:
        key = part['attributes']['POSITION']
        original = read(g, key).copy()
        closed = original.astype(float) + read(g, part['targets'][1]['POSITION'])
        move = field(closed * 1000)
        # Move the two lower lip sheets with the skin so their corners stay tucked in when closed.
        # Keep the inside of the mouth clear of this second warp.
        if part is parts[0] or part is parts[1] or part is parts[15] or part is patch:
            move += lower_face(closed * 1000 + move)
            move += angle(closed * 1000 + move)
            if part is parts[0] or part is parts[1]:
                move += fillet(closed * 1000 + move)
            move += taper(closed * 1000 + move)
        if part is parts[8] or part is parts[9]:
            x, y, z = closed.T * 1000
            if part is parts[9]:
                # Support the tongue root as the throat narrows. Preserve its
                # original opening delta even at full articulation.
                move[:, 2] += .25 * ramp(10, -30, z) * (9. - move[:, 2])
            inside = ramp(1421, 1407, y)
            move[:, 0] -= (x - 2.946) * .20 * inside
            move[:, 1] += 5.2 * inside
        if part is patch:
            key = part['targets'][1]['POSITION']
            original = read(g, key)
        result = original.copy()
        result += move / 1000
        if part is parts[16]:
            # The tooth photograph folds away when closed. Coincident points
            # on its hidden side must receive identical rounded displacements.
            _, first, group = np.unique(closed.round(6), axis=0,
                                        return_index=True, return_inverse=True)
            result = original + (result - original)[first][group.ravel()]
        write_dense(g, key, result)
        print('vertices', np.any(original != result, axis=1).sum(), 'mm', move.min(0), move.max(0))
    print('normals', jaw_normals(g))
    crown(g)
    strands(g, blocks, scalp)
    parts.append(patch)
    seat_rims(g)
    cheek(g, blocks)
    complexion(g, blocks)
    jaw_open(g)
    save_compact(g, output)
    print(sha256(output.read_bytes()).hexdigest(), output.stat().st_size)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('output', type=Path)
    ap.add_argument('blocks', type=Path)
    args = ap.parse_args()
    build(args.source, args.output, args.blocks)
