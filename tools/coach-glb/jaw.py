"""The lower jaw's turn, for one coach GLB (issue 1347): found from the face texture (lip red above and below, the photo's teeth between).
mouth_open.py (her mouth-open morph) and teeth.py (the lower teeth and tongue, which go with it) both turn by this one function."""
import numpy as np
DROP = .008                                   # the lower lip's way down at weight 1, m
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def head(g):
    j = g.j; name = lambda p: j['materials'][p['material']]['name']
    return [p for p in j['meshes'][0]['primitives'] if name(p) == 'Head'][0]

def texture_at(g, p):
    """Each point's colour in its texture (RGB, 0-255) and the texture itself."""
    j = g.j; UV = g.acc(p['attributes']['TEXCOORD_0']).astype(float)
    ti = j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; img = np.asarray(g.image(j['textures'][ti]['source']).convert('RGB')).astype(float)
    h, w = img.shape[:2]; return img[np.clip((UV[:, 1] * h).astype(int), 0, h - 1), np.clip((UV[:, 0] * w).astype(int), 0, w - 1)], img, UV

def jaw(g):
    H = head(g); P = g.acc(H['attributes']['POSITION']).astype(float); px, _, _ = texture_at(g, H)
    front = (P[:, 2] > P[:, 2].max() - .04) & (np.abs(P[:, 0]) < .004)
    nose = P[front][np.argmax(P[front, 2])]
    red = front & (px[:, 0] - px[:, 1] > 45) & (P[:, 1] < nose[1] - .01) & (P[:, 1] > nose[1] - .07)
    ly = np.sort(P[red, 1]); gap = np.argmax(np.diff(ly))   # the widest gap between red heights: the lips' line
    line = (ly[gap] + ly[gap + 1]) / 2; lower = ly[gap]; z_lip = P[red, 2].max()
    pivot = np.array([0, nose[1] + .005, z_lip - .095])     # the jaw's hinge: in front of the ear, a little above the nose tip
    return {'nose': nose, 'line': line, 'lower': lower, 'z_lip': z_lip, 'pivot': pivot, 'angle': DROP / np.hypot(lower - pivot[1], z_lip - pivot[2])}

def turn(Q, J):
    """Q turned whole about the hinge, as far as the jaw at weight 1: the lower teeth and the tongue."""
    r = Q - J['pivot']; c, s = np.cos(J['angle']), np.sin(J['angle'])
    return np.c_[r[:, 0], r[:, 1] * c - r[:, 2] * s, r[:, 1] * s + r[:, 2] * c] + J['pivot']    # chin down and a little back

def move(Q, J):
    """The face's way at weight 1: below the lips' line it turns with the jaw, fading to the corners, the ears and the neck."""
    line, pivot = J['line'], J['pivot']
    ax = np.abs(Q[:, 0]); width = .002 + .006 * smooth(ax, .01, .035)            # the lips' line softens toward the corners
    wv = smooth(-(Q[:, 1] - line), -width, width)                                  # 1 below the line
    ws = 1 - smooth(ax, .045, .075)                                                # the jaw's sides fade toward the ears
    wn = smooth(Q[:, 1], line - .10, line - .06)                                   # and the neck
    wf = smooth(Q[:, 2], pivot[2] - .01, pivot[2] + .03)                           # nothing behind the hinge
    k = wv * ws * wn * wf
    return (turn(Q, J) - Q) * k[:, None]

def add_target(g, q, delta):
    """delta becomes q's one morph target (sparse: only the points that move are stored; a glTF accessor with no buffer
    view is zeros, the sparse part laid over them)."""
    j = g.j
    def view(data): j['bufferViews'].append({'buffer': 0}); g.views.append(data.tobytes()); return len(j['bufferViews']) - 1
    data = delta.astype(np.float32); at = np.flatnonzero(np.abs(data).max(1) > 0).astype(np.uint32)
    if not len(at): at = np.array([0], np.uint32)           # sparse needs one point at least: a zero move
    j['accessors'].append({'componentType': 5126, 'count': len(data), 'type': 'VEC3', 'min': data.min(0).tolist(), 'max': data.max(0).tolist(),
                           'sparse': {'count': len(at), 'indices': {'bufferView': view(at), 'componentType': 5125}, 'values': {'bufferView': view(data[at])}}})
    q['targets'] = [{'POSITION': len(j['accessors']) - 1}]
