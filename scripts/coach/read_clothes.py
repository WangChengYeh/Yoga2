"""A garment from a photo of it, run inside Blender (for its numpy and its picture reader and writer) by scripts/outfit-photo.mjs:

  blender -b --python scripts/coach/read_clothes.py -- <folder> <top|bottom>

In the folder: photo.jpg (upright), person.json { joint: [x, y, sure] } (empty: the garment lies flat or hangs by itself), mask.png (white:
the garment, or who wears it). Out: <kind>.json with its lengths as src/coach/model/wear.js means them (height: 1 the neck, 0 the hips, -1 the
ankles; sleeve: 0 the shoulder, 1 the wrist) and <kind>.webp, the cloth laid out: a top is front | back | sleeve, trousers are front | back.
Where skin, hair or the room shows, cloth is put from beside it. A photo shows the front; the back is made of the cloth at the sides.
"""
import json, os, sys

import bpy
import numpy as np

folder, kind, *more = sys.argv[sys.argv.index('--') + 1:]
# When what is worn counts as clothes, and when a picture is refused: report-server/outfit-rules.json (「把拒絕的criteria獨立一個json file」).
RULE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../report-server/outfit-rules.json'), encoding='utf-8'))['reading']
def load(name):
    i = bpy.data.images.load(os.path.join(folder, name)); w, h = i.size; a = np.empty(w * h * i.channels, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, i.channels)[::-1]
photo = load('photo.jpg')[..., :3].copy(); H, W = photo.shape[:2]; mask = load('mask.png')[..., 0] > .5; person = json.load(open(os.path.join(folder, 'person.json'))); notes = []; N = 384
lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32); clip = np.clip; smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(clip((x - a) / (b - a), 0, 1))
def lab(c):
    l = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4) @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]], np.float32) / np.array([.9505, 1, 1.089], np.float32); f = np.where(l > .008856, np.cbrt(l), 7.787 * l + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
apart = lambda a, b: np.sqrt((((a - b) * np.array([.55, 1, 1])) ** 2).sum(-1))  # light counts less: folds and shade
def well(test, x, y, d=3): return test(at(x, y)) & test(at(x - d, y)) & test(at(x + d, y)) & test(at(x, y - d)) & test(at(x, y + d))  # not at its edge, where skin shows through
at = lambda x, y: photo[clip(np.round(y).astype(int), 0, H - 1), clip(np.round(x).astype(int), 0, W - 1)]; inside = lambda x, y: mask[clip(np.round(y).astype(int), 0, H - 1), clip(np.round(x).astype(int), 0, W - 1)] & (x >= 0) & (x < W) & (y >= 0) & (y < H)
sure = lambda *n: all(person.get(k + '_joint', [0, 0, 0])[2] > .3 for k in n); J = lambda n: np.array(person[n + '_joint'][:2]) * (W, H)
if more:
    # A coach's own picture, dressed anew by an AI (scripts/outfit-job.mjs): its joints are known (scripts/coach/reference.json). Where the Mac sees
    # no person (a cat) or not all of one, they are laid on the outline that came back.
    ref = json.load(open(more[0])); need = ('neck_1', 'left_shoulder_1', 'right_shoulder_1', 'left_upLeg', 'right_upLeg', 'left_leg', 'right_leg', 'left_foot', 'right_foot', 'left_forearm', 'right_forearm', 'left_hand', 'right_hand')
    if not all(person.get(k + '_joint', [0, 0, 0])[2] > .3 for k in need):
        ys, xs = np.nonzero(mask)
        if len(ys) < W * H * RULE['minFigureShare']: raise SystemExit('COACH_FAIL nobody stands out from the background')
        l, r, t, b = np.percentile(xs, .3) / W, np.percentile(xs, 99.7) / W, np.percentile(ys, .3) / H, np.percentile(ys, 99.7) / H; L, T, R, B = ref['box']
        person = {k: [l + (x - L) / (R - L) * (r - l), t + (y - T) / (B - T) * (b - t), 1] for k, (x, y, _) in ref['joints'].items()}; notes.append('the joints were taken from the coach\'s own picture')
worn = sure('neck_1', 'left_shoulder_1', 'right_shoulder_1', 'left_upLeg', 'right_upLeg')
if not worn:  # a pale print is no hole in the garment: what has cloth left, right, above and below is cloth
    o = np.maximum.accumulate; mask = mask | (o(mask, 1) & o(mask[:, ::-1], 1)[:, ::-1] & o(mask, 0) & o(mask[::-1], 0)[::-1])


def filled(cloth, good):
    """every place that is no cloth takes the nearest cloth of its row, then of the rows beside it"""
    out = cloth.copy(); rows = good.sum(1) > 4; x = np.arange(out.shape[1])
    for r in np.nonzero(rows)[0]:
        g = np.nonzero(good[r])[0]; near = g[np.abs(x[:, None] - g[None]).argmin(1)]; far = np.abs(x - near); swing = clip(2 * near - x, g[0], g[-1]); pick = np.where(good[r][swing], swing, near); out[r] = np.where((far > 0)[:, None], cloth[r][pick], cloth[r])
    ok = np.nonzero(rows)[0]
    if not len(ok): raise SystemExit('COACH_FAIL no cloth found in the photo')
    return out[ok[np.abs(np.arange(len(out))[:, None] - ok[None]).argmin(1)]]


def only_cloth(c, keep):
    """the colours of the cloth and its pattern, without what is under it: a body's relief and the light on it are no part of a garment.
    The few colours there are, each place its nearest; of the rest `keep` is left, for folds."""
    p = lab(c); q = (p * np.array([.45, 1, 1])).reshape(-1, 3); rng = np.random.default_rng(5); some = q[rng.choice(len(q), 6000)]; mid = [some[0]]
    for _ in range(5): mid.append(some[np.argmax(np.min([((some - m) ** 2).sum(1) for m in mid], 0))])
    mid = np.array(mid)
    for _ in range(12): who = np.argmin([((some - m) ** 2).sum(1) for m in mid], 0); mid = np.array([some[who == k].mean(0) if (who == k).any() else m for k, m in enumerate(mid)])
    part = np.bincount(np.argmin([((some - m) ** 2).sum(1) for m in mid], 0), minlength=len(mid)) / len(some); mid = mid[part > .008]; part = part[part > .008]; groups = []
    for k in np.argsort(-part):  # shades of one colour are one colour
        g = next((g for g in groups if np.hypot(*(mid[g[0]] - mid[k])[1:]) < 9 and abs(mid[g[0]][0] - mid[k][0]) < 13), None); groups.append([k]) if g is None else g.append(k)
    near = np.argmin([((q - mid[k]) ** 2).sum(1) for k in range(len(mid))], 0); of = {k: i for i, g in enumerate(groups) for k in g if k < len(mid)}; label = np.array([of[k] for k in range(len(mid))])[near].reshape(c.shape[:2]); flat = np.zeros_like(c)
    for i in range(len(groups)):
        on = label == i
        if on.any(): flat[on] = np.median(c[on], 0)
    edge = sum(np.roll(flat, d, a) for d in (-1, 1) for a in (0, 1)) / 4; flat = (flat + edge) / 2; return flat + (c - flat) * keep, label


def back_of(front, label, kind):
    """the back: the front's cloth, round the side seams, without a print that is only on the chest"""
    n = front.shape[1]; side = np.r_[0:int(n * .2), int(n * .8):n]; drawn = np.zeros(label.shape, bool)
    if kind == 'top':
        for k in range(label.max() + 1):
            on = label == k; middle = on[:, int(n * .25):int(n * .75)].mean()
            if .002 < middle and on[:, side].mean() < middle * .15: drawn |= on
        for _ in range(5): drawn = drawn | np.roll(drawn, 1, 0) | np.roll(drawn, -1, 0) | np.roll(drawn, 1, 1) | np.roll(drawn, -1, 1)
    return (filled(front, ~drawn) if drawn.any() else front)[:, ::-1]


shaped = False
rows, U = np.linspace(1, 0, N), (np.arange(N) + .5) / N  # a picture's rows from its top; its columns
if worn:
    neck, hips = J('neck_1'), (J('left_upLeg') + J('right_upLeg')) / 2; sides = sorted(('left', 'right'), key=lambda s: J(s + '_shoulder_1')[0]); half = abs(J('left_shoulder_1')[0] - J('right_shoulder_1')[0]) / 2
    if half < 25: notes.append('the person is small in the photo, or stands sideways')
    trunk = lambda h: neck + (hips - neck) * (1 - h); head_ = J('nose') if sure('nose') else neck + (neck - hips) * .25
    feet = [J(s + '_foot') if sure(s + '_foot') else J(s + '_upLeg') + (J(s + '_leg') - J(s + '_upLeg')) * 2 if sure(s + '_leg') else None for s in sides]; thigh = [(J(s + '_upLeg'), f) for s, f in zip(sides, feet) if f is not None]
    # What is skin (or fur): the colours of the face and the hands here, and, of a coach's own picture, of all that is bare in it.
    ring = np.array([[0, 0], [1, 0], [-1, 0], [0, -1], [.8, -.8], [-.8, -.8]]); face_ = neck + (neck - hips) * .34 if not sure('nose') else head_; known = bool(more) and os.path.exists(os.path.join(folder, 'ref.jpg')); bare = [] if known else [at(*(face_ + d * half * .1)[:, None])[0] for d in ring]  # of a coach's own picture the skin is known from its arms and legs: a face has lips, and a pink top was taken for them
    for s in sides:  # the hand, a little past the wrist, where it is in the picture at all (further out is the wall, and white clothes were taken for it)
        if not known and sure(s + '_hand', s + '_forearm'): bare += [at(*q[:, None])[0] for q in (J(s + '_hand') + (J(s + '_hand') - J(s + '_forearm')) * k for k in (.12, .25)) if inside(q[:1], q[1:])[0]]
    if known:
        own = load('ref.jpg')[..., :3]; RH, RW = own.shape[:2]; R = lambda n: np.array(ref['joints'][n + '_joint'][:2]) * (RW, RH); rat = lambda q: own[int(clip(q[1], 0, RH - 1)), int(clip(q[0], 0, RW - 1))]; rhalf = abs(R('left_shoulder_1')[0] - R('right_shoulder_1')[0]) / 2
        for s in ('left', 'right'):
            bare += [rat(R(s + '_shoulder_1') + (R(s + '_hand') - R(s + '_shoulder_1')) * k + (0, o)) for k in np.linspace(.25, 1.1, 9) for o in (-rhalf * .04, rhalf * .04)] + [rat(R(s + '_upLeg') + (R(s + '_foot') - R(s + '_upLeg')) * k + (o, 0)) for k in np.linspace(.5, 1, 8) for o in (-rhalf * .08, 0, rhalf * .08)]
        rneck, rhips = R('neck_1'), (R('left_upLeg') + R('right_upLeg')) / 2; chest = [rat(rneck + (rhips - rneck) * k + (o * rhalf, 0)) for k in np.linspace(.2, .9, 8) for o in (-.4, 0, .4)]; arm_ = lab(np.array(bare[-40:]))
        if np.percentile([apart(lab(c), arm_).min() for c in chest], 90) < 9: bare += chest + [rat(R('neck_1') + (R('head') - R('neck_1')) * k + (o * rhalf, 0)) for k in np.linspace(1.5, 4, 6) for o in (-.5, 0, .5)]  # it wears nothing there: fur
    skins = lab(np.array(bare)); isskin = lambda c: np.min(np.stack([apart(lab(c), k) for k in skins]), 0); cloth = lambda c: isskin(c) > RULE['skinDistance']
    across = lambda p, w, n=41: at(p[0] + np.linspace(-w, w, n), np.full(n, p[1])); share = lambda p, w, test: float(np.mean(test(across(p, w))))
    def row(h):  # the cloth across the body at a height: how much of it there is, and its colour
        c = across(trunk(h), half * .4) if h >= 0 else np.concatenate([across(a + (f - a) * -h, half * .13) for a, f in thigh]); on = cloth(c); return float(on.mean()), lab(np.median(c[on], 0)) if on.sum() > 4 else None
    # Rows from the shoulders down: a short top ends above the ribs.
    hs = np.linspace(.95, -.5, 146); seen = [row(h) for h in hs]; chest_ = [c for (n, c), h in zip(seen, hs) if h > .45 and n > RULE['clothShare']]; low_ = [c for (n, c), h in zip(seen, hs) if -.14 < h < -.03 and n > RULE['clothShare']]
    ref_top = np.median(chest_, 0) if len(chest_) > RULE['minTopRows'] else None; ref_low = np.median(low_, 0) if len(low_) > RULE['minBottomRows'] else None; same = ref_top is not None and ref_low is not None and apart(ref_top, ref_low) < 9
    if (kind == 'top' and ref_top is None) or (kind == 'bottom' and ref_low is None):
        reason = 'no top is worn in the picture' if kind == 'top' else 'no trousers are worn in the picture'
        if not more: raise SystemExit('COACH_FAIL ' + reason)  # outfit-photo asks for this particular garment
        print('CLOTHES_ABSENT', kind, reason, flush=True)  # the host checks both garments
        raise SystemExit(0)
    # Where the top ends: from there down it is the trousers' colour, or skin, for good.
    below = [n < .5 or (ref_low is not None and c is not None and (apart(c, ref_low) < 10 or (ref_top is not None and apart(c, ref_low) < apart(c, ref_top)))) for n, c in seen]; last = max((k for k in range(len(hs)) if not below[k] and hs[k] > -.3), default=None); first = next((k for k, (n, c) in enumerate(seen) if n > .5), 0); gap = next((k for k in range(first + 3, len(hs) - 3) if hs[k] > .02 and all(n < .5 for n, c in seen[k:k + 4])), None)
    hem_ = (hs[min(last + 1, len(hs) - 1)] if last is not None else .1) if not same else hs[gap] if gap is not None else .1  # under the lowest row of the top's own colour: a print the colour of skin makes holes higher up
    waist_ = next((hs[k] for k in range(len(hs)) if hs[k] <= hem_ + .001 and seen[k][0] > .5), 0.) if ref_low is not None else 0.; waist_ = float(clip(waist_ + (.04 if hem_ - waist_ < .03 else 0), .05, .45))
    if same and gap is None: notes.append('the top and the trousers are of one colour: where the top ends was not seen, the hips were taken')
    TOP = LOW = cloth
    # 形狀 (issue 1016: 「quality 不夠好」: a strap top came out as a winged vest): of a coach's own picture the garment's outline is taken as it is, a
    # mask beside the cloth (white: cloth). What the coach herself wears there is added to it, so her own clothes never show from under the new ones.
    def grown(m, r, up=None):  # wider by r places to the sides and `up` rows up and down (padded: nothing comes round from the other edge)
        up = r if up is None else up; big = np.pad(m, max(r, up)); out = np.zeros_like(big); p_ = max(r, up)
        for a in range(-up, up + 1):
            for b in range(-r, r + 1): out |= np.roll(np.roll(big, a, 0), b, 1)
        return out[p_:-p_, p_:-p_]
    # Her own clothes are painted on her a little off where her picture has them (3 or 4 in 100 of her trunk): that much further.
    off = lambda span: int(np.ceil(.04 / (span / N)))
    def cleaned(m, r=2):  # without the specks: what is left after taking r places off all round, grown back
        big = np.pad(m, r); out = np.ones_like(big)
        for a in range(-r, r + 1):
            for b in range(-r, r + 1): out &= np.roll(np.roll(big, a, 0), b, 1)
        return grown(out[r:-r, r:-r], r) & m
    def round_her(m):  # cloth that reaches the side of the body goes on round it: to the sheet's edge
        out = m.copy(); n = m.shape[1]
        for r in np.nonzero(m.any(1))[0]: on = np.nonzero(m[r])[0]; out[r, :on[0]] |= on[0] < n * .3; out[r, on[-1]:] |= on[-1] > n * .7
        return out
    def behind(m):  # a back is not cut out at the neck as a front is: each row whole, from side to side
        out = m.copy()
        for r in np.nonzero(m.any(1))[0]: on = np.nonzero(m[r])[0]; out[r, on[0]:on[-1] + 1] = True
        return out
    shaped = known; soft = lambda m: sum(np.roll(np.roll(m.astype(np.float32), a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9
    if shaped:
        rneck, rhips = R('neck_1'), (R('left_upLeg') + R('right_upLeg')) / 2; rsides = sorted(('left', 'right'), key=lambda q: R(q + '_shoulder_1')[0]); rthigh = [(R(q + '_upLeg'), R(q + '_foot')) for q in rsides]; rtrunk = lambda h: rneck + (rhips - rneck) * (1 - h)
        rat2 = lambda x, y: own[clip(np.round(y).astype(int), 0, RH - 1), clip(np.round(x).astype(int), 0, RW - 1)]; hers = lambda x, y: cloth(rat2(x, y)) & (rat2(x, y).sum(-1) < 2.9)  # not the white wall behind her
        def rrow(h):
            pts = [(rtrunk(h), rhalf * .4)] if h >= 0 else [(a + (f - a) * -h, rhalf * .13) for a, f in rthigh]; c = np.concatenate([rat2(q[0] + np.linspace(-w, w, 41), np.full(41, q[1])) for q, w in pts]); on = cloth(c) & (c.sum(-1) < 2.9); return float(on.mean()), lab(np.median(c[on], 0)) if on.sum() > 4 else None
        rseen = [rrow(h) for h in hs]; like = lambda lo, hi: (lambda cs: np.median(cs, 0) if len(cs) > 2 else None)([c for (n, c), h in zip(rseen, hs) if lo < h < hi and n > .5])
        her_top, her_low = like(.45, 1), like(-.14, -.03); marks = lambda col: [h for (n, c), h in zip(rseen, hs) if col is not None and n > .5 and c is not None and apart(c, col) < 12]
        her_hem = min([h for h in marks(her_top) if h > -.1], default=1.05); her_waist = max([h for h in marks(her_low) if h < .5], default=-1.); her_length = -min([h for h in marks(her_low)], default=0.)
        # Where skin shows between her top and her trousers, each ends there, whatever the colour of its hem.
        thin = [n < .3 for n, c in rseen]; k0 = next((k for k, (n, c) in enumerate(rseen) if n > .5), None); crotch = int(np.argmin(np.abs(hs + .05)))
        if k0 is not None: end = next((k for k in range(k0, len(hs)) if thin[k]), None); her_hem = float(hs[end]) if end is not None and hs[end] > .0 else her_hem
        if rseen[crotch][0] > .5: top_ = next((k for k in range(crotch, -1, -1) if thin[k]), None); her_waist = float(hs[top_]) if top_ is not None and hs[top_] < .6 else her_waist
        def wider(p, q):  # across the body at one place: this picture's width over her own picture's (both in shoulders' widths)
            run = lambda test, c, w: sum(next((k for k in range(1, int(w * 3)) if not test(c[0] + d * k, c[1])), int(w * 3)) for d in (-1, 1)) / w
            return run(lambda x, y: bool(inside(np.array([x]), np.array([y]))[0]), p, half) / max(run(lambda x, y: bool(rat2(np.array([x]), np.array([y])).sum() < 2.9), q, rhalf), 1e-6)
        slack = lambda ratio: round(float(clip((ratio - 1.06) / .4, 0, 1)), 2)
        between = (her_hem + her_waist) / 2 if her_waist > -1 and her_hem < 1.05 and her_waist < her_hem else her_hem - .02 if her_hem < 1.05 else her_waist + .02  # her top above this height, her trousers below
    if kind == 'top':
        hem = hem_
        ns = np.linspace(1.08, .6, 97); deep = next((h for h in ns if share(trunk(h), half * .05, TOP) > .5), .9); wide = next((w for w in np.linspace(.15, .75, 25) if np.mean([TOP(at(*(trunk(.97) + (s * w * half, 0))[:, None]))[0] for s in (-1, 1)]) > .5), .5)
        sleeves = []
        for s in sides:
            if not sure(s + '_forearm', s + '_hand'): continue
            a, e, h_ = J(s + '_shoulder_1'), J(s + '_forearm'), J(s + '_hand'); la, lb = np.hypot(*(e - a)), np.hypot(*(h_ - e)); f = np.linspace(0, 1, 101); p = [a + (e - a) * (t * (la + lb) / la) if t * (la + lb) < la else e + (h_ - e) * ((t * (la + lb) - la) / lb) for t in f]
            on = np.array([np.mean(TOP(at(q[0] + np.linspace(-3, 3, 5), q[1] + np.linspace(-3, 3, 5)))) > .5 for q in p]); k = np.convolve(on[3:], np.ones(7) / 7, 'same') > .5; sleeves.append((float(f[3:][np.argmin(k)]) if not k.all() else 1., p, la + lb))
        sleeve = max((x[0] for x in sleeves), default=0); sleeve = 0 if sleeve < .12 else sleeve
        lengths = dict(hem=round(float(hem), 3), sleeve=round(sleeve, 2), neck=round(float(clip(1.03 - deep, 0, .3)), 3), wide=round(float(clip(wide, .2, .6)), 2)); worn_hem = hem
        if shaped: hem = float(clip(min(hem, her_hem) - .02, .02, .40)); lengths.update(hem=round(hem, 3), neck=-.04, shaped=1, loose=slack(np.median([wider(trunk(q), rtrunk(q)) for q in (.25, .35, .45) if q > worn_hem] or [1])))  # the sheet reaches as far down as either top; the mask says where cloth is
        h = hem + (1.05 - hem) * rows; X = (U - .5) / .42; px = np.array([trunk(min(q, 1.)) for q in h]); x = px[:, :1] + X[None] * half; y = np.repeat(px[:, 1:], N, 1) - (np.maximum(h, 1.) - 1)[:, None] * np.hypot(*(hips - neck)); c = at(x, y); got = inside(x, y) & well(TOP, x, y); o = np.maximum.accumulate; got = got | (inside(x, y) & o(got, 1) & o(got[:, ::-1], 1)[:, ::-1] & o(got, 0) & o(got[::-1], 0)[::-1])
        if shaped: got = got & (h >= worn_hem - .01)[:, None]; rp = np.array([rtrunk(min(q, 1.)) for q in h]); xr = rp[:, :1] + X[None] * rhalf; yr = np.repeat(rp[:, 1:], N, 1) - (np.maximum(h, 1.) - 1)[:, None] * np.hypot(*(rhips - rneck)); both = cleaned(got) | grown(cleaned(hers(xr, yr) & (h >= between)[:, None], 3), 6, off(1.05 - hem)); under = h < .78; both[under] = round_her(both[under]); mask_ = soft(both); back_ = soft(behind(both))  # round the body under the arms only: at the shoulders a strap is a strap
        front = filled(c, got)  # skin's colour with cloth on all four sides is a print
        if sleeve and sleeves:
            _, p, long = max(sleeves, key=lambda q: q[0]); p = np.array(p); t = (1 - rows) * sleeve * 100; line = np.stack([np.interp(t, np.arange(101), p[:, i]) for i in (0, 1)], 1); d = np.gradient(line, axis=0); d = d / np.maximum(np.hypot(*d.T), 1e-6)[:, None]; o = np.stack([-d[:, 1], d[:, 0]], 1); w = (U - .5) * half * .62
            x, y = line[:, :1] + o[:, :1] * w[None], line[:, 1:] + o[:, 1:] * w[None]; c = at(x, y); arm = filled(c, inside(x, y) & well(TOP, x, y))
        else: arm = np.repeat(front[:, N // 5:N // 5 + 4].mean((0, 1), keepdims=True), N, 0).repeat(N, 1)
    else:
        if ref_low is None: raise SystemExit('COACH_FAIL the legs are not in the photo')
        waist = waist_; ends = []
        for a, f in thigh: t = np.linspace(.05, 1, 96); on = np.array([share(a + (f - a) * q, half * .12, LOW) > .5 for q in t]); k = np.convolve(on, np.ones(5) / 5, 'same') > .5; ends.append(float(t[np.argmin(k)]) if not k.all() else 1.)
        length = max(ends); lengths = dict(waist=round(float(waist), 3), length=round(float(clip(length, .1, .97)), 2)); worn_waist = waist
        if shaped: waist = float(clip(max(waist, her_waist) + .02, .27, .45)); length = float(clip(max(length, her_length, .32) + .02, .32, .97)); lengths.update(waist=round(waist, 3), length=round(length, 2), shaped=1, loose=slack(np.median([wider(a + (f - a) * q, ra + (rf - ra) * q) for (a, f), (ra, rf) in zip(thigh, rthigh) for q in (.2, .3) if q < length] or [1])))
        h = -length + (waist + length) * rows; X = (U - .5) / .38; left, right = thigh[0], thigh[1]
        side_ = U * 2 - 1; own_ = (np.sin(np.where(side_ < 0, side_ + .5, side_ - .5) * np.pi) * .34 * half)[None]; t = clip(-h, 0, 1)[:, None]; leg = np.where(X[None] < 0, left[0][0] + (left[1][0] - left[0][0]) * t, right[0][0] + (right[1][0] - right[0][0]) * t) + own_; legy = np.where(X[None] < 0, left[0][1] + (left[1][1] - left[0][1]) * t, right[0][1] + (right[1][1] - right[0][1]) * t)
        up = np.array([trunk(q) for q in np.maximum(h, 0)]); k = smooth(.02, .16, -h)[:, None]; x = (up[:, :1] + X[None] * half) * (1 - k) + leg * k; y = np.repeat(up[:, 1:], N, 1) * (1 - k) + legy * k; c = at(x, y); got = inside(x, y) & well(LOW, x, y)
        if shaped:
            # The shape: each leg whole from side to side and round its sides (a stripe the colour of skin is no hole).
            got = got & (h <= min(worn_waist, hem_) + .01)[:, None]; rl, rr = rthigh; rleg = np.where(X[None] < 0, rl[0][0] + (rl[1][0] - rl[0][0]) * t, rr[0][0] + (rr[1][0] - rr[0][0]) * t) + own_ / half * rhalf; rlegy = np.where(X[None] < 0, rl[0][1] + (rl[1][1] - rl[0][1]) * t, rr[0][1] + (rr[1][1] - rr[0][1]) * t)
            rup = np.array([rtrunk(q) for q in np.maximum(h, 0)]); xr = (rup[:, :1] + X[None] * rhalf) * (1 - k) + rleg * k; yr = np.repeat(rup[:, 1:], N, 1) * (1 - k) + rlegy * k; both = cleaned(got); half_ = N // 2; both[:, :half_] = round_her(behind(both[:, :half_])); both[:, half_:] = round_her(behind(both[:, half_:])); both = both | grown(cleaned(hers(xr, yr) & (h <= between)[:, None], 3), 6, off(waist + length)); both[h > -.04] = round_her(behind(both[h > -.04])); mask_ = soft(both); back_ = soft(behind(both) if False else both)
        front = filled(c, got)
else:
    # By itself: its outline. Lengths are told in its own width, as a coach's are in hers (her trunk is 1.45 shoulders' widths long, her arm too, her leg 2.4).
    ys = np.nonzero(mask.sum(1) > W * .02)[0]; top_, end = ys[0], ys[-1]; tall = end - top_; runs = lambda r: (lambda e: list(zip(e[::2], e[1::2])))(np.nonzero(np.diff(np.concatenate([[0], mask[r].astype(int), [0]])))[0]); good = lambda c: np.ones(c.shape[:-1], bool)
    if kind == 'top':
        low = [max(runs(r), key=lambda e: e[1] - e[0]) for r in range(int(end - tall * .35), int(end - tall * .04))]; width = float(np.median([b - a for a, b in low])); cx = float(np.median([(a + b) / 2 for a, b in low])); collar = np.nonzero(mask[:, int(cx)])[0][0]; shoulder = min(np.nonzero(mask[:, int(clip(cx + s * width * .26, 0, W - 1))])[0][0] for s in (-1, 1))
        unit = width * .95 * 1.45; hem = 1.05 - (end - shoulder) / unit; tips = []
        yy, xx = np.nonzero(mask)
        for s in (-1, 1):
            on = (xx - cx) * s > width * .56; o = np.array([cx + s * width * .47, shoulder + width * .10])
            if on.sum() > width * width * .01: far = np.hypot(xx[on] - o[0], yy[on] - o[1]); far_ = np.percentile(far, 99); k = far > far_ * .93; tips.append((float(far_ / unit), o, np.array([xx[on][k].mean(), yy[on][k].mean()])))
        sleeve = max((t[0] for t in tips), default=0); sleeve = 0 if sleeve < .12 else min(1, sleeve); lengths = dict(hem=round(hem, 3), sleeve=round(sleeve, 2), neck=round(float(clip((collar - shoulder) / unit - .02, -.02, .3)), 3), wide=.42, loose=.3)
        y = shoulder + (1 - rows) * (end - shoulder - 2); X = (U - .5) / .42; x = cx + X[None] * width / 2 * np.ones((N, 1)); yy_ = np.repeat(y[:, None], N, 1); edge = np.abs(X)[None] < .97; c = at(x, yy_); front = filled(c, inside(x, yy_) & inside(x - 4, yy_) & inside(x + 4, yy_) & edge)
        if sleeve and tips: _, o, e = max(tips, key=lambda t: t[0]); d = e - o; long = np.hypot(*d); d = d / long; n_ = np.array([-d[1], d[0]]); t = (1 - rows) * long * .97; w = (U - .5) * width * .34; x, y = o[0] + d[0] * t[:, None] + n_[0] * w[None], o[1] + d[1] * t[:, None] + n_[1] * w[None]; c = at(x, y); arm = filled(c, inside(x, y))
        else: arm = np.repeat(front[:, N // 5:N // 5 + 4].mean((0, 1), keepdims=True), N, 0).repeat(N, 1)
    else:
        first = max(runs(int(top_ + tall * .05)), key=lambda e: e[1] - e[0]); width = first[1] - first[0]; split = next((r for r in range(int(top_ + tall * .15), end) if len([e for e in runs(r) if e[1] - e[0] > width * .12]) > 1), None)
        if split is None: split = top_ + int(tall * .45); notes.append('no two legs seen: a skirt is worn as trousers')
        rise = split - top_; waist = .29; legs_ = (end - split) / (width * 1.0); length = clip(legs_ / 2.35 + .06, .1, .97); foot = [max(runs(r), key=lambda e: e[1] - e[0]) for r in range(int(end - tall * .08), int(end - tall * .02)) if runs(r)]; legw = float(np.median([b - a for a, b in foot])) / width; lengths = dict(waist=waist, length=round(float(length), 2), loose=round(float(clip((legw - .28) / .45, 0, 1)), 2)); X = (U - .5) / .38; c = np.zeros((N, N, 3), np.float32); ok = np.zeros((N, N), bool); hh = -length + (waist + length) * rows
        for r, h in enumerate(hh):
            if h > -.06: y = top_ + 3 + (waist - h) / (waist + .06) * rise; a, b = max(runs(int(clip(y, top_ + 2, end))), key=lambda e: e[1] - e[0]); x = (a + b) / 2 + X / 1.22 * (b - a) / 2 * .97
            else:
                y = split + (-.06 - h) / (length - .06 + 1e-6) * (end - split - 3); two = sorted(sorted(runs(int(clip(y, top_ + 2, end))), key=lambda e: e[0] - e[1])[:2]); two = two if len(two) == 2 else [(two[0][0], (two[0][0] + two[0][1]) // 2), ((two[0][0] + two[0][1]) // 2, two[0][1])]
                side_ = U * 2 - 1; x = np.where(side_ < 0, (two[0][0] + two[0][1]) / 2 + np.sin((side_ + .5) * np.pi) / 2 * (two[0][1] - two[0][0]) * .94, (two[1][0] + two[1][1]) / 2 + np.sin((side_ - .5) * np.pi) / 2 * (two[1][1] - two[1][0]) * .94)
            c[r] = at(x, np.full(N, y)); ok[r] = inside(x, np.full(N, y))
        front = filled(c, ok)

# Worn: the light and shade of the body under it are no part of the cloth (the coach is lit again where she stands): little of it is kept.
raw = front; front, label = only_cloth(raw, .2 if worn else .85); flat = only_cloth(raw, 0)[0]
if kind == 'top': arm = only_cloth(arm, .2 if worn else .85)[0] if lengths['sleeve'] else np.broadcast_to(np.median(front.reshape(-1, 3), 0), arm.shape)
if worn and label.max() > 0: notes.append('read from somebody wearing it: where the cloth is in folds its pattern may be broken; a photo of it lying flat is better')
gain = float(clip(.93 / max(np.percentile(lum(photo.reshape(-1, 3)[::7]), 97), .05), 1, 1.3)); parts = [front, back_of(flat if worn else front, label, kind)] + ([arm] if kind == 'top' else [])
if worn and shaped: parts += [np.repeat(m[..., None], 3, 2) / gain for m in ((mask_, back_) if kind == 'top' else (mask_,))]  # the shape: white where there is cloth
sheet = np.ones((N, N * len(parts), 4), np.float32); sheet[..., :3] = clip(np.concatenate(parts, 1) * gain, 0, 1)
i = bpy.data.images.new('cloth', sheet.shape[1], N); i.pixels.foreach_set(sheet[::-1].ravel()); i.filepath_raw = os.path.join(folder, f'{kind}.webp'); i.file_format = 'WEBP'; bpy.context.scene.render.image_settings.quality = 82; i.save(quality=82)
json.dump({'lengths': lengths, 'worn': bool(worn), 'notes': notes}, open(os.path.join(folder, f'{kind}.json'), 'w'), indent=1, default=float)
print('CLOTHES_OK', json.dumps(lengths, default=float), notes)
