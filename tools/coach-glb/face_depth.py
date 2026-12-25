"""How deep Luna's face is, in mm: a map of the whole face and four cuts across it, the build before, the new one and an average person's.

    python3 tools/coach-glb/face_depth.py new.glb [--before public/models/luna-v2.glb] [--out face-depth]

A face can be right in outline from three sides and still be flat like the front of a box: an outline says nothing of what lies
between. ChengYeh, 2026-12-25: 「我觉得这个分析很好，把它做成标准的方法」. Every new Luna is measured so (docs/GLB_CHANGE.md, step 5,
number 9). There is no limit: the numbers and the pictures are for looking.
  the map    her skin and eyes at rest (no morph, no pose; her hair left out) seen straight from the front, one cell .5 mm, the
             nearest skin in each; a line every 5 mm of depth
  the cuts   seen from above, at the eyes, under the nose, the upper lip and the mouth. Each is laid on the others by its depth
             30 mm from the middle, left and right averaged
  numbers    how far the cheek goes back from 30 to 50 mm from the middle, and how deep the corner of the eye by the nose lies
             behind the front of the eye; left and right averaged
The average person is MediaPipe's canonical_face_model.obj (Apache-2.0, THIRD_PARTY_ASSETS.md), sized to Luna by the eyes. It is
a rough one, 468 points, few of them round the eyes: a direction, not a shape to copy.
The heights, the middle and the parts of the mesh below are Luna's: another coach needs his own first, and is refused.
Writes <out>-map.png, <out>-cuts.png and <out>.json. Needs: pip install numpy matplotlib."""
import argparse, hashlib, json, os, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MIDDLE, STEP = .0029, .0005                                   # metres: her own middle, and one cell
SKIN = {1: 'Head', 15: 'Head', 11: 'GlobeR', 12: 'CorneaR', 13: 'GlobeL', 14: 'CorneaL'}     # primitive: the material it must have
CUTS = [('eyes', '眼睛', 1.502), ('nose', '鼻子底下', 1.465), ('lip', '上嘴唇', 1.450), ('mouth', '嘴巴', 1.433)]
EYES_APART, EYES_AT = .0675, 1.5033
X = np.arange(-.09, .09 + STEP / 2, STEP); Y = np.arange(1.395, 1.60, STEP)


def luna(path):
    """her skin and eyes at rest: points in metres, triangles"""
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); data = b[28 + n:]
    kinds = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3}[a['type']]; t = np.dtype(kinds[a['componentType']])
        stride = v.get('byteStride') or t.itemsize * w; at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.ndarray((a['count'], w), t, data, at, (stride, t.itemsize)).copy()
    parts = g['meshes'][0]['primitives']; P, T, k = [], [], 0
    for i, name in SKIN.items():
        if i >= len(parts) or g['materials'][parts[i]['material']]['name'] != name: raise SystemExit(f'{path}: part {i} is not {name}: not a Luna this was measured for (SKIN, MIDDLE and CUTS)')
        p = read(parts[i]['attributes']['POSITION']); P.append(p); T.append(read(parts[i]['indices']).reshape(-1, 3).astype(int) + k); k += len(p)
    P = np.concatenate(P).astype(float); P[:, 0] -= MIDDLE
    return P, np.concatenate(T)


def average():
    """the average person, as large as Luna and with the eyes where hers are"""
    P, T = [], []
    for line in open(os.path.join(HERE, 'canonical_face_model.obj')):
        w = line.split()
        if w and w[0] == 'v': P.append([float(x) for x in w[1:4]])
        if w and w[0] == 'f': T.append([int(x.split('/')[0]) - 1 for x in w[1:4]])
    P = np.array(P); a, b = (P[33] + P[133]) / 2, (P[263] + P[362]) / 2; P = P * EYES_APART / np.linalg.norm(a - b)
    P[:, 1] += EYES_AT - (P[133] + P[33] + P[263] + P[362])[1] / 4
    return P, np.array(T)


def depth(P, T):
    """the nearest skin in each cell of X, Y, seen straight from the front; nan where there is none"""
    Z = np.full((len(Y), len(X)), -np.inf)
    for q in P[T]:
        lo, hi = q.min(0), q.max(0)
        i, j = np.searchsorted(X, [lo[0] - 1e-9, hi[0] + 1e-9]), np.searchsorted(Y, [lo[1] - 1e-9, hi[1] + 1e-9])
        if i[0] == i[1] or j[0] == j[1]: continue
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = q; area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) < 1e-14: continue
        x, y = np.meshgrid(X[i[0]:i[1]], Y[j[0]:j[1]])
        u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area; v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area; w = 1 - u - v
        part = Z[j[0]:j[1], i[0]:i[1]]; on = (u >= -1e-9) & (v >= -1e-9) & (w >= -1e-9)
        part[on] = np.maximum(part, u * az + v * bz + w * cz)[on]
    Z[np.isinf(Z)] = np.nan
    return Z


def cut(Z, y):
    """one height of the map, left and right as they are, 0 at 30 mm from the middle; mm"""
    k = (y - Y[0]) / STEP; a = int(k + 1e-6); z = 1000 * (Z[a] * (1 - (k - a)) + Z[min(a + 1, len(Y) - 1)] * (k - a))
    return z - (at(z, 30) + at(z, -30)) / 2


def at(z, x): return float(np.interp(x, 1000 * X, z))


def measure(Z):
    lines = {k: cut(Z, y) for k, _, y in CUTS}; both = lambda z, x: (at(z, x) + at(z, -x)) / 2
    got = {f'{k}: back from 30 to 50 mm': both(z, 30) - both(z, 50) for k, z in lines.items() if k != 'eyes'}
    z = lines['eyes']; side = 1000 * X
    front = np.mean([np.nanmax(z[(s * side >= 24) & (s * side <= 44)]) for s in (1, -1)]); corner = np.mean([np.nanmin(z[(s * side >= 14) & (s * side <= 26)]) for s in (1, -1)])
    got['eyes: corner by the nose behind the front of the eye'] = front - corner
    return lines, {k: round(float(v), 1) for k, v in got.items()}


SAY = {'nose: back from 30 to 50 mm': '鼻子底下', 'lip: back from 30 to 50 mm': '上嘴唇', 'mouth: back from 30 to 50 mm': '嘴巴', 'eyes: corner by the nose behind the front of the eye': '眼頭凹點'}


def draw(faces, out):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    from matplotlib import font_manager
    from matplotlib.patheffects import withStroke
    from matplotlib.colors import LinearSegmentedColormap
    ink, soft, grid = '#191919', '#666666', '#e6e6e6'
    here = {f.name for f in font_manager.fontManager.ttflist}; fonts = [f for f in ('Hiragino Sans GB', 'Heiti TC', 'Noto Sans CJK TC', 'Noto Sans CJK JP', 'Microsoft JhengHei') if f in here]
    plt.rcParams.update({'font.family': fonts[:1] + ['DejaVu Sans'], 'font.size': 11, 'text.color': ink, 'axes.edgecolor': grid,
                         'xtick.color': soft, 'ytick.color': soft, 'axes.labelcolor': soft, 'axes.unicode_minus': False})
    blue = LinearSegmentedColormap.from_list('depth', ['#0e3d7e', '#1b64be', '#338ced', '#84b9f3', '#cce3fd'])       # near is light, as under a lamp in front
    fig, axes = plt.subplots(1, len(faces), figsize=(4.6 * len(faces) + .9, 5.4), layout='constrained', sharey=True)
    for ax, (name, _, Z, *_) in zip(np.atleast_1d(axes), faces):
        back = 1000 * (Z - np.nanmax(Z)); ax.set_facecolor('#ffffff')
        im = ax.pcolormesh(1000 * X, 1000 * Y, np.clip(back, -80, 0), cmap=blue, vmin=-80, vmax=0, rasterized=True)
        ax.contour(1000 * X, 1000 * Y, back, levels=np.arange(-80, 0, 5), colors=ink, linewidths=.7, linestyles='solid')
        for _, say, y in CUTS: ax.axhline(1000 * y, color='#ffffff', lw=1, ls=(0, (4, 3))); ax.text(-88, 1000 * y + 1, say, fontsize=9, path_effects=[withStroke(linewidth=3, foreground='#ffffff')])
        ax.set(aspect='equal', title=name, xlabel='離中線（毫米）', xlim=(-90, 90), ylim=(1395, 1590))
    np.atleast_1d(axes)[0].set_ylabel('離地（毫米）')
    fig.colorbar(im, ax=axes, shrink=.7, label='比鼻尖後面幾毫米（每 5 毫米一條線）'); fig.savefig(out + '-map.png', dpi=150, facecolor='#ffffff'); plt.close(fig)
    fig, axes = plt.subplots(2, 2, figsize=(12, 7.4), layout='constrained', sharex=True)
    for ax, (k, say, _) in zip(axes.flat, CUTS):
        for name, colour, _, lines, _ in faces: ax.plot(1000 * X, lines[k], color=colour, lw=5 if name == '改之前' else 2, label=name)     # the build before is wide, so it shows where the new one lies on it
        for x in (-50, -30, 30, 50): ax.axvline(x, color=grid, lw=1, zorder=0)
        ax.grid(axis='y', color=grid, lw=.6); ax.set_axisbelow(True); ax.spines[['top', 'right']].set_visible(False)
        ax.set(title=f'{say}的高度，從頭頂往下看', xlim=(-75, 75), ylim=(-42, 38), aspect='equal', ylabel='往前（毫米）'); ax.xaxis.set_tick_params(labelbottom=True)
    for ax in axes[1]: ax.set_xlabel('離中線（毫米）')
    fig.legend(*axes[0, 0].get_legend_handles_labels(), loc='outside upper center', ncols=len(faces), frameon=False)
    fig.savefig(out + '-cuts.png', dpi=150, facecolor='#ffffff'); plt.close(fig)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('glb'); a.add_argument('--before', default=os.path.join(HERE, '..', '..', 'public', 'models', 'luna-v2.glb')); a.add_argument('--out', default='face-depth'); o = a.parse_args()
    sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest(); same = sha(o.glb) == sha(o.before)
    todo = [('一般人臉', '#257de0', average, None)] + ([] if same else [('改之前', '#f47230', lambda: luna(o.before), o.before)]) + [('這一版', '#00b894', lambda: luna(o.glb), o.glb)]
    faces, record = [], {}
    for name, colour, mesh, path in todo:
        Z = depth(*mesh()); lines, mm = measure(Z); faces.append((name, colour, Z, lines, mm)); record[name] = {**({'glb': sha(path)} if path else {}), 'mm': mm}
    draw(faces, o.out); json.dump(record, open(o.out + '.json', 'w'), ensure_ascii=False, indent=1)
    print('| 毫米，左右平均 | ' + ' | '.join(f[0] for f in faces) + ' |\n|---|' + '---|' * len(faces))
    for k, say in SAY.items(): print(f'| {say}{"" if k.startswith("eyes") else "：離中線 3 到 5 公分往後退"} | ' + ' | '.join(f'{f[4][k]:.1f}' for f in faces) + ' |')


if __name__ == '__main__': main()
