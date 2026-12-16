"""Luna as a woman of 20 (the owner's specification, 2026-12-16): small changes of the face's texture, then of its shape.

    python tools/coach-glb/look20.py before.glb after.glb [--set look20.json] [--only texture|mesh] [--report report.json]

Texture (phase 1): the shade under the eyes and the smile lines lighter by a share of how much darker than the skin
round them they are (their grain stays), the eye shadow and liner too, a little natural red on the cheeks, the lips a
little less saturated. Shape (phase 2): the upper cheeks, under the eyes and the temples a little fuller, the jaw line
rounder, the chin shorter. The nose, the eyes' size and place, the mouth, the hair, the body, the rig, the UVs and the
weights stay: same_but.py proves it on the two files."""
import argparse, json, sys
import numpy as np, cv2
from PIL import Image
from scipy.spatial import cKDTree
import glb_edit as E

# the numbers of the version in the app (look20.json overrides them)
SET = dict(under_eye=.185, smile=.16, eye_makeup=.18, eye_lines=.5, blush=2.2, lips=.93,        # shares; blush in Lab a*
           cheek=1.5, eye_hollow=1.0, hollow_share=.55, hollow_wide=.0095, lid_hold=.0050, temple=1.0, jaw=.8, chin=1.0)                              # mm


def front(g, px=8000.0):
    """the face seen from the front, drawn out of the head texture's texels (as face_glow does): the picture, where each
    texel lies on it, which texels it shows, MediaPipe's points"""
    ii, img, idx, pos, face, _, _, _, L = E.face_map(g); fp, fi = pos[face], idx[face]
    x0, y1 = fp[:, 0].min(), fp[:, 1].max(); w = int((fp[:, 0].max() - x0) * px) + 1; h = int((y1 - fp[:, 1].min()) * px) + 1
    ix = ((fp[:, 0] - x0) * px).astype(int); iy = ((y1 - fp[:, 1]) * px).astype(int); order = np.argsort(fp[:, 2]); src = np.asarray(img).reshape(-1, 3)
    A = np.zeros((h, w, 3), np.float32); A[iy[order], ix[order]] = src[fi[order]] / 255.0; have = np.zeros((h, w), np.float32); have[iy, ix] = 1
    num = cv2.GaussianBlur(A * have[..., None], (9, 9), 1.5); den = cv2.GaussianBlur(have, (9, 9), 1.5); A = np.where(have[..., None] > 0, A, num / np.maximum(den, 1e-6)[..., None])
    zb = np.full((h, w), -np.inf); np.maximum.at(zb, (iy, ix), fp[:, 2]); seen = np.clip(1 - (zb[iy, ix] - fp[:, 2]) / .002, 0, 1)
    return dict(ii=ii, img=img, src=src, fi=fi, ix=ix, iy=iy, seen=seen, A=A, have=(den > 1e-3).astype(np.float32), L=L * (px / 2500.0), mm=px / 1000.0)


def blur(X, sig, w):
    """the mean round each pixel within sig pixels, counting only where w is"""
    k = 4 if sig > 24 else 1; s = lambda a: cv2.resize(a, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA) if k > 1 else a
    n = cv2.GaussianBlur(s(X * w[..., None]), (0, 0), sig / k); d = cv2.GaussianBlur(s(w), (0, 0), sig / k); o = n / np.maximum(d, 1e-4)[..., None]
    return cv2.resize(o, (X.shape[1], X.shape[0]), interpolation=cv2.INTER_LINEAR) if k > 1 else o


def texture(g, S):
    f = front(g); A, L, mm = f['A'], f['L'], f['mm']; h, w = A.shape[:2]; M, ew = E.face_masks((h, w), L); lab = cv2.cvtColor(A, cv2.COLOR_RGB2LAB)
    poly = lambda ids, grow=0: (lambda a: cv2.dilate(a, np.ones((int(grow * ew),) * 2)) if grow else a)(cv2.fillPoly(np.zeros((h, w), np.uint8), [L[ids].astype(np.int32)], 1))
    soft = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s * ew)
    eyes = np.maximum(poly(E.EYE_L), poly(E.EYE_R)); brows = np.maximum(poly(E.BROW_L, .14), poly(E.BROW_R, .14))
    # the lid's make-up: round the eye, more above it, not the eye itself and not the brow
    ring = np.zeros((h, w), np.uint8)
    for ids in (E.EYE_L, E.EYE_R): e = L[ids]; c = e.mean(0); cv2.fillPoly(ring, [((e - c) * [1.30, 2.1] + c - [0, .06 * ew]).astype(np.int32)], 1)
    makeup = np.clip(soft(ring, .05) - soft(eyes, .02) - soft(brows, .04), 0, 1)
    lips = np.clip(soft(poly(E.LIPS), .025) - soft(poly(E.INNER), .02), 0, 1)
    plain = M['skin'] * (1 - M['fold']) * (1 - M['eyebag']) * (1 - np.clip(makeup * 2, 0, 1)) * f['have'] + 1e-4 * f['have']       # the skin to match
    low, ref = blur(lab, 1.0 * mm, f['have']), blur(lab, 7.0 * mm, plain); out = lab.copy(); report = {}
    gap = lambda m, X: float(((ref[..., 0] - X[..., 0]) * m).sum() / m.sum())
    for name, m, k in (('under_eye', M['eyebag'], S['under_eye']), ('smile', M['fold'], S['smile']), ('eye_makeup', makeup, S['eye_makeup'])):
        d = ref - low; dark = np.clip(d[..., :1], 0, None); tint = d * [0, 1, 1]
        was = float((np.clip(ref[..., 0] - low[..., 0], 0, None) * m).sum() / m.sum()); out += k * m[..., None] * (dark * [1, 0, 0] + tint * (dark > 0))
        report[name] = dict(asked=k, darker_than_skin_before=round(was, 2))
    line = np.clip(blur(lab, .9 * mm, f['have'])[..., 0] - lab[..., 0] - .4, 0, 6); out[..., 0] += S['eye_lines'] * line * M['eyebag'] * (1 - np.clip(makeup * 1.5, 0, 1))       # the fine line under the lid
    out[..., 1] += S['blush'] * M['cheek']; out[..., 2] += .35 * S['blush'] * M['cheek']
    out[..., 1:] *= (1 - (1 - S['lips']) * lips * (low[..., 1] > 14))[..., None]                                                  # not the teeth
    after = blur(out, 1.0 * mm, f['have'])
    for name, m in (('under_eye', M['eyebag']), ('smile', M['fold']), ('eye_makeup', makeup)):
        r = report[name]; r['darker_than_skin_after'] = round(float((np.clip(ref[..., 0] - after[..., 0], 0, None) * m).sum() / m.sum()), 2); r['lighter_by'] = round(1 - r['darker_than_skin_after'] / r['darker_than_skin_before'], 3)
    chroma = lambda X, m: float((np.hypot(X[..., 1], X[..., 2]) * m).sum() / m.sum()); report['lips'] = dict(chroma_before=round(chroma(low, lips), 1), chroma_after=round(chroma(after, lips), 1))
    red = lambda X: float((X[..., 1] * M['cheek']).sum() / M['cheek'].sum()); report['cheeks'] = dict(red_before=round(red(low), 1), red_after=round(red(after), 1))
    B = np.clip(cv2.cvtColor(out.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1); D = (B - cv2.cvtColor(lab, cv2.COLOR_LAB2RGB))[f['iy'], f['ix']] * f['seen'][:, None]
    flat = f['src'].astype(np.float32).copy(); flat[f['fi']] = np.clip(flat[f['fi']] + 255 * D, 0, 255); W, H = f['img'].size
    fine = lambda X: float((np.abs(X[..., 0] - blur(X, .35 * mm, f['have'])[..., 0]) * M['skin']).sum() / M['skin'].sum()); report['skin_grain'] = dict(before=round(fine(lab), 3), after=round(fine(out), 3))
    g.set_image(f['ii'], Image.fromarray((flat + .5).astype(np.uint8).reshape(H, W, 3))); return report


def mesh(g, S, points):
    """points: MediaPipe's points on the face's surface (m), found before anything changed"""
    P3 = points; mid = P3[152, 0]; prims = [E.prim(g, n) for n in ('Head', 'Body')]
    Ph = g.acc(prims[0]['attributes']['POSITION']).astype(float); Nh = g.acc(prims[0]['attributes']['NORMAL']).astype(float); tree = cKDTree(Ph)
    def blob(left, right, mm, sig, aim=None):
        """one swelling each side, the same both sides: where, which way, how much, how wide"""
        a, b = P3[left].mean(0), P3[right].mean(0); c = (a * [-1, 1, 1] + [2 * mid, 0, 0] + b) / 2
        n = [(Nh[tree.query_ball_point(q, .006)]).mean(0) for q in (a, b)]; v = (n[0] * [-1, 1, 1] + n[1]) / 2; v = np.array(aim, float) if aim is not None else v; v /= np.linalg.norm(v)
        return [(c, v, mm / 1000, sig), (c * [-1, 1, 1] + [2 * mid, 0, 0], v * [-1, 1, 1], mm / 1000, sig)]
    swell = blob([50, 205, 101], [280, 425, 330], S['cheek'], .0125) + blob([139, 71], [368, 301], S['temple'], .011)
    # one wide, low swelling that runs into the cheek's: narrow ones under each lid looked like eye bags under a side light
    swell += blob([230, 119, 120], [450, 348, 349], S['eye_hollow'] * S['hollow_share'], S['hollow_wide'])
    for l, r in ((149, 378), (150, 379), (136, 365)): swell += blob([l], [r], S['jaw'] * .62, .010, aim=(.8, -.35, .45))
    hold = [(P3[i], S['lid_hold']) for i in E.EYE_L + E.EYE_R] + [(P3[i], .0045) for i in E.NOSE + E.LIPS] + [(P3[i], .0045) for i in E.BROW_L + E.BROW_R]
    def field(Q):
        D = np.zeros_like(Q)
        for c, v, k, s in swell: D += v * (k * np.exp(-((Q - c) ** 2).sum(1) / (2 * s * s)))[:, None]
        D[:, 1] += S['chin'] / 1000 * np.exp(-((Q - P3[152]) ** 2 / np.array([.020, .011, .022]) ** 2).sum(1) / 2)
        keep = np.ones(len(Q))
        for c, s in hold: keep *= 1 - np.exp(-((Q - c) ** 2).sum(1) / (2 * s * s))
        D *= (keep * E.step(Q[:, 2], .010, .030))[:, None]                                  # the face, not the ears or the neck
        D[np.linalg.norm(D, axis=1) < 2e-5] = 0; return D
    moved = {}
    for name, p in zip(('Head', 'Body'), prims):
        P = g.acc(p['attributes']['POSITION']); D = field(P.astype(float)); hit = np.abs(D).sum(1) > 0; N = g.acc(p['attributes']['NORMAL']); I = g.acc(p['indices']).astype(int).reshape(-1, 3)
        X = P.astype(float) + D; N2 = N.astype(float).copy(); N2[hit] = E.carry(N.astype(float), P.astype(float), I, E.geo_normals(X, I), hit)
        Xo, No = P.copy(), N.copy(); Xo[hit] = X[hit]; No[hit] = N2[hit]; g.set_acc(p['attributes']['POSITION'], Xo); g.set_acc(p['attributes']['NORMAL'], No)
        moved[name] = dict(points=int(hit.sum()), of=len(P), largest_mm=round(1000 * float(np.linalg.norm(D, axis=1).max()), 2), lowest_m=round(float(P[hit, 1].min()), 3) if hit.any() else None)
    at = lambda ids: round(1000 * float(np.linalg.norm(field(P3[ids]), axis=1).mean()), 2)
    moved['at'] = dict(cheek=at([50, 280]), eye_hollow=at([230, 450]), temple=at([139, 368]), jaw=at([149, 378]), chin_up=round(1000 * float(field(P3[[152]])[0, 1]), 2), eyes=at(E.EYE_L + E.EYE_R), nose=at(E.NOSE), mouth_corners=at([61, 291]))
    return moved


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('out'); ap.add_argument('--set'); ap.add_argument('--only', choices=('texture', 'mesh')); ap.add_argument('--report'); a = ap.parse_args()
    S = dict(SET, **(json.load(open(a.set)) if a.set else {})); g = E.Glb(a.glb)
    _, _, _, pos, face, ix, iy, _, L = E.face_map(g); fp = pos[face]; P3 = fp[cKDTree(np.c_[ix, iy]).query(L)[1]]; r = dict(settings=S)
    if a.only != 'mesh': r['texture'] = texture(g, S)
    if a.only != 'texture': r['mesh'] = mesh(g, S, P3)
    g.save(a.out); print(json.dumps(r, indent=1))
    if a.report: json.dump(r, open(a.report, 'w'), indent=1)
