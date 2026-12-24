"""The outline of the figure in a picture with a plain background, and MediaPipe's points (fit_outlines.py, compare_views.py)."""
import os, sys, numpy as np, cv2
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d


# facemesh.py is scripts/coach's; its model file is the app's own (`npm run build` fetches it), needed only by mediapipe 1.x
_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); sys.path.insert(0, os.path.join(_ROOT, 'scripts', 'coach'))
import facemesh
facemesh.MODEL = os.path.abspath(os.path.join(_ROOT, 'public', 'models', 'face_landmarker.task'))


def figure(im, box=None, S=8):
    """smooth sub-pixel outline of the figure, in the picture's own pixels: a small picture enlarged S times, so its
    pixel steps do not become waves on her chin"""
    if isinstance(im, str): im = cv2.imread(im)
    x0, y0, x1, y1 = box or (0, 0, im.shape[1], im.shape[0]); S = S if box else 1; c = im[y0:y1, x0:x1].astype(float)
    bg = np.median(im[5:60].reshape(-1, 3), 0); d = cv2.GaussianBlur(np.abs(c - bg).max(2), (0, 0), .7)
    m = (cv2.resize(d, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC) > 22).astype(np.uint8)
    n, l, st, _ = cv2.connectedComponentsWithStats(m); m = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    q = max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0, :].astype(float)
    return (gaussian_filter1d(q, 6, axis=0, mode='wrap') + .5) / S - .5 + [x0, y0]


def ours(im):
    """the outline in a picture of render_views.mjs"""
    if isinstance(im, str): im = cv2.imread(im)
    bg = np.median(im[5:40].reshape(-1, 3), 0); m = (np.abs(im.astype(float) - bg).max(2) > 14).astype(np.uint8)
    n, l, st, _ = cv2.connectedComponentsWithStats(m); m = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    return max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0, :].astype(float)


def points(im, box=None):
    """MediaPipe's 478 points, the mean of several readings: on the small face of a whole-body picture one reading is
    off by a pixel or two, which turned the whole face by up to 2 degrees and moved its chin 3 mm"""
    x0, y0, x1, y1 = box or (0, 0, im.shape[1], im.shape[0]); got = []; big = (x1 - x0) > 600
    for pad in ((0,) if big else (-10, 0, 10, 20)):
        a, b, c, d = max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, im.shape[1]), min(y1 + pad, im.shape[0])
        for k in ((1,) if big else (4, 5, 6)):
            L = facemesh.find(cv2.resize(im[b:d, a:c], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC))
            if L is not None: got.append(np.asarray(L)[:, :2] * [c - a, d - b] + [a, b])
    assert got, 'no face found'; return np.median(got, 0)


def face(im):
    """MediaPipe's points in a picture of a head, the middle of nine readings (three sizes, three turns): one reading of the
    same face can lie 1 to 3 mm off. None: no face"""
    h, w = im.shape[:2]; got = []; edge = tuple(int(x) for x in np.median(im[5:40].reshape(-1, 3), 0))
    for s in (420, 600, 800):
        for t in (-4, 0, 4):
            M = cv2.getRotationMatrix2D((w / 2, h / 2), t, s / w); M[:, 2] += [s / 2 - w / 2, s * h / w / 2 - h / 2]
            L = facemesh.find(cv2.warpAffine(im, M, (s, round(s * h / w)), flags=cv2.INTER_AREA, borderValue=edge))
            if L is not None: got.append((np.asarray(L)[:, :2] * [s, round(s * h / w)] - M[:, 2]) @ np.linalg.inv(M[:, :2]).T)
    return np.median(got, 0) if len(got) >= 5 else None


def matrix(p):
    """scale, turn, shift: the 2 x 3 matrix"""
    return np.array([[p[0] * np.cos(p[1]), -p[0] * np.sin(p[1]), p[2]], [p[0] * np.sin(p[1]), p[0] * np.cos(p[1]), p[3]]])


def lay(view, im, base, box):
    """the matrix that puts the owner's picture on ours by what does not change: the profile above the mouth, and at 45
    degrees and in front the eyes, nose and mouth too"""
    ids = {'front': [33, 133, 263, 362], 'deg45': [33, 133, 263, 362, 1, 61, 291], 'side': []}[view]
    B = figure(im, box); A = ours(base); a = A[(A[:, 1] > 560) & (A[:, 1] < (950 if view == 'side' else 880)) & (A[:, 0] > 600)][::2]
    LA, LB = (points(base)[ids], points(im, box)[ids]) if ids else (np.zeros((0, 2)), np.zeros((0, 2)))
    if view == 'front': return cv2.estimateAffinePartial2D(LB.astype(np.float32), LA.astype(np.float32))[0]
    def gap(p):
        M = matrix(p); d = cKDTree(B @ M[:, :2].T + M[:, 2]).query(a)[0] / np.sqrt(len(a))
        return np.r_[d, ((LB @ M[:, :2].T + M[:, 2] - LA) / np.sqrt(max(len(ids), 1) * 2)).ravel() * .5]
    if ids: M = cv2.estimateAffinePartial2D(LB.astype(np.float32), LA.astype(np.float32))[0]; starts = [np.r_[np.hypot(*M[:, 0]), np.arctan2(M[1, 0], M[0, 0]), M[:, 2]]]
    else:
        f = B[B[:, 1] < B[:, 1].min() + .75 * np.ptp(B[:, 1])]; starts = [np.r_[s, 0, a[np.argmax(a[:, 0])] - s * f[np.argmax(f[:, 0])]] for s in np.linspace(.8, 1.2, 5) * 1050 / np.ptp(B[:, 1])]
    fits = [least_squares(gap, s, loss='soft_l1', f_scale=.3, x_scale=[.05, .01, 10, 10]) for s in starts]; return matrix(min(fits, key=lambda r: r.cost).x)


def head_box(im):
    """where the head is in a whole-body picture"""
    q = figure(im); t = q[:, 1].min(); h = q[:, 1].max() - t; top = q[q[:, 1] < t + .175 * h]
    return int(max(top[:, 0].min() - 20, 0)), int(max(t - 20, 0)), int(top[:, 0].max() + 20), int(t + .215 * h)
