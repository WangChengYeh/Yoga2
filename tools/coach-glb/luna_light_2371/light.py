"""Even out the light band outside Luna's mouth without moving any vertex."""

from pathlib import Path
import sys
from hashlib import sha256

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix, diags
from scipy.sparse.linalg import spsolve

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'luna_cheek_2230'))
from finish import Glb, read, write_dense, save_compact, ramp
from weld_seam import weld

SOURCE = 'c4e761cb27cf9e3670861bbc58498c22871b95c5b4f790dac02b594730eccd09'


def skin(model, part):
    attr = part['attributes']
    xyz = read(model, attr['POSITION']).astype(float)
    # In the app mouthClosed=1 at rest. Sample that surface, including
    # the separate piece of skin that moves with the mouth.
    xyz += read(model, part['targets'][1]['POSITION'])
    rgb = read(model, attr['COLOR_0'])
    scale = 255 if rgb.dtype == np.uint8 else 1
    uv = read(model, attr['TEXCOORD_0']).astype(float)
    return np.column_stack((xyz * 1000, uv, rgb[:, :3] / scale))


def mask(p):
    x, y, z = p.T
    # Closed-mouth coordinates in mm. Ease out before the lips, nose,
    # ears, and the underside of the chin.
    u = abs(x - 2.9)
    return (
        ramp(29, 37, u)
        * ramp(63, 54, u)
        * ramp(1413, 1424, y)
        * ramp(1458, 1441, y)
        * ramp(25, 45, z)
        * ramp(72, 63, z)
    )


def samples(model, parts):
    blocks, indices = [], []
    offset = 0
    for part in parts:
        b = skin(model, part)
        blocks.append(b)
        indices.append(read(model, part['indices']).reshape(-1, 3).astype(int) + offset)
        offset += len(b)
    v = np.vstack(blocks)
    t = np.vstack(indices)
    x, y, z = v[t, :3].mean(1).T
    t = t[(abs(x - 2.9) > 26) & (abs(x - 2.9) < 68) & (abs(y - 1434) < 35) & (z > 22) & (z < 76)]
    a, b, c = v[t, :3].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    # Integrate within the triangles. Direct vertex UV samples on the
    # boundary can pick up the neighbour's padding.
    w = np.array([[0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [1 / 3] * 3])
    ids = np.repeat(t, len(w), axis=0)
    weights = np.tile(w, (len(t), 1))
    mat = csr_matrix(
        (weights.ravel(), (np.repeat(np.arange(len(ids)), 3), ids.ravel())), shape=(len(ids), len(v))
    )
    p = mat @ v
    atlas = np.array(model.image(1))
    uv = p[:, 3:5].T[::-1] * atlas.shape[0] - 0.5
    tex = (
        np.column_stack(
            [
                map_coordinates(channel, uv, order=1, output=float)
                for channel in atlas[:, :, :3].transpose(2, 0, 1)
            ]
        )
        / 255
    )
    # The shader multiplies linearized skin color by the interpolated
    # vertex color. Reduce the influence of deep shadows and the lips.
    linear = ((tex + 0.055) / 1.055) ** 2.4 * p[:, 5:]
    value = linear @ [0.2126, 0.7152, 0.0722]
    mass = np.repeat(area, len(w)) / len(w) * ramp(0.23, 0.37, value)
    return v, p[:, :3], mat, value, mass


def balance(model, parts):
    v, xyz, mat, value, mass = samples(model, parts)
    active = np.flatnonzero(mask(v[:, :3]) > 0)
    use = np.flatnonzero((mat[:, active].getnnz(1) > 0) & (mass > 0))
    # Compare each sample with its local skin tone in 3D, even across
    # UV islands. Mass weights compensate for uneven triangle density.
    tree = cKDTree(xyz)
    dist = cKDTree(xyz[use]).sparse_distance_matrix(tree, 16.0, output_type='coo_matrix')
    dist.data = np.exp(-0.5 * (dist.data / 6.4) ** 2) * mass[dist.col]
    avg = dist.tocsr()
    smooth = (avg @ value) / np.maximum(avg @ np.ones(len(value)), 1e-10)
    # Limit outliers and fit a continuous correction, shared by all
    # triangles touching the same vertex.
    target = np.clip(smooth / value[use] - 1, -0.12, 0.12)
    interp = mat[use][:, active]
    integrated = interp.T @ diags(mass[use])
    lhs = integrated @ interp
    # Regularize the fit relative to the local area at each vertex.
    d = spsolve(lhs + diags(0.14 * np.asarray(lhs.sum(1)).ravel() + 1.0e-6), integrated @ target)
    # Use a single gain for R, G and B. Leave alpha alone.
    gain = np.ones(len(v))
    gain[active] += mask(v[active, :3]) * np.clip(d * 1.28, -0.125, 0.125)
    start = 0
    for part in parts:
        key = part['attributes']['COLOR_0']
        old = read(model, key)
        new = old.copy()
        mult = gain[start : start + len(old), None]
        rgb = old[:, :3] * mult
        if old.dtype == np.uint8:
            rgb = np.rint(rgb).clip(0, 255)
        else:
            rgb = np.clip(rgb, 0, 1)
        new[:, :3] = rgb
        print('color', key, np.any(old != new, axis=1).sum(), mult.min(), mult.max())
        write_dense(model, key, new)
        start += len(old)


def main(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected Luna from #2484')
    model = Glb(src)
    parts = model.j['meshes'][0]['primitives']
    patch = parts.pop()
    if model.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected lip patch last')
    balance(model, [parts[1], parts[15]])
    if weld(model) != (229, 0):
        raise ValueError('Unexpected jaw seam')
    parts.append(patch)
    save_compact(model, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
