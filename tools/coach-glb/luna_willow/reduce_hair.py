"""Compact Petal's opaque hair. All remaining samples come from the original mesh."""
import numpy as np


def _compact(g, primitive, faces):
    """Remap every attribute and both morph targets. Keep shared zero arrays shared."""
    used, remap = np.unique(faces, return_inverse=True)
    attrs = set(primitive['attributes'].values())
    targets = {target['POSITION'] for target in primitive['targets']}
    indices = primitive['indices']

    def replace(i, data):
        acc = g.j['accessors'][i]
        view = acc['bufferView']
        assert not (acc.get('byteOffset') or acc.get('sparse') or g.j['bufferViews'][view].get('byteStride'))
        assert len(g.views[view]) == g.acc(i).nbytes
        g.views[view] = data.tobytes()
        acc['count'] = len(data)
        if 'min' in acc or 'max' in acc:
            acc.update(min=data.min(0).tolist(), max=data.max(0).tolist())

    for i in sorted(attrs | targets):
        data = g.acc(i)
        if i in targets:
            # No nonzero speech delta is allowed to disappear.
            assert np.count_nonzero(data) == np.count_nonzero(data[used])
        replace(i, data[used])
    assert len(used) <= 65535
    replace(indices, remap.reshape(-1, 1).astype(g.acc(indices).dtype))


def _strands(g, p):
    # luna_mira/build.py hair_strands and luna_aurora/topknot.py place the
    # original hair inside the newer scalp. Keep complete strands crossing
    # the surface (three near the knot), plus all lashes.
    assert p['attributes']['POSITION'] == 81 and len(g.acc(81)) == 11910
    keep = np.zeros(11910, bool)
    keep[:126*54].reshape(126, 54)[[37, 39, 47]] = True
    keep[11028:] = True
    faces = g.acc(p['indices']).reshape(-1, 3)
    assert not np.any(keep[faces].any(1) != keep[faces].all(1))
    _compact(g, p, faces[keep[faces[:, 0]]])


def _updo(g, p):
    # The nape is the first surface in luna_aurora/topknot.py. Preserve the
    # entire border and each longitudinal fibre. Only remove alternate interior
    # rows where the original profile is nearly linear between neighbours.
    grid = np.arange(71*85).reshape(71, 85)
    attrs = p['attributes']
    position = g.acc(attrs['POSITION'])[grid].astype(float)
    normal = g.acc(attrs['NORMAL'])[grid].astype(float)
    rows = np.arange(20, 52, 2)
    for field, limit in ((position, .00011), (normal, .012)):
        delta = field[rows] - (field[rows-1] + field[rows+1]) * .5
        assert np.linalg.norm(delta, axis=2).max() < limit

    # The knot has 47 rings of 97 samples between two poles. Its first
    # eleven rings are inside the scalp, so keep only rings 1, 6 and 11
    # there. Leave every sample of the visible spiral and its UV wrap.
    count = len(g.acc(attrs['POSITION']))
    assert count == grid.size + 2 + 47*97
    rings = grid.size + 1 + np.arange(47*97).reshape(47, 97)
    mapping = np.arange(count)
    mapping[grid[rows, 1:-1]] = grid[rows-1, 1:-1]
    mapping[rings[1:5]] = rings[0]
    mapping[rings[6:10]] = rings[5]
    # Collapse along the original strips. Keep their winding, corner fans
    # and silhouette while dropping triangles with two coincident indices.
    faces = mapping[g.acc(p['indices']).reshape(-1, 3)]
    valid = (faces != np.roll(faces, 1, axis=1)).all(axis=1)
    _compact(g, p, faces[valid])


def reduce_hair(g):
    ps = g.j['meshes'][0]['primitives']
    _strands(g, ps[10])
    _updo(g, ps[18])
