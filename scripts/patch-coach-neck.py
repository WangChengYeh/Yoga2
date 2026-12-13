#!/usr/bin/env python3
# Issue 419 (the person, 2026-12-13: 「脖子前傾，是GLB 的問題，還是程式的問題」, then 「GLB」): the coach's
# mesh carries her head ahead of her shoulders. The GLB's Neck joint is tilted back by NECK_BACK
# degrees in its resting pose, so every lesson and show starts from the upright neck (the skin
# follows the joint; the show rig aims Neck→Head on its own and is unchanged).
#   python3 scripts/patch-coach-neck.py public/models/luna-v2.glb      (after scripts/build-coach.py)
# Idempotent: the patched node carries extras.neckBack and is not tilted twice.
import json, struct, sys, numpy as np
NECK_BACK = 8.0

def q2m(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

def m2q(m):
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t+1)*2; return [(m[2,1]-m[1,2])/s, (m[0,2]-m[2,0])/s, (m[1,0]-m[0,1])/s, s/4]
    i = int(np.argmax([m[0,0], m[1,1], m[2,2]])); j, k = (i+1) % 3, (i+2) % 3
    s = np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2; q = [0, 0, 0, 0]
    q[i] = s/4; q[j] = (m[j,i]+m[i,j])/s; q[k] = (m[k,i]+m[i,k])/s; q[3] = (m[k,j]-m[j,k])/s
    return q

def rotation_world(nodes, parent, i):
    r = q2m(nodes[i].get('rotation', [0, 0, 0, 1]))
    return rotation_world(nodes, parent, parent[i]) @ r if i in parent else r

def patch(path, degrees=NECK_BACK):
    data = bytearray(open(path, 'rb').read())
    n = struct.unpack('<I', data[12:16])[0]; g = json.loads(data[20:20+n]); nodes = g['nodes']
    parent = {c: i for i, nd in enumerate(nodes) for c in nd.get('children', [])}
    neck = next(i for i, nd in enumerate(nodes) if nd.get('name') == 'Neck')
    node = nodes[neck]
    if node.get('extras', {}).get('neckBack') is not None: return False
    a = np.radians(-degrees)  # glTF: +Y up, +Z her front; a negative turn about +X tips the head back
    back = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    up = rotation_world(nodes, parent, parent[neck])
    local = q2m(node.get('rotation', [0, 0, 0, 1]))
    node['rotation'] = [float(v) for v in m2q(up.T @ back @ up @ local)]
    node.setdefault('extras', {})['neckBack'] = degrees
    text = json.dumps(g, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest = data[20+n:]
    out = data[:12] + struct.pack('<I', len(text)) + b'JSON' + text + rest
    out[8:12] = struct.pack('<I', len(out))
    open(path, 'wb').write(out)
    return True

if __name__ == '__main__':
    print('patched' if patch(sys.argv[1]) else 'already patched')
