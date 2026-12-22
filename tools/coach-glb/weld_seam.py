"""issue 1534 (black specks along her jaw on a phone, in a close-up of her face): her Head and Body meshes meet in a ring
under her jaw, each with its own copy of the ring's vertices, 0.08 mm apart, with their own skin weights and mouth
morphs. Posed and with her mouth closed, the two copies part by a fraction of a millimetre, and since her skin is drawn
from the front side only (one_sided.py) the crack shows what is behind it. Here each Body vertex of the ring becomes its
Head partner exactly: the same position, normal, joints, weights and morph moves, so the two are one edge in any pose.
The ring is the Body's open edge that lies within PAIR (m) of the Head's open edge, one to one.
usage: weld_seam.py in.glb out.glb"""
import os, sys, numpy as np
from collections import Counter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from glb_edit import Glb, CT, NC
PAIR = .001

def prim(g, name):
    return [q for q in g.j['meshes'][0]['primitives'] if g.j['materials'][q['material']]['name'] == name][0]

def open_edge(g, q):
    """The vertices on the mesh's open edge (an edge of one triangle only), counting vertices at one place as one."""
    P = g.acc(q['attributes']['POSITION']).astype(float); I = g.acc(q['indices']).reshape(-1, 3).astype(int)
    first = {}; canon = np.array([first.setdefault(tuple(np.round(x, 6)), k) for k, x in enumerate(P)])
    E = Counter()
    for t in canon[I]:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): E[(min(a, b), max(a, b))] += 1
    ring = {v for e, n in E.items() if n == 1 for v in e}
    return P, np.array([k for k in range(len(P)) if canon[k] in ring])      # every copy at a ring place

def read(g, i):
    """An accessor, dense, sparse or both, as an array of its own type."""
    a = g.j['accessors'][i]; k = NC[a['type']]; dt = CT[a['componentType']]
    out = g.acc(i) if 'bufferView' in a else np.zeros((a['count'], k), dt)
    sp = a.get('sparse')
    if sp:
        iv, vv = sp['indices'], sp['values']
        ix = np.frombuffer(g.views[iv['bufferView']], CT[iv['componentType']], count=sp['count'], offset=iv.get('byteOffset', 0)).astype(int)
        out = out.copy(); out[ix] = np.frombuffer(g.views[vv['bufferView']], dt, count=sp['count'] * k, offset=vv.get('byteOffset', 0)).reshape(-1, k)
    return out

def write_dense(g, i, arr):
    a = g.j['accessors'][i]; v = g.j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]
    assert not v.get('byteStride') or v['byteStride'] == arr.shape[1] * np.dtype(dt).itemsize, 'interleaved buffers are not handled'
    b = bytearray(g.views[a['bufferView']]); data = arr.astype(dt).tobytes(); off = a.get('byteOffset', 0)
    b[off:off + len(data)] = data; g.views[a['bufferView']] = bytes(b)
    if 'min' in a: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()

def write_sparse(g, i, arr):
    """A morph target kept sparse: its moved vertices, written into new views (the old ones are dropped)."""
    a = g.j['accessors'][i]; data = arr.astype(np.float32); at = np.flatnonzero(np.abs(data).max(1) > 0).astype(np.uint32)
    if not len(at): at = np.array([0], np.uint32)
    for key, payload in (('indices', at), ('values', data[at])):
        vi = a['sparse'][key]['bufferView']; g.views[vi] = payload.tobytes(); a['sparse'][key].pop('byteOffset', None)
    a['sparse']['count'] = len(at); a['sparse']['indices']['componentType'] = 5125; a['min'] = data.min(0).tolist(); a['max'] = data.max(0).tolist()

def weld(g):
    H, B = prim(g, 'Head'), prim(g, 'Body')
    PH, rH = open_edge(g, H); PB, rB = open_edge(g, B)
    d, k = cKDTree(PH[rH]).query(PB[rB]); keep = d < PAIR; b, h = rB[keep], rH[k[keep]]
    assert len(b), 'no ring found'
    places = {tuple(x) for x in np.round(PH[h], 6)}; assert len(places) == len({tuple(x) for x in np.round(PB[b], 6)}), 'the ring pairs one to one'
    for name in ('POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'):
        if name not in H['attributes'] or name not in B['attributes']: continue
        assert H['attributes'][name] != B['attributes'][name], f'{name}: Head and Body share one accessor'
        src = read(g, H['attributes'][name]); dst = read(g, B['attributes'][name])
        assert src.dtype == dst.dtype, f'{name}: Head is {src.dtype}, Body {dst.dtype}'
        dst[b] = src[h]; write_dense(g, B['attributes'][name], dst)
    for th, tb in zip(H.get('targets', []), B.get('targets', [])):
        src = read(g, th['POSITION']).astype(float); dst = read(g, tb['POSITION']).astype(float); dst[b] = src[h]
        (write_sparse if 'sparse' in g.j['accessors'][tb['POSITION']] and 'bufferView' not in g.j['accessors'][tb['POSITION']] else write_dense)(g, tb['POSITION'], dst)
    return len(b), float(d[keep].max())

if __name__ == '__main__':
    g = Glb(sys.argv[1]); n, far = weld(g); print(f'{n} Body vertices welded to the Head (the farthest was {far * 1000:.2f} mm off)'); g.save(sys.argv[2])
