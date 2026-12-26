"""Give Luna's lower cheeks more width and show less enamel in her smile.

    git show f0763923:public/models/luna-v2.glb > /tmp/luna-0.20.92.glb
    python3 tools/coach-glb/luna_jaw_smile.py /tmp/luna-0.20.92.glb /tmp/luna.glb

Run with NumPy and SciPy. Sculpt coordinates are in millimetres.
"""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np

from luna_willow.compact import save_compact
from weld_seam import Glb, read, weld, write_dense, write_sparse

SOURCE = 'cf23da6d4c6bf59b73b87ac77daa1b27a15a735d517d072cb16c178a0807bc9f'


def fade(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def cheeks(points):
    # The head is centred 3 mm to the right of the model origin. Give
    # both sides the same roll-off, behind the smile and below the eyes.
    x, y, z = points.T
    r = np.abs(x - 3)
    side = (fade(1423, 1441, y) * fade(1466, 1441, y)
            * fade(39, 56, r) * fade(0, 29, z) * fade(65, 46, z))
    return np.sign(x - 3) * 0.85 * side


def round_chin(points):
    # Carry the extra width into the bottom arc. Blend back into the
    # underside so this does not push the three-quarter profile forward.
    x, y, z = points.T
    r = np.abs(x - 3)
    chin = (fade(1378, 1389, y) * fade(1416, 1395, y)
            * fade(30, 6, r) * fade(41, 57, z) * fade(82, 70, z))
    shift = np.zeros_like(points)
    shift[:, 0] = np.sign(x - 3) * 1.55 * chin * fade(0, 12, r)
    shift[:, 1] = chin * (0.60 - 1.38 * fade(52, 67, z))
    shift[:, 2] = -2.05 * chin * fade(0, 12, r) * fade(76, 63, z)
    return shift


def smile(points, teeth=False):
    x, y, z = points.T
    r = np.abs(x - 3)
    # Measure height from a curved smile line. Keep the lip surface and
    # visible dental arch in the same field, including at the canines.
    h = y - (1432 + 0.009 * r**2)
    weight = fade(52, 70, z) * fade(49, 34, r) * fade(17, 7, np.abs(h))
    cover = fade(54, 69, z) * fade(39, 27, r) * fade(12, 5, np.abs(h))
    shift = np.zeros_like(points)
    shift[:, 0] = -(0.12 - 0.07 * fade(22, 32, r)) * (x - 3) * weight
    shift[:, 1] = -(0.175 + 0.225 * fade(10, 24, r)) * h * cover - 1.25 * weight
    # Keep the lower lip in front of the teeth in profile.
    center = fade(24, 11, r) * fade(66, 77, z)
    lower = fade(-17, -10, h) * fade(0, -6, h)
    upper = fade(-9, 0, h) * fade(17, 9, h)
    shift[:, 2] = center * (1.15 * lower - 0.83 * upper)
    # Slightly shorten the exposed incisal edge without closing the
    # lower lip further. A syllable still needs the full opening.
    if teeth:
        shift[:, 1] += 0.125 * np.maximum(5 - h, 0) * fade(24, 13, r)
    return shift


def speech_adjustment(points, lip):
    # Restore width as the jaw opens. Give the lower lip extra travel
    # instead of pulling the upper face upwards with mouthOpen.
    x, y, z = points.T
    correction = -0.60 * lip
    correction[:, 1] = (-1.04 * fade(1437, 1429, y) * fade(1410, 1423, y)
                        * fade(66, 77, z) * fade(21, 10, np.abs(x - 3)))
    return correction * fade(1446, 1443, y)[:, None]


def write_target(glb, index, delta):
    writer = write_sparse if 'sparse' in glb.j['accessors'][index] else write_dense
    writer(glb, index, delta.astype(np.float32))


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected the v0.20.92 Luna (cf23da6d).')
    glb = Glb(source)
    mesh = glb.j['meshes'][0]
    opened = mesh['extras']['targetNames'].index('mouthOpen')
    closed = mesh['extras']['targetNames'].index('mouthClosed')
    # On this pinned mesh, Body and Head share the jaw. The lower face
    # and the visible dental arch are separate, dense primitives.
    for i in (0, 1, 15, 16):
        part = mesh['primitives'][i]
        pos = part['attributes']['POSITION']
        idx = part['targets'][closed]['POSITION']
        base = read(glb, pos).astype(float)
        move = read(glb, idx).astype(float)
        points = base * 1000
        lip = smile(points, i == 16)
        change = round_chin(points) + lip
        change[:, 0] += cheeks(points)
        rest = (base + change / 1000).astype(np.float32)

        # At full closure only the outer cheek changes. Subtract the
        # actual rounded rest displacement to keep the lips, teeth and
        # low-angle chin on the original closed surface.
        target = cheeks((base + move) * 1000) * fade(35, 46, abs(points[:, 0] - 3))
        delta = move + (base - rest)
        delta[:, 0] += target / 1000
        write_dense(glb, pos, rest)
        write_target(glb, idx, delta)
        if i != 0:
            op = part['targets'][opened]['POSITION']
            speech = read(glb, op).astype(float)
            speech += speech_adjustment(points, lip) / 1000
            write_target(glb, op, speech)

        moved = np.count_nonzero(np.any(rest != base, axis=1))
        peak = np.linalg.norm(change, axis=1).max()
        print(f'primitive {i}: {moved} vertices, peak {peak:.3f} mm')
    if weld(glb) != (229, 0.0):
        raise ValueError('Unexpected jaw seam')
    save_compact(glb, output)
    print(sha256(output.read_bytes()).hexdigest(), output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
