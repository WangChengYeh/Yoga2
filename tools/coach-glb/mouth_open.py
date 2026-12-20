"""issue 1347 (「需要對嘴、不一定要露牙」): a mouth-open morph target for a coach GLB: the lower jaw (lower lip, chin, jaw) turned down about the jaw's hinge.
The lips' line is found from the face texture (lip red above and below, painted teeth between). usage: mouth_open.py in.glb out.glb [preview.glb weight]   (the avatar project's Python, like glb_edit.py)"""
import sys, numpy as np
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from glb_edit import Glb
DROP = .008                                   # the lower lip's way down at weight 1, m
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
g = Glb(sys.argv[1]); j = g.j; prims = j['meshes'][0]['primitives']; name = lambda p: j['materials'][p['material']]['name']
H = [p for p in prims if name(p) == 'Head'][0]
P = g.acc(H['attributes']['POSITION']).astype(float); UV = g.acc(H['attributes']['TEXCOORD_0']).astype(float)
ti = j['materials'][H['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; img = np.asarray(g.image(j['textures'][ti]['source']).convert('RGB')).astype(float)
h, w = img.shape[:2]; px = img[np.clip((UV[:, 1] * h).astype(int), 0, h - 1), np.clip((UV[:, 0] * w).astype(int), 0, w - 1)]
front = (P[:, 2] > P[:, 2].max() - .04) & (np.abs(P[:, 0]) < .004)
nose = P[front][np.argmax(P[front, 2])]
red = front & (px[:, 0] - px[:, 1] > 45) & (P[:, 1] < nose[1] - .01) & (P[:, 1] > nose[1] - .07)
ly = np.sort(P[red, 1]); gap = np.argmax(np.diff(ly))   # the widest gap between red heights: the lips' line
line = (ly[gap] + ly[gap + 1]) / 2; lower = ly[gap]; z_lip = P[red, 2].max()
pivot = np.array([0, nose[1] + .005, z_lip - .095])     # the jaw's hinge: in front of the ear, a little above the nose tip
angle = DROP / np.hypot(lower - pivot[1], z_lip - pivot[2])
print('nose', nose.round(4), 'line', round(line, 4), 'lower lip', round(lower, 4), 'hinge', pivot.round(3), 'deg', round(np.degrees(angle), 2))
def move(Q):
    ax = np.abs(Q[:, 0]); width = .002 + .006 * smooth(ax, .01, .035)            # the lips' line softens toward the corners
    wv = smooth(-(Q[:, 1] - line), -width, width)                                  # 1 below the line
    ws = 1 - smooth(ax, .045, .075)                                                # the jaw's sides fade toward the ears
    wn = smooth(Q[:, 1], line - .10, line - .06)                                   # and the neck
    wf = smooth(Q[:, 2], pivot[2] - .01, pivot[2] + .03)                           # nothing behind the hinge
    k = wv * ws * wn * wf; r = Q - pivot; c, s = np.cos(angle), np.sin(angle)
    turned = np.c_[r[:, 0], r[:, 1] * c - r[:, 2] * s, r[:, 1] * s + r[:, 2] * c] + pivot   # chin down and a little back
    return (turned - Q) * k[:, None]
M = {}
for q in prims:
    Q = g.acc(q['attributes']['POSITION']).astype(float); M[id(q)] = move(Q) if name(q) in ('Head', 'Body') else np.zeros_like(Q)
    print(name(q), 'moved', int((np.linalg.norm(M[id(q)], axis=1) > 1e-4).sum()), 'max mm', round(np.linalg.norm(M[id(q)], axis=1).max() * 1000, 2))
if len(sys.argv) > 3:
    wgt = float(sys.argv[4]); g2 = Glb(sys.argv[1])
    for q in g2.j['meshes'][0]['primitives']:
        Q = g2.acc(q['attributes']['POSITION']).astype(float)
        if g2.j['materials'][q['material']]['name'] in ('Head', 'Body'): g2.set_acc(q['attributes']['POSITION'], Q + move(Q) * wgt)
    g2.save(sys.argv[3])
def view(data):                                            # a new buffer view: its index
    j['bufferViews'].append({'buffer': 0}); g.views.append(data.tobytes()); return len(j['bufferViews']) - 1
for q in prims:                                            # sparse: only the points that move are stored (a glTF accessor
    data = M[id(q)].astype(np.float32)                     # with no buffer view is zeros, the sparse part laid over them)
    at = np.flatnonzero(np.abs(data).max(1) > 0).astype(np.uint32)
    if not len(at): at = np.array([0], np.uint32)          # sparse needs one point at least: a zero move
    j['accessors'].append({'componentType': 5126, 'count': len(data), 'type': 'VEC3', 'min': data.min(0).tolist(), 'max': data.max(0).tolist(),
                           'sparse': {'count': len(at), 'indices': {'bufferView': view(at), 'componentType': 5125}, 'values': {'bufferView': view(data[at])}}})
    q['targets'] = [{'POSITION': len(j['accessors']) - 1}]
j['meshes'][0]['weights'] = [0]; j['meshes'][0].setdefault('extras', {})['targetNames'] = ['mouthOpen']
g.save(sys.argv[2]); print('wrote', sys.argv[2])
