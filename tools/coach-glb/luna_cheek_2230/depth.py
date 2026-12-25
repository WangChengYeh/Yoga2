"""Horizontal sections of the visible face, in millimetres, smile at rest."""
from pathlib import Path
import sys

import numpy as np

from finish import Glb, read
from round_face import MID

X = np.arange(-90., 90.01, .5)
Y = np.arange(1390., 1550.01, .5)
LEVELS = [1500, 1465, 1450, 1433]


def model(path):
    g = Glb(Path(path))
    parts = g.j['meshes'][0]['primitives']

    def points(i):
        return 1000 * read(g, parts[i]['attributes']['POSITION']).astype(float)

    eyes = np.array([points(i).mean(0) for i in (12, 14)])
    print(Path(path).name, 'cornea centre separation %.3f mm' % np.linalg.norm(eyes[0]-eyes[1]))
    faces = []
    for i in (0, 1, 11, 12, 13, 14, 15):
        f = read(g, parts[i]['indices']).reshape(-1, 3)
        faces.append(points(i)[f])
    return np.vstack(faces) - [MID, 0, 0], np.linalg.norm(eyes[0]-eyes[1])


def reference(path, distance):
    obj = Path(path).read_text().splitlines()
    v = np.array([l.split()[1:] for l in obj if l.startswith('v ')], float)
    f = np.array([[int(t.split('/')[0])-1 for t in l.split()[1:]] for l in obj if l.startswith('f ')])
    eyes = v[[33, 133, 263, 362]].reshape(2, 2, 3).mean(1)
    v -= eyes.mean(0)
    v *= distance / np.linalg.norm(eyes[1] - eyes[0])
    v[:, 1] += 1500
    return v[f]


def row(tri, y):
    # Each intersected triangle gives a line segment. Evaluate it on the
    # horizontal grid, keeping only the foremost surface at each sample.
    b = np.roll(tri, -1, axis=1)
    hit = (tri[:, :, 1] <= y) != (b[:, :, 1] <= y)
    a = tri[hit]
    step = b[hit] - a
    ends = (a + step * ((y-a[:, 1])/step[:, 1])[:, None]).reshape(-1, 2, 3)
    lo, hi = ends[:, :, 0].min(1), ends[:, :, 0].max(1)
    start, stop = np.searchsorted(X, lo), np.searchsorted(X, hi)
    sizes = stop - start
    idx = np.repeat(np.arange(len(sizes)), sizes)
    ix = start[idx] + np.arange(len(idx)) - (sizes.cumsum()-sizes)[idx]
    a, b = ends[idx].transpose(1, 0, 2)
    z = a[:, 2] + (X[ix]-a[:, 0])*(b[:, 2]-a[:, 2])/(b[:, 0]-a[:, 0])
    depth = np.full_like(X, -np.inf)
    np.maximum.at(depth, ix, z)
    depth[~np.isfinite(depth)] = np.nan
    return depth, np.ptp(ends[:, :, 0]) if len(ends) else np.nan


def sample(tri, levels):
    lo, hi = tri[:, :, 1].min(1), tri[:, :, 1].max(1)
    depths = []
    for y in levels:
        z, width = row(tri[(lo <= y) & (hi > y)], y)
        depths.append(z)
        if y in LEVELS:
            mean = lambda x: z[abs(X) == x].mean()
            print('%d width %.2f  z30-z20 %.2f  z30-z50 %.2f   z(25:55)' %
                  (y, width, mean(30)-mean(20), mean(30)-mean(50)),
                  np.round([mean(x) for x in range(25, 56, 5)], 2))
    return np.array(depths)


def plot(paths):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import Circle

    main, b, new, obj, out = paths
    plt.rcParams.update({'font.family': 'Noto Sans CJK JP', 'font.size': 12,
                         'axes.spines.top': False, 'axes.spines.right': False})
    fig, axes = plt.subplots(2, 4, figsize=(17, 8), gridspec_kw={'height_ratios': [1.28, 1]})
    fig.subplots_adjust(left=.055, right=.94, top=.89, bottom=.15, hspace=.32, wspace=.15)
    labels = ['線上 Luna  #2273', '乙版  #2348', '本版', 'MediaPipe  標準臉（原角度）']
    colours = ['#cb3834', '#ee9528', '#008462', '#3069c9']
    names = ['眼睛', '鼻底', '上唇', '嘴巴']
    fig.suptitle('Luna  ·  微笑時的臉部深度與四條橫截面', fontsize=20, y=.98)
    for col, path in enumerate((main, b, new, obj)):
        if col < 3:
            tri, dist = model(path)
            if col == 1:
                baseline = dist
        else:
            print('MediaPipe, aligned at eye level')
            tri = reference(obj, baseline)
        depth = sample(tri, Y)
        eye = depth[Y == 1500][0]
        depth -= np.nanmax(eye[(abs(X) >= 27) & (abs(X) <= 37)])
        ax = axes[0, col]
        plane = ax.imshow(depth, origin='lower', extent=[-90.25, 90.25, 1389.75, 1550.25],
                          vmin=-50, vmax=40, cmap='turbo', interpolation='nearest')
        ax.contour(X, Y, depth, levels=np.arange(-50, 41, 5), colors='#132239', alpha=.68, linewidths=.52)
        for x in (-20, 20):
            ax.add_patch(Circle((x, 1500), 7, fill=False, edgecolor='#e000b8', lw=2.5))
        ax.set_title(labels[col], color=colours[col], pad=9, fontsize=15)
        ax.set_yticks(LEVELS)
        if col:
            ax.set_yticklabels([])
        else:
            ax.set_ylabel('高度  (mm)')
        for j, height in enumerate(LEVELS):
            ax.axhline(height, color='white', ls='--', lw=1.2)
            line = axes[1, j]
            line.plot(X, depth[Y == height][0], color=colours[col], label=labels[col],
                      lw=2.5 if col == 2 else 1.85, zorder=5 if col == 2 else 3)
    fig.colorbar(plane, cax=fig.add_axes([.952, .537, .009, .328]), label='前後  (mm)')
    for j, ax in enumerate(axes[1]):
        ax.set_title(f'{names[j]}  ·  y = {LEVELS[j]} mm', pad=9)
        ax.set(xlim=(-85, 85), ylim=(-58, 46), xticks=[-75, -50, -25, 0, 25, 50, 75])
        ax.grid(color='#dae1e9', lw=.7)
        if j:
            ax.set_yticklabels([])
        else:
            ax.set_ylabel('前後  (mm)')
        if j in (2, 3):
            for a, b in ((-50, -30), (30, 50)):
                ax.axvspan(a, b, color='#008462', alpha=.065)
    fig.legend(*axes[1, 0].get_legend_handles_labels(), loc='lower center', ncol=4,
               frameon=False, bbox_to_anchor=(.5, .043))
    fig.text(.5, .017, '橫軸為距臉部中線的距離 (mm)　·　眼前緣為零，數值愈大愈靠前　·　粉紅圈標示眼頭，淺綠區為臉頰量測範圍',
             ha='center', fontsize=11)
    fig.savefig(out, dpi=145)


if __name__ == '__main__':
    if len(sys.argv) == 6:
        plot(sys.argv[1:])
    else:
        for path in sys.argv[1:]:
            sample(model(path)[0], LEVELS)
