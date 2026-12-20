"""issue 1347 (「需要對嘴、不一定要露牙」): a mouth-open morph target for a coach GLB: the lower jaw (lower lip, chin, jaw) turned down
about the jaw's hinge (jaw.py). usage: mouth_open.py in.glb out.glb [preview.glb weight]   (the avatar project's Python, like glb_edit.py)"""
import sys, numpy as np
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from glb_edit import Glb
from jaw import jaw, move, add_target
g = Glb(sys.argv[1]); j = g.j; prims = j['meshes'][0]['primitives']; name = lambda p: j['materials'][p['material']]['name']
J = jaw(g)
print('nose', J['nose'].round(4), 'line', round(J['line'], 4), 'lower lip', round(J['lower'], 4), 'hinge', J['pivot'].round(3), 'deg', round(np.degrees(J['angle']), 2))
M = {}
for q in prims:
    Q = g.acc(q['attributes']['POSITION']).astype(float); M[id(q)] = move(Q, J) if name(q) in ('Head', 'Body') else np.zeros_like(Q)
    print(name(q), 'moved', int((np.linalg.norm(M[id(q)], axis=1) > 1e-4).sum()), 'max mm', round(np.linalg.norm(M[id(q)], axis=1).max() * 1000, 2))
if len(sys.argv) > 3:
    wgt = float(sys.argv[4]); g2 = Glb(sys.argv[1])
    for q in g2.j['meshes'][0]['primitives']:
        Q = g2.acc(q['attributes']['POSITION']).astype(float)
        if g2.j['materials'][q['material']]['name'] in ('Head', 'Body'): g2.set_acc(q['attributes']['POSITION'], Q + move(Q, J) * wgt)
    g2.save(sys.argv[3])
for q in prims: add_target(g, q, M[id(q)])
j['meshes'][0]['weights'] = [0]; j['meshes'][0].setdefault('extras', {})['targetNames'] = ['mouthOpen']
g.save(sys.argv[2]); print('wrote', sys.argv[2])
