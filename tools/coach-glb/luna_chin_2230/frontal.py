"""Interior chin edge and widths; external silhouettes alone include strands."""
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree


def cheek_edges(image):
    """First continuous area of skin inside each sideburn, below the ears."""
    b, _, r = cv2.split(image.astype(float))
    mask = ((r - b > 23) & (r > 123)).astype('uint8')
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    skin = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    rows = np.arange(905, 991)
    left = skin[rows, 120:440]
    right = skin[rows, 490:765]
    if not (left.any(1).all() and right.any(1).all()):
        raise ValueError('Missing skin edge on a frontal cheek')
    return np.array([np.c_[120 + left.argmax(1), rows],
                     np.c_[764 - right[:, ::-1].argmax(1), rows]])


def jaw_edge(image):
    """Follow the light-to-shadow edge from chin to neck in the smile.

    Search a fixed band under the lower lip, following a continuous path with
    up to two pixels rise per column. No points from another image enter it.
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(float)
    blur = cv2.GaussianBlur(gray, (0, 0), 1.4)
    xs = np.arange(322, 595)
    ys = np.arange(980, 1105)
    gain = (blur[ys[:, None] - 2, xs] - blur[ys[:, None] + 2, xs]).T
    costs = -np.minimum(gain, 18.)
    u = (xs[:, None] - 457) / 135
    costs[(ys < 1014 - 32 * u**2) | (ys > 1104 - 65 * u**2)] = np.inf
    steps = np.arange(-2, 3)
    pred = np.clip(np.arange(len(ys))[:, None] + steps, 0, len(ys) - 1)
    back = np.zeros_like(costs, int)
    best = costs[0]
    for i in range(1, len(xs)):
        a = best[pred] + 1.8 * steps**2
        best = costs[i] + a.min(1)
        back[i] = pred[np.arange(len(ys)), np.argmin(a, axis=1)]
    k = best.argmin()
    result = [ys[k]]
    for i in range(len(xs) - 1, 0, -1):
        k = back[i, k]
        result.append(ys[k])
    return np.c_[xs, gaussian_filter1d(np.asarray(result[::-1], float), 2.2)]


def measure_front(images):
    """Images are AI, before and after smiles on a 3 px/mm grid."""
    edges = [cheek_edges(im) for im in images]
    jaw = [jaw_edge(im) for im in images]
    widths = {}
    for y in (910, 930, 950, 970, 990):
        values = [(e[1, y - 905, 0] - e[0, y - 905, 0]) / 3 for e in edges]
        widths[str(y)] = np.round(values, 2).tolist()

    def gap(a, b):
        ab = cKDTree(a).query(b)[0].mean()
        ba = cKDTree(b).query(a)[0].mean()
        return round(float((ab + ba) / 6), 3)

    metrics = {
        'widths_mm_by_y_ai_before_after': widths,
        'chin_edge_mean_mm_before_after': [gap(jaw[0], j) for j in jaw[1:]],
        'cheek_edges_mean_mm_before_after': [gap(edges[0].reshape(-1, 2), e.reshape(-1, 2))
                                            for e in edges[1:]],
    }
    return metrics, list(zip(images, edges, jaw))
