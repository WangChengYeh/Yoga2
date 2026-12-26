"""A pet's recipe from its photo, run inside Blender (for its numpy and its picture reader) by scripts/coach-photo.mjs:

  blender -b --python scripts/coach/read_photo.py -- <folder>

In the folder: photo.jpg (upright), points.json { left_eye, right_eye, nose, left_ear_top, … : [x, y, sure] } 0 to 1 from the top left,
and mask.png (white: the animal) when there is one. Out: read.json { colors, pattern, shape, notes } and face.png, the face level,
its eyes always at the same two places. Everything is measured in the face's own frame: the middle of the eyes is 0, the
distance between them 1, u to the picture's right, w down towards the nose.
"""
import json, os, sys

import bpy
import numpy as np

folder = sys.argv[sys.argv.index('--') + 1]
def load(name):
    i = bpy.data.images.load(os.path.join(folder, name)); w, h = i.size; a = np.empty(w * h * i.channels, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, i.channels)[::-1]
photo = load('photo.jpg')[..., :3].copy(); H, W = photo.shape[:2]; points = json.load(open(os.path.join(folder, 'points.json')))
mask = load('mask.png')[..., 0] if os.path.exists(os.path.join(folder, 'mask.png')) else None
notes = []; px = lambda n: np.array(points[n][:2], float) * (W, H); sure = lambda n: n in points and points[n][2] > .3
eyes = sorted([px('left_eye'), px('right_eye')], key=lambda p: p[0]); nose = px('nose'); mid = (eyes[0] + eyes[1]) / 2; U = eyes[1] - eyes[0]; E = float(np.hypot(*U)); U = U / E; D = np.array([-U[1], U[0]]); D = D if (nose - mid) @ D > 0 else -D
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def sample(img, u, w):
    """the picture at places of the face's frame, between its pixels"""
    p = mid + E * (np.asarray(u)[..., None] * U + np.asarray(w)[..., None] * D); x, y = np.clip(p[..., 0], 0, W - 1.01), np.clip(p[..., 1], 0, H - 1.01); i, j = x.astype(int), y.astype(int); f, g = x - i, y - j
    if img.ndim == 3: f, g = f[..., None], g[..., None]
    return img[j, i] * (1 - f) * (1 - g) + img[j, i + 1] * f * (1 - g) + img[j + 1, i] * (1 - f) * g + img[j + 1, i + 1] * f * g


def inside(u, w): return np.ones(np.shape(u), bool) if mask is None else sample(mask, u, w) > .5
def patch(u, w, ru, rw, n=70):
    a, b = np.meshgrid(np.linspace(u - ru, u + ru, n), np.linspace(w - rw, w + rw, n)); on = (((a - u) / ru) ** 2 + ((b - w) / rw) ** 2 < 1) & inside(a, b); return sample(photo, a[on], b[on])


lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
sat = lambda c: (c.max(-1) - c.min(-1)) / np.maximum(c.max(-1), 1e-3)
# How much darker than by day the photo is: its light places ought to be nearly white. A dark room's photo is lifted, a black cat by day is not.
gain = float(np.clip(.93 / max(np.percentile(lum(photo.reshape(-1, 3)[::7]), 97), .05), 1, 1.35)); hexa = lambda c: '#' + ''.join(f'{int(round(float(np.clip(x, 0, 1)) * 255)):02x}' for x in c)
band = lambda c, lo, hi: (lambda l: c[(l >= np.percentile(l, lo)) & (l <= np.percentile(l, hi))].mean(0))(lum(c))
drop = float((nose - mid) @ D / E)  # how far under the eyes the nose is

# ---- colours ----
furry = np.concatenate([patch(-.95, .25, .25, .25), patch(.95, .25, .25, .25), patch(0, -.62, .5, .22), patch(-.75, -.45, .25, .2), patch(.75, -.45, .25, .2)])
# Fur is full of light on the tips of its hairs and of the room's grey in its shade: its colour is in the hairs between, the more coloured half of them.
def hair(c, lo, hi): l = lum(c); c = c[(l >= np.percentile(l, lo)) & (l <= np.percentile(l, hi))]; return c[sat(c) >= np.percentile(sat(c), 55)].mean(0)
fur = hair(furry, 50, 88); dark = hair(np.concatenate([patch(0, -.62, .5, .22), patch(-1., .1, .2, .3), patch(1., .1, .2, .3)]), 6, 24)
pale_ = np.concatenate([patch(-.22, drop + .28, .2, .14), patch(.22, drop + .28, .2, .14), patch(0, drop + .55, .2, .14), patch(0, drop + 1.5, .5, .5)]); light = band(pale_, 75, 93)
# An iris: coloured, inside the eye, neither its dark pupil nor what is mirrored in it. A window mirrors blue: blue is the eye's own only when much of the eye is.
def hue(c): hi, lo = c.max(-1), c.min(-1); d = np.maximum(hi - lo, 1e-4); r, g, b = c[..., 0], c[..., 1], c[..., 2]; return np.where(hi == r, ((g - b) / d) % 6, np.where(hi == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
eyeballs = np.concatenate([patch(s, .01, .20, .14) for s in (-.5, .5)]); h_, l_, s_ = hue(eyeballs), lum(eyeballs), sat(eyeballs); lit = (l_ > .07) & (l_ < .78)
look = patch(0, drop, .12, .10); hn_ = hue(look); pink = look[((hn_ > 330) | (hn_ < 17)) & (lum(look) > .22) & (sat(look) > .12) & (sat(look) < .62)]  # its skin: pink, where the fur round it is orange or grey
snout = band(pink, 35, 90) if len(pink) > .04 * len(look) else band(look, 8, 35); skin = len(pink) > .04 * len(look)
blue = lit & (h_ > 175) & (h_ < 265) & (s_ > .18) & (l_ > .2); hf_, sf_ = float(hue(fur[None])[0]), float(sat(fur)); warm = lit & (h_ > 22) & (h_ < 170) & (s_ > .38) & ((np.abs(h_ - hf_) > 11) | (s_ > sf_ + .2))  # not the fur of the lids
iris = eyeballs[blue] if blue.mean() > .18 and blue.mean() > 2 * warm.mean() else eyeballs[warm] if warm.mean() > .03 else eyeballs[blue] if blue.mean() > .30 else None
if iris is None: eye = np.array([.66, .48, .17]); notes.append('eyes: no colour to be seen (wide pupils or shade): amber was taken')
else: eye = iris[(lum(iris) >= np.percentile(lum(iris), 55))]; eye = eye[sat(eye) >= np.percentile(sat(eye), 30)].mean(0)
fur, dark, light, snout, eye = (np.clip(c * gain, 0, 1) for c in (fur, dark, light, snout, eye))
import colorsys
hsv = lambda c: np.array(colorsys.rgb_to_hsv(*map(float, np.clip(c, 0, 1)))); rgb = lambda h, s, v: np.array(colorsys.hsv_to_rgb(float(h), float(np.clip(s, 0, 1)), float(np.clip(v, 0, 1))))
# Indoors a coat looks greyer and darker than by day: a coloured one is taken a little more coloured and brighter; a grey, black or white one stays.
h, s0, v0 = hsv(fur); coat = float(smooth(.18, .40, s0)); fur = rgb(h, s0 * (1 + .32 * coat), v0 * (1 + .08 * coat)); hd, sd, vd = hsv(dark); dark = rgb((h - .014) % 1 if coat > .5 else hd, sd * (1 + .12 * coat), vd * (1 + .25 * coat))
hl, sl, vl = hsv(light); hf, sf, vf = hsv(fur); light = rgb(hf, min(sl, sf * .42), np.clip(max(vl * 1.12, vf * 1.14), 0, .95))
# Not every cat is white round its mouth: how much paler it is there than on the cheeks and the forehead.
paler = float(np.median(lum(np.concatenate([patch(-.22, drop + .28, .2, .14), patch(.22, drop + .28, .2, .14), patch(0, drop + .55, .2, .14)]))) / max(np.median(lum(furry)), .02)); light = fur + (light - fur) * (.45 + .55 * float(smooth(1.0, 1.5, paler)))
he, se, ve = hsv(eye); eye = rgb(he, max(se, .45), max(ve, .62)); hn, sn, vn = hsv(snout); snout = rgb(hn, np.clip(sn, .28, .40), max(vn, .82)) if skin and sn > .2 else snout  # pink skin, in the shade of the muzzle; a grey cat's nose is grey
if not skin: notes.append('nose: no pink to be seen, so a dark one; look at the photo')

# ---- stripes: across the forehead, hair by hair averaged away ----
a, b = np.meshgrid(np.linspace(-.55, .55, 160), np.linspace(-.85, -.42, 60)); rows = np.where(inside(a, b), lum(sample(photo, a, b)), np.nan); line = np.nanmean(rows, 0); line = np.convolve(line, np.ones(5) / 5, 'valid'); slow = np.polyval(np.polyfit(np.arange(len(line)), line, 2), np.arange(len(line)))
stripes = float(np.std(line - slow) / max(np.mean(line), .25)); tabby = stripes > .028
if not tabby: dark = fur * .72
elif lum(dark) > .72 * lum(fur): dark = dark * (.72 * lum(fur) / lum(dark))
if .02 < stripes < .04: notes.append(f'stripes: faint ({stripes:.3f}); look whether it is tabby or plain')

# ---- shape ----
# The numbers of a recipe are turned back from what they do in make_animal.py (its eyes are .146 m apart).
shape = {'flat': float(np.clip(.9 - (drop - .29) * 2.4, 0, 1))}
# An eye's opening: what differs from the fur round it, how high for its width.
open_ = []
for s in (-.5, .5):
    a, b = np.meshgrid(np.linspace(s - .30, s + .30, 121), np.linspace(-.28, .28, 113)); c = sample(photo, a, b); ring = c[(np.hypot(a - s, b) > .24)]; around = np.median(ring, 0); far = np.abs(c - around).sum(-1) + .8 * np.clip(lum(around) * .62 - lum(c), 0, 1); on = far > np.percentile(far, 78)
    seen = np.zeros_like(on); j, i = np.unravel_index(np.argmax(np.where(np.hypot(a - s, b) < .09, far, 0)), far.shape); todo = [(j, i)]
    while todo:
        j, i = todo.pop()
        if 0 <= j < on.shape[0] and 0 <= i < on.shape[1] and on[j, i] and not seen[j, i] and np.hypot(a[j, i] - s, b[j, i]) < .24: seen[j, i] = True; todo += [(j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1)]
    if seen.sum() > 60: yy, xx = np.nonzero(seen); cov = np.cov(np.stack([a[yy, xx], b[yy, xx]])); v_, _ = np.linalg.eigh(cov); open_.append(float(np.sqrt(v_[0] / v_[1])))
shape['lids'] = float(np.clip((.917 - np.mean(open_)) / .59, 0, .6)) if open_ else .25
if mask is not None:
    wide = [];
    for w in np.linspace(.1, .6, 11):
        u = np.linspace(-2.6, 2.6, 521); on = inside(u, np.full_like(u, w)); l = 260
        while l > 0 and on[l]: l -= 1
        r = 260
        while r < 520 and on[r]: r += 1
        wide.append(u[r] - u[l])
    face = float(np.percentile(wide, 70)); shape['cheeks'] = float(np.clip((face - 2.30) / .548, 0, 1))
    tips = []
    for s in (-1, 1):  # an ear's tip: the highest of the animal on that side
        a, b = np.meshgrid(s * np.linspace(.35, 1.9, 120), np.linspace(-2.6, -.3, 180)); on = inside(a, b); top = np.where(on.any(0), b[on.argmax(0), np.arange(on.shape[1])], 0); k = int(np.argmin(top)); tips.append(-float(top[k]))
    ears = max(tips); shape['ears'] = float(np.clip(((ears * .146 - .080) / .124 - .68) / .5, 0, 1)); notes.append(f'face {face:.2f} and ears {ears:.2f} eye distances')
else: shape.update(cheeks=.5, ears=.5); notes.append('cheeks, ears: not measured (no outline of the animal)')
shape.update(plump=.5, tail=.6, eyes=0., mouth=0.); notes.append('plump, tail, eyes, mouth: not read from the photo')
u_tilt = abs(float((nose - mid) @ U / E))
if u_tilt > .22: notes.append('the head is turned sideways: a photo from the front reads better')
if E < 60: notes.append(f'the face is small in the photo ({E:.0f} px between the eyes)')

out = {'colors': {'fur': hexa(fur), 'light': hexa(light), 'dark': hexa(dark), 'eyes': hexa(eye), 'nose': hexa(snout)}, 'pattern': 'tabby' if tabby else 'plain', 'shape': {k: round(x, 2) for k, x in shape.items()}, 'notes': notes, 'measured': {'nose drop': round(drop, 3), 'stripes': round(stripes, 3), 'round the mouth, paler x': round(paler, 2), 'eye open': [round(x, 2) for x in open_], 'of the eyes blue, warm': [round(float(blue.mean()), 2), round(float(warm.mean()), 2)], 'light of the photo x': round(gain, 2)}}
json.dump(out, open(os.path.join(folder, 'read.json'), 'w'), indent=1)
# The face, level: eyes at 35 % and 65 % across, 42 % down.
N = 720; a, b = np.meshgrid((np.arange(N) / N - .5) / .30, (np.arange(N) / N - .42) / .30); face_ = np.ones((N, N, 4), np.float32); face_[..., :3] = np.clip(sample(photo, a, b) * gain, 0, 1)
i = bpy.data.images.new('face', N, N); i.pixels.foreach_set(face_[::-1].ravel()); i.filepath_raw = os.path.join(folder, 'face.png'); i.file_format = 'PNG'; i.save()
print('READ_OK')
