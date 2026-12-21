"""issue 1549 (「先把牙齒藏起來，然後才開始講話」): a lips-closed morph target for a coach GLB that has mouthOpen and the photo's teeth
(mouth_open.py, teeth.py). Her photo smiles with her teeth showing; at rest the app closes her lips (mouthClosed 1) and opens them
to speak (src/coach/watch/mouth.js). The lower lip and the chin go up the way the jaw's own morph takes them down (the same
points, the same fall-off to the ears and the neck), and the upper lip comes down a little, at each place across her mouth as
far as her teeth show there: RISE / DOWN in the middle, out to HALF from it, flatter with a higher POWER. The photo's teeth
go back HIDE behind the lips, so where the lips do not quite meet there is the mouth's shade, not a tooth.
usage: mouth_closed.py in.glb out.glb [preview.glb]   (preview: closed, as a plain model, to look at)"""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb_edit import Glb
from jaw import jaw, DROP
E = os.environ.get
RISE, DOWN, HALF, POWER, HIDE = float(E('RISE', .0135)), float(E('DOWN', .0035)), float(E('HALF', .065)), int(E('POWER', 10)), float(E('HIDE', .006))   # looked at 2026-12-22: lips closed, a little grey left at the corners
STAY = ('Teeth', 'Gums', 'Tongue')                     # the 3D teeth and tongue, behind her lips: they do not move

def opened(g, q):
    a = g.j['accessors'][q['targets'][0]['POSITION']]
    D = g.acc(q['targets'][0]['POSITION']).astype(float) if 'bufferView' in a else np.zeros((a['count'], 3))
    sp = a.get('sparse')
    if sp:
        idx = np.frombuffer(g.views[sp['indices']['bufferView']], np.uint32 if sp['indices']['componentType'] == 5125 else np.uint16)
        D[idx] = np.frombuffer(g.views[sp['values']['bufferView']], np.float32).reshape(-1, 3)
    return D

def append_target(g, q, delta):
    j = g.j
    def view(data): j['bufferViews'].append({'buffer': 0}); g.views.append(data.tobytes()); return len(j['bufferViews']) - 1
    data = delta.astype(np.float32); at = np.flatnonzero(np.abs(data).max(1) > 0).astype(np.uint32)
    if not len(at): at = np.array([0], np.uint32)
    j['accessors'].append({'componentType': 5126, 'count': len(data), 'type': 'VEC3', 'min': data.min(0).tolist(), 'max': data.max(0).tolist(),
                           'sparse': {'count': len(at), 'indices': {'bufferView': view(at), 'componentType': 5125}, 'values': {'bufferView': view(data[at])}}})
    q['targets'] = q['targets'][:1] + [{'POSITION': len(j['accessors']) - 1}]

def closed(g):
    j = g.j; J = jaw(g); cx, line = J['nose'][0], J['line']; out = []
    across = lambda P: np.clip(1 - np.abs((P[:, 0] - cx) / HALF) ** POWER, 0, None)
    for q in j['meshes'][0]['primitives']:
        P = g.acc(q['attributes']['POSITION']).astype(float); name = j['materials'][q['material']]['name']
        if name in STAY: out.append(np.zeros_like(P)); continue
        if name == 'TeethPhoto': out.append(np.tile([0, 0, -HIDE], (len(P), 1))); continue
        D = -opened(g, q) * (RISE * across(P) / DROP)[:, None]          # the lower lip and the chin, up
        if name == 'LipPhoto':                                           # the photo's lower lip: never above the lips' line (it showed over the upper lip)
            D[:, 1] = np.minimum(D[:, 1], np.maximum(0, line - .0004 - P[:, 1]))
        if name in ('Head', 'Body'):
            # The upper lip, down: from the lips' line to 8 mm above it, most at the line; not the corners.
            above = np.clip(1 - (P[:, 1] - line) / .008, 0, 1) * (P[:, 1] >= line) * (P[:, 2] > J['z_lip'] - .02)
            D[:, 1] -= DOWN * above * across(P)
        out.append(D)
    return out

if __name__ == '__main__':
    g = Glb(sys.argv[1]); M = closed(g); prims = g.j['meshes'][0]['primitives']
    if len(sys.argv) > 3:
        g2 = Glb(sys.argv[1])
        for q, m in zip(g2.j['meshes'][0]['primitives'], M): g2.set_acc(q['attributes']['POSITION'], (g2.acc(q['attributes']['POSITION']).astype(float) + m).astype(np.float32))
        g2.save(sys.argv[3])
    for q, m in zip(prims, M): append_target(g, q, m)
    g.j['meshes'][0]['weights'] = [0, 0]; g.j['meshes'][0].setdefault('extras', {})['targetNames'] = ['mouthOpen', 'mouthClosed']
    g.save(sys.argv[2]); print('wrote', sys.argv[2])
