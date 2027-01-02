"""Round-trip Luna’s complete Petal look between the fitted GLB and the two Cosplay assets.

python3 tools/coach-glb/luna_curve.py coaches/Luna-Petal-Complete.glb
python3 tools/coach-glb/luna_curve.py --export fitted.glb --assets test-results/candidate
"""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import numpy as np

from luna_petal import BASE, SOURCE_SHA, Glb, prim

ASSETS = BASE.parents[1] / 'coaches'


def body(g):
    attrs = prim(g, 'Body')['attributes']
    return [attrs[k] for k in ('POSITION', 'NORMAL')]


def rebuild(folder, dst):
    g = Glb(BASE)
    rows = np.array(json.loads((folder / 'luna-curve.json').read_text()))
    ids = rows[:, 0].astype(int)
    position, normal = body(g)
    if (rows.shape[1] != 7 or not np.isfinite(rows).all() or not np.array_equal(ids, rows[:, 0])
            or ids.min() < 0 or ids.max() >= len(g.acc(position)) or len(np.unique(ids)) != len(ids)):
        raise ValueError('Invalid Body rows')
    if np.linalg.norm(rows[:, 1:4] - g.acc(position)[ids], axis=1).max() > .035:
        raise ValueError('Shape does not fit Luna')
    if not np.allclose(np.linalg.norm(rows[:, 4:], axis=1), 1, atol=1e-5):
        raise ValueError('Invalid Body normals')
    for key, values in [(position, rows[:, 1:4]), (normal, rows[:, 4:])]:
        data = g.acc(key)
        data[ids] = values
        g.set_acc(key, data)
    g.views[g.j['images'][0]['bufferView']] = (folder / 'luna-curve.jpg').read_bytes()
    g.save(dst)


def export(src, folder):
    base, g = Glb(BASE), Glb(src)
    position, normal = body(g)
    p, n = g.acc(position), g.acc(normal)
    changed = np.any(p != base.acc(position), axis=1) | np.any(n != base.acc(normal), axis=1)
    rows = [[int(i), *p[i].tolist(), *n[i].tolist()] for i in np.flatnonzero(changed)]
    # Reject any other changes, including rig, UVs, other materials and topology.
    from tempfile import TemporaryDirectory
    with TemporaryDirectory() as temp:
        stage = Path(temp)
        files = {'luna-curve.jpg': g.views[g.j['images'][0]['bufferView']],
                 'luna-curve.json': json.dumps(rows, separators=(',', ':')).encode()}
        for name, data in files.items():
            (stage / name).write_bytes(data)
        rebuilt = stage / 'check.glb'
        rebuild(stage, rebuilt)
        if rebuilt.read_bytes() != src.read_bytes():
            raise ValueError('Expected only Body position, normal and picture 0 changes')
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in files.items():
            (folder / name).write_bytes(data)
            print(name, len(data), sha256(data).hexdigest()[:12])


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('glb', type=Path)
    parser.add_argument('--assets', type=Path, default=ASSETS)
    parser.add_argument('--export', action='store_true')
    args = parser.parse_args()
    if (args.glb.resolve() == BASE.resolve() or args.glb.suffix != '.glb'
            or sha256(BASE.read_bytes()).hexdigest() != SOURCE_SHA):
        parser.error('Use a separate .glb and verify the Luna source')
    if args.export:
        export(args.glb, args.assets)
    else:
        rebuild(args.assets, args.glb)
    print(args.glb, sha256(args.glb.read_bytes()).hexdigest())
