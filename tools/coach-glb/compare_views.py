"""How close the coach's head is to the owner's pictures: numbers, and pictures one above the other.

    python tools/coach-glb/compare_views.py <folder of render_views.mjs> --pic45 A.png --pic90 B.png [--pic-front F.png]
                                            [--before <folder of the build before>] --out compare

Writes compare-front.png, compare-deg45.png and compare-side.png (the picture, this build, the build before) and prints
the mean and largest distance of the chin-to-neck outline (45 degrees, side) and the face's widths (front). The
picture is laid on ours by the part of the face that does not change (front: the eyes; 45 degrees and side: the
profile above the mouth, at 45 degrees with the eyes, nose and mouth)."""
import argparse, numpy as np, cv2
import glb_edit                                             # its path to avatar_001's body3d
from scipy.spatial import cKDTree
from outlines import figure, ours, points, lay, head_box
ap = argparse.ArgumentParser(); ap.add_argument('views')
for n in ('--pic45', '--pic90', '--out'): ap.add_argument(n, required=True)
ap.add_argument('--pic-front'); ap.add_argument('--before'); O = ap.parse_args()
OVAL = glb_edit.OVAL


def widths(L):
    e = (L[[33, 133]].mean(0), L[[263, 362]].mean(0)); ed = np.linalg.norm(e[1] - e[0]); ey = (e[0][1] + e[1][1]) / 2; o = L[OVAL]; out = []
    for k in (0, .3, .6, .9, 1.2, 1.5):
        y = ey + k * ed; xs = [p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1]) for p, q in zip(o, np.roll(o, -1, 0)) if (p[1] - y) * (q[1] - y) <= 0 and p[1] != q[1]]; out.append((max(xs) - min(xs)) / ed)
    return np.array(out)


ZONE = {'deg45': lambda c: (c[:, 1] > 925) & (c[:, 1] < 1150) & (c[:, 0] > 530), 'side': lambda c: (c[:, 1] > 1018) & (c[:, 1] < 1170) & (c[:, 0] > 490)}
folders = [('this build', O.views)] + ([('before', O.before)] if O.before else [])
for view, path in (('front', O.pic_front), ('deg45', O.pic45), ('side', O.pic90)):
    if not path: continue
    pic = cv2.imread(path); base = cv2.imread(f'{folders[-1][1]}/{view}.png'); box = head_box(pic); M = lay(view, pic, base, box)
    P = cv2.warpAffine(pic, M, (900, 1200), flags=cv2.INTER_CUBIC, borderValue=(235, 235, 235)); rows = [('picture', P)]
    for name, f in folders:
        im = cv2.imread(f'{f}/{view}.png'); rows.append((name, im))
        if view == 'front':
            d = widths(points(im)) / widths(points(pic, box)) - 1
            print(f'front  {name:10} face width against the picture, eyes to chin: ' + ' '.join(f'{100 * x:+.1f}%' for x in d))
        else:
            c = ours(im); T = figure(pic, box) @ M[:, :2].T + M[:, 2]; d = cKDTree(T).query(c[ZONE[view](c)])[0] / 3
            print(f'{view:6} {name:10} chin to neck: mean {d.mean():.2f} mm, largest {d.max():.1f} mm')
    for name, im in rows: cv2.rectangle(im, (120, 560), (330, 604), (255, 255, 255), -1); cv2.putText(im, name, (130, 592), cv2.FONT_HERSHEY_SIMPLEX, .9, (0, 0, 0), 2)
    cv2.imwrite(f'{O.out}-{view}.png', np.vstack([im[560:1180, 120:860] for _, im in rows]))
