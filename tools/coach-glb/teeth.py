"""issue 1347 (「做，原先的照片的可以不見嗎？」): real teeth and a tongue in a coach's mouth, in place of the teeth her photo
painted between her parted lips. The painted teeth go: that skin sits back as the mouth's dark opening, and MakeHuman's
teeth and tongue (MPFB, CC0) stand in it where the photo had them. She has no jaw bone: the teeth hang on 'Head', and the
lower teeth and the tongue turn in her mouthOpen morph with jaw.py's one turn, the lower lip with them.
usage: teeth.py in.glb out.glb [teeth.obj teeth.png tongue.obj]   (teeth.png is not used: plain colours)   (the model must already have mouthOpen: mouth_open.py)"""
import sys, io, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageFilter
from glb_edit import Glb
from jaw import jaw, turn, head, texture_at, add_target, smooth
MPFB = os.path.expanduser('~/Library/Application Support/Blender/5.1/extensions/.user/user_default/mpfb/data')
TEETH_OBJ, TEETH_PNG, TONGUE_OBJ = (sys.argv[3:6] if len(sys.argv) > 5 else
    (f'{MPFB}/teeth/teeth_base/teeth_base.obj', f'{MPFB}/teeth/teeth_base/teeth.png', os.path.expanduser('~/Documents/Claude/assets/coach_pack/sys/tongue/tongue01/tongue01.obj')))
BACK = .012          # how far the photo's teeth's skin sits back: the opening's depth, m
MOUTH = (52, 20, 26) # the inside of a mouth, where the photo's teeth were painted
UNIT = .1            # MakeHuman's units are decimetres
TONGUE = [.72, .36, .38, 1]

def obj(path):
    """An OBJ as triangles, one point per (position, uv) pair; and each triangle's connected part."""
    v, vt, f = [], [], []
    for l in open(path):
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'f':
            c = [tuple(int(x) - 1 if x else -1 for x in (k.split('/') + ['', ''])[:2]) for k in t[1:]]
            f += [(c[0], c[i], c[i + 1]) for i in range(1, len(c) - 1)]
    keys = {}; tri = np.array([[keys.setdefault(k, len(keys)) for k in face] for face in f], np.int64)
    ks = sorted(keys, key=keys.get); V = np.array(v)[[k[0] for k in ks]]
    UV = np.array(vt)[[k[1] for k in ks]] if vt else np.zeros((len(ks), 2)); UV[:, 1] = 1 - UV[:, 1]     # glTF's v runs down
    parent = list(range(len(v)))                                                            # parts, by shared positions
    def root(a):
        while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for face in f:
        for k in face[1:]: parent[root(k[0])] = root(face[0][0])
    part = np.array([root(face[0][0]) for face in f])
    return V, UV, tri, part

def normals(P, I):
    N = np.zeros_like(P); fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(N, I[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

g = Glb(sys.argv[1]); j = g.j; J = jaw(g); H = head(g)
P = g.acc(H['attributes']['POSITION']).astype(float); px, img, UV = texture_at(g, H); I = g.acc(H['indices']).reshape(-1, 3).astype(np.int64)
line, z_lip = J['line'], J['z_lip']

# 1. The photo's teeth: bright, grey texels between her lips.
near = (np.abs(P[:, 1] - line) < .015) & (P[:, 2] > z_lip - .03) & (np.abs(P[:, 0]) < .04)
red_lips = near & (px[:, 0] - px[:, 1] > 45)
corner = np.abs(P[red_lips, 0] - J['nose'][0]).max()                         # the smile's half width, from the nose's middle
between = near & (np.abs(P[:, 0] - J['nose'][0]) < corner) & (P[:, 1] > P[red_lips, 1].min()) & (P[:, 1] < P[red_lips, 1].max())
painted = between & (px.max(1) - px.min(1) < 45) & (px.mean(1) > 40)          # the gap between her lips: teeth grey-white (spread ~27) and the dark between them; skin and lips spread 58 and up
key = np.round(P / 1e-5).astype(np.int64); _, weld = np.unique(key, axis=0, return_inverse=True); weld = weld.ravel()
core = np.zeros(weld.max() + 1, bool); core[weld[painted]] = True
ring = [core.copy()]                                     # rings out from the painted teeth, over the welded mesh
for _ in range(2):
    nxt = ring[-1].copy(); hit = ring[-1][weld[I]].any(1); nxt[weld[I[hit]].ravel()] = True; ring.append(nxt)
depth = np.where(ring[1][weld], 1.0, np.where(ring[2][weld], .4, 0))   # the opening's sides go straight in at the lips, nothing left in front of the teeth
P2 = P.copy(); P2[:, 2] -= BACK * depth
print('painted teeth points', int(painted.sum()), 'set back', int((depth > 0).sum()), 'x', P[painted, 0].min().round(4), P[painted, 0].max().round(4), 'y', P[painted, 1].min().round(4), P[painted, 1].max().round(4))
g.set_acc(H['attributes']['POSITION'], P2.astype(np.float32))
N = g.acc(H['attributes']['NORMAL']).astype(float); N[depth > 0] = normals(P2, I)[depth > 0]; g.set_acc(H['attributes']['NORMAL'], N.astype(np.float32))

# 2. The painted teeth's texels: the mouth's dark inside. Only the triangles of the set-back skin, only the teeth-coloured texels.
h, w = img.shape[:2]; mask = Image.new('L', (w, h), 0)
from PIL import ImageDraw
d = ImageDraw.Draw(mask)
for t in I[(depth[I] > .5).all(1)]: d.polygon([(UV[k, 0] * w, UV[k, 1] * h) for k in t], fill=255)
m = np.asarray(mask.filter(ImageFilter.MaxFilter(5))) > 0
grey = (img.max(2) - img.min(2) < 45) & (img.mean(2) > 40)
m = m | (np.asarray(mask.filter(ImageFilter.MaxFilter(25))) > 0) & grey     # and the gap's texels just past its points
soft = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255   # all of the set-back skin
print('texels repainted', int(m.sum()))
out = img * (1 - soft) + np.array(MOUTH) * soft
ti = j['materials'][H['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; g.set_image(j['textures'][ti]['source'], Image.fromarray(out.round().astype(np.uint8)))

# 3. The teeth and the tongue, placed by her own mouth: as wide as the painted teeth, the bite on her lips' line, just behind the lips.
TV, TUV, TT, part = obj(TEETH_OBJ); TV = TV * UNIT
centre_x = J['nose'][0]
# MakeHuman's teeth: one piece of gums for both arches, then 32 teeth, the 16 lower ones first (checked: each lower tooth sits below the upper one beside it).
order = sorted(np.unique(part), key=lambda pt: np.flatnonzero(part == pt)[0]); gums, teeth = order[0], order[1:]
assert len(teeth) == 32, f'{len(teeth)} teeth'
mean_y = {pt: TV[TT[part == pt].ravel(), 1].mean() for pt in teeth}; low, up = teeth[:16], teeth[16:]
assert np.mean([mean_y[t] for t in low]) < np.mean([mean_y[t] for t in up]), 'the lower teeth come first'
top_of_lower = np.median([TV[TT[part == t].ravel(), 1].max() for t in low]); foot_of_upper = np.median([TV[TT[part == t].ravel(), 1].min() for t in up])
bite = (top_of_lower + foot_of_upper) / 2
side = sorted((t for t in up if TV[TT[part == t].ravel(), 0].mean() > 0), key=lambda t: -TV[TT[part == t].ravel(), 2].mean())   # one side's upper teeth, front to back
premolars = TV[TT[part == side[3]].ravel(), 0].max()                         # the first premolar's outer side (central, lateral, canine, premolar)
scale = .75 * corner / premolars                                               # the front teeth to the first premolars fill three quarters of her smile
centroid_y = TV[TT, 1].mean(1)
upper_tri = np.isin(part, up) | ((part == gums) & (centroid_y > bite))
z_front_surface = P[painted, 2].max()                                          # where the painted teeth were
y_bite = P[painted, 1].min() + .001                                            # the photo's teeth end just above her lower lip: the upper teeth show there
TALL = 1.2                                                                      # her photo's teeth are longer than MakeHuman's: the gums stay under her lip
place = lambda Q: (Q - np.array([0, bite, TV[:, 2].max()])) * scale * [1, TALL, 1] + np.array([centre_x, y_bite + .001, z_front_surface - .005])
print('teeth scale', round(scale, 3), 'bite at', round(y_bite, 4), 'front z', round(z_front_surface - .005, 4), 'upper triangles', int(upper_tri.sum()), 'of', len(upper_tri))
GV, GUV, GT, _ = obj(TONGUE_OBJ); GV = GV * UNIT
tongue_place = lambda Q: (Q - np.array([0, Q[:, 1].max(), Q[:, 2].max()])) * scale + np.array([centre_x, y_bite - .007, z_front_surface - .015])

head_joint = [i for i, n in enumerate(j['skins'][0]['joints']) if j['nodes'][n].get('name') == 'Head'][0]
def view(data): j['bufferViews'].append({'buffer': 0}); g.views.append(np.ascontiguousarray(data).tobytes()); return len(j['bufferViews']) - 1
def accessor(data, ct, typ, mm=False):
    a = {'bufferView': view(data), 'componentType': ct, 'count': len(data), 'type': typ}
    if mm: a['min'] = data.min(0).tolist(); a['max'] = data.max(0).tolist()
    j['accessors'].append(a); return len(j['accessors']) - 1
def material(name, colour=None, png=None):
    m = {'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': .45 if png else .6, 'baseColorFactor': colour or [1, 1, 1, 1]}}
    if png:
        b = io.BytesIO(); Image.open(png).convert('RGB').resize((512, 512), Image.LANCZOS).save(b, 'PNG')   # the app takes 32 million texture pixels in all; teeth are small on screen; j['images'].append({'bufferView': view(np.frombuffer(b.getvalue(), np.uint8)), 'mimeType': 'image/png', 'name': name})
        j['textures'].append({'sampler': 0, 'source': len(j['images']) - 1}); m['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(j['textures']) - 1}
        m['emissiveTexture'] = {'index': len(j['textures']) - 1}; m['emissiveFactor'] = [.55, .55, .55]   # lit a little from within, like her face (Head: .35): in the mouth's shade the teeth went brown
    j['materials'].append(m); return len(j['materials']) - 1
def add(name, V, UVs, T, mat, opens):
    q = {'attributes': {'POSITION': accessor(V.astype(np.float32), 5126, 'VEC3', True), 'NORMAL': accessor(normals(V, T).astype(np.float32), 5126, 'VEC3'),
                        'TEXCOORD_0': accessor(UVs.astype(np.float32), 5126, 'VEC2'),
                        'JOINTS_0': accessor(np.tile(np.array([head_joint, 0, 0, 0], np.uint8), (len(V), 1)), 5121, 'VEC4'),
                        'WEIGHTS_0': accessor(np.tile(np.array([1, 0, 0, 0], np.float32), (len(V), 1)), 5126, 'VEC4')},
         'indices': accessor(T.astype(np.uint16 if len(V) < 65536 else np.uint32).ravel(), 5123 if len(V) < 65536 else 5125, 'SCALAR'), 'material': mat}
    j['meshes'][0]['primitives'].append(q); add_target(g, q, (turn(V, J) - V) if opens else np.zeros_like(V))
    print(name, len(V), 'points', len(T), 'triangles', 'opens' if opens else 'stays')
def used(V, UVs, T):
    k = np.unique(T); remap = -np.ones(len(V), np.int64); remap[k] = np.arange(len(k)); return V[k], UVs[k], remap[T]
# Inside her face: each tooth goes back, whole, till it is at least 3 mm behind her lips or cheek in front of it (her lips curve
# back faster than MakeHuman's arch: at the corners the teeth stood out of them); the gums point by point.
from scipy.spatial import cKDTree
skin = (depth == 0) & (P[:, 2] > z_lip - .06) & (np.abs(P[:, 1] - line) < .04); tree = cKDTree(P[skin][:, :2]); skin_z = P[skin, 2]
def behind(Q):
    over = np.full(len(Q), -np.inf)
    for k, near_pts in enumerate(tree.query_ball_point(Q[:, :2], .003)):
        if near_pts: over[k] = Q[k, 2] - (skin_z[near_pts].max() - .003)
    return over
TV2 = place(TV); out_of = behind(TV2); pushed = 0
for t in teeth:
    k = np.unique(TT[part == t]); o = out_of[k].max()
    if o > 0: TV2[k, 2] -= o; pushed += 1
g_k = np.unique(TT[part == gums]); TV2[g_k, 2] -= np.clip(out_of[g_k], 0, None)
print('teeth pushed back inside her face', pushed, 'of 32; deepest', round(max(0, out_of.max()) * 1000, 1), 'mm')
place_fitted = TV2
# Plain colours: MakeHuman's teeth picture has grey teeth with their shade drawn in, beside red gums on a see-through ground;
# small on a phone the card mixes them, and the teeth came out brown (the app's own pictures, confirm.jpg).
def plain(name, colour, glow):
    j['materials'].append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': .4, 'baseColorFactor': colour}, 'emissiveFactor': glow}); return len(j['materials']) - 1
mt = plain('Teeth', [.88, .85, .79, 1], [.12, .115, .105]); mgum = plain('Gums', [.78, .42, .45, 1], [.1, .05, .05]); mg = plain('Tongue', TONGUE, [.08, .04, .04])
is_gum = part == gums
add('upper teeth', *used(place_fitted, TUV, TT[upper_tri & ~is_gum]), mt, False)
add('upper gums', *used(place_fitted, TUV, TT[upper_tri & is_gum]), mgum, False)
add('lower teeth', *used(place_fitted, TUV, TT[~upper_tri & ~is_gum]), mt, True)
add('lower gums', *used(place_fitted, TUV, TT[~upper_tri & is_gum]), mgum, True)
add('tongue', tongue_place(GV), GUV, GT, mg, True)
g.save(sys.argv[2]); print('wrote', sys.argv[2])
