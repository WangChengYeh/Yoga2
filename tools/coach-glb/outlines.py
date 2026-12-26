"""The outline of the figure in a picture with a plain background, and MediaPipe's points (compare_views.py)."""
import os, sys, numpy as np, cv2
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
