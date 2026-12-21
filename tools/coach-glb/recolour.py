"""Luna in new colours (the person, 2026-12-22: 「換髮型和配色」 — Luna looked older than she is): the top, the shorts and
the hair painted in the textures each take another colour, every texel keeping its own light and shade.
  recolour.py in.glb out.glb [--top #rrggbb] [--shorts #rrggbb] [--hair #rrggbb] [--top-was ..] [--shorts-was ..]
A texel belongs to a part by its colour: the top and the shorts by how near their chroma is to the colour they were (the lock's
#f08a96 and #ffd84d), the hair (the head's texture) by being dark and warm, not skin, lips or eyes. The edge is soft: the share
of the new colour follows the nearness, so the hem and the hairline do not get a hard line."""
import argparse, os, sys, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb_edit import Glb

def hexrgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
def chroma(a): s = a.sum(-1, keepdims=True); return a / np.maximum(s, 1)
def lum(a): return a @ np.array([.299, .587, .114])

def by_colour(img, was, new, near=.035, soft=.02):
    """texels whose chroma is within near(+soft) of `was` take `new`, scaled by their light against the part's middle."""
    d = np.linalg.norm(chroma(img) - chroma(was), axis=-1)
    w = np.clip(1 - (d - near) / soft, 0, 1) * (lum(img) > 25)
    ref = np.median(lum(img)[w > .9]) if (w > .9).any() else lum(was)
    out = new * np.clip(lum(img) / ref, .45, 1.35)[..., None]
    return img * (1 - w[..., None]) + out * w[..., None], int((w > .5).sum())

def face_mask(g, size):
    """the head texture's face (forehead below the hairline, eyes, nose, lips, cheeks) as 1, from where each triangle is on her
    head: in front, below the hairline and above the chin. Hair is only looked for outside it (lips and eyes are not hair)."""
    from PIL import ImageDraw
    from jaw import jaw
    j = g.j; H = [q for q in j['meshes'][0]['primitives'] if j['materials'][q['material']]['name'] == 'Head'][0]
    P = g.acc(H['attributes']['POSITION']).astype(float); UV = g.acc(H['attributes']['TEXCOORD_0']).astype(float); I = g.acc(H['indices']).reshape(-1, 3)
    nose = jaw(g)['nose']; C = P[I].mean(1)
    face = (C[:, 1] < nose[1] + HAIRLINE) & (C[:, 1] > nose[1] - .09) & (C[:, 2] > nose[2] - FACE_DEPTH) & (np.abs(C[:, 0] - nose[0]) < FACE_HALF)
    W, Hh = size; m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
    for t in I[face]: d.polygon([(UV[k, 0] * W, UV[k, 1] * Hh) for k in t], fill=255)
    from PIL import ImageFilter
    return np.asarray(m.filter(ImageFilter.GaussianBlur(6))).astype(float) / 255
HAIRLINE, FACE_DEPTH, FACE_HALF = .085, .055, .062   # m from the nose tip: the hairline's height, how deep the face goes back, its half width

def hair(img, new, face):
    """the hair: dark, warm and saturated texels outside the face. Each takes the new colour at its own light; a
    texel that is half hair half skin at the hairline (lighter) changes less."""
    L = lum(img); mx = img.max(-1); mn = img.min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    warm = (img[..., 0] >= img[..., 1]) & (img[..., 1] >= img[..., 2] - 4)
    w = np.clip((150 - L) / 45, 0, 1) * np.clip((sat - .28) / .15, 0, 1) * warm * (1 - face)
    ref = np.median(L[w > .9]); out = new * np.clip(L / ref, .4, 1.4)[..., None]   # its own light, in the new colour
    return img * (1 - w[..., None]) + out * w[..., None], int((w > .5).sum())

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('out')
    ap.add_argument('--top'); ap.add_argument('--top-was', default='#f08a96'); ap.add_argument('--shorts'); ap.add_argument('--shorts-was', default='#ffd84d'); ap.add_argument('--hair')
    a = ap.parse_args(); g = Glb(a.glb); j = g.j
    src = lambda name: j['textures'][[m for m in j['materials'] if m['name'] == name][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
    if a.top or a.shorts:
        i = src('Body'); img = np.asarray(g.image(i).convert('RGB')).astype(float)
        if a.top: img, n = by_colour(img, hexrgb(a.top_was), hexrgb(a.top)); print('top', n)
        if a.shorts: img, n = by_colour(img, hexrgb(a.shorts_was), hexrgb(a.shorts)); print('shorts', n)
        g.set_image(i, Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)))
    if a.hair:
        i = src('Head'); img = np.asarray(g.image(i).convert('RGB')).astype(float)
        img, n = hair(img, hexrgb(a.hair), face_mask(g, (img.shape[1], img.shape[0]))); print('hair', n)
        g.set_image(i, Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)))
    g.save(a.out); print('wrote', a.out)
