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
GUMS_BACK = .003     # the gums sit this far behind the teeth's front: under the lips, not between them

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
    """Smooth normals: points at one place (an OBJ splits them by uv) share theirs, so a tooth is round, not faceted."""
    _, same = np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_inverse=True); same = same.ravel()
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros((same.max() + 1, 3))
    for k in range(3): np.add.at(N, same[I[:, k]], fn)
    N = N[same]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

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
depth = np.where(ring[1][weld], 1.0, 0.0)   # ring 2 stays: the photo pieces' edge meets the skin round it on her face, no gap to see into from below (the person's iPhone, 「黑」)   # the opening's sides go straight in at the lips, nothing left in front of the teeth
P2 = P.copy(); P2[:, 2] -= BACK * depth
print('painted teeth points', int(painted.sum()), 'set back', int((depth > 0).sum()), 'x', P[painted, 0].min().round(4), P[painted, 0].max().round(4), 'y', P[painted, 1].min().round(4), P[painted, 1].max().round(4))
g.set_acc(H['attributes']['POSITION'], P2.astype(np.float32))
N = g.acc(H['attributes']['NORMAL']).astype(float); N0 = N.copy(); N[depth > 0] = normals(P2, I)[depth > 0]; g.set_acc(H['attributes']['NORMAL'], N.astype(np.float32))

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
def add(name, V, UVs, T, mat, opens, nrm=None):
    q = {'attributes': {'POSITION': accessor(V.astype(np.float32), 5126, 'VEC3', True), 'NORMAL': accessor((normals(V, T) if nrm is None else nrm).astype(np.float32), 5126, 'VEC3'),
                        'TEXCOORD_0': accessor(UVs.astype(np.float32), 5126, 'VEC2'),
                        'JOINTS_0': accessor(np.tile(np.array([head_joint, 0, 0, 0], np.uint8), (len(V), 1)), 5121, 'VEC4'),
                        'WEIGHTS_0': accessor(np.tile(np.array([1, 0, 0, 0], np.float32), (len(V), 1)), 5126, 'VEC4')},
         'indices': accessor(T.astype(np.uint16 if len(V) < 65536 else np.uint32).ravel(), 5123 if len(V) < 65536 else 5125, 'SCALAR'), 'material': mat}
    j['meshes'][0]['primitives'].append(q); add_target(g, q, (turn(V, J) - V) * np.asarray(opens, float).reshape(-1, 1) if np.ndim(opens) or opens else np.zeros_like(V))
    print(name, len(V), 'points', len(T), 'triangles', f'{int(np.sum(opens))} open' if np.ndim(opens) else ('opens' if opens else 'stays'))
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
g_k = np.unique(TT[part == gums]); TV2[g_k, 2] -= np.clip(out_of[g_k], 0, None) + GUMS_BACK
print('teeth pushed back inside her face', pushed, 'of 32; deepest', round(max(0, out_of.max()) * 1000, 1), 'mm')
place_fitted = TV2
# Plain colours: MakeHuman's teeth picture has grey teeth with their shade drawn in, beside red gums on a see-through ground;
# small on a phone the card mixes them, and the teeth came out brown (the app's own pictures, confirm.jpg).
def plain(name, colour, glow):
    j['materials'].append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': .4, 'baseColorFactor': colour}, 'emissiveFactor': glow}); return len(j['materials']) - 1
mt = plain('Teeth', [.80, .77, .70, 1], [.05, .048, .044]); mgum = plain('Gums', [.55, .27, .29, 1], [.03, .015, .015]); mg = plain('Tongue', TONGUE, [.08, .04, .04])
is_gum = part == gums
# The upper teeth are her photo's own (「照片牙做成立體牙片」, the person, 2026-12-21): the painted teeth's skin, copied where it
# was, as a piece of its own with the photo's teeth on it, and a back THICK behind it; the face's skin there sits back as the
# mouth's opening (above). From the front she looks as she did; opening her mouth, the lower lip leaves the piece in place.
THICK = .004
sp = H['targets'][0]['POSITION']; acc_t = j['accessors'][sp]
if 'sparse' in acc_t:
    si = np.frombuffer(g.views[acc_t['sparse']['indices']['bufferView']], np.uint32 if acc_t['sparse']['indices']['componentType'] == 5125 else np.uint16)
    sv = np.frombuffer(g.views[acc_t['sparse']['values']['bufferView']], np.float32).reshape(-1, 3); opens_pt = np.zeros(len(P), bool); opens_pt[si[np.linalg.norm(sv, axis=1) > 1e-5]] = True
else: opens_pt = np.linalg.norm(g.acc(sp), axis=1) > 1e-5
lower_lip = (px[:, 0] - px[:, 1] > 45) & (P[:, 1] < line)
strip = I[ring[2][weld[I]].all(1)]                                        # the skin set back for the opening, in place again as it was
k = np.unique(strip); remap = -np.ones(len(P), np.int64); remap[k] = np.arange(len(k)); SP, ST = P[k].copy(), remap[strip]
# Its edge where the skin round it is: that skin's points there are set back (ring 2, above), and with the piece's edge in
# front of them a crack opened onto the dark skin behind, a black line round her teeth on the person's iPhone (web 0.19.100,
# 「嘴巴黑線」; dots in a picture here, a line where the phone smooths the edges). Shared with skin round it: the skin's place.
skin_round = np.zeros(len(P), bool); skin_round[I[~ring[2][weld[I]].all(1)].ravel()] = True
edge = skin_round[k]; SP[edge] = P2[k][edge]; print('teeth piece edge points at the skin round it', int(edge.sum()))
# Its picture: only the bits of her face's texture it is drawn from (her mouth lies there in a few pieces, far apart), side by
# side at their own size: the app takes 32 Mi texels in all and her model has almost all of them.
from scipy.sparse.csgraph import connected_components; from scipy.sparse import coo_matrix
sx = UV[k] * [img.shape[1], img.shape[0]]; e_ = np.concatenate([ST[:, [0, 1]], ST[:, [1, 2]]])
n_isl, isl = connected_components(coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), shape=(len(k), len(k))), directed=False)
at_x, boxes, packed = 0, [], np.zeros_like(sx)
for i in range(n_isl):
    lo_ = np.floor(sx[isl == i].min(0)).astype(int) - 4; hi_ = np.ceil(sx[isl == i].max(0)).astype(int) + 4
    lo_ = np.maximum(lo_, 0); hi_ = np.minimum(hi_, [img.shape[1], img.shape[0]])
    boxes.append((lo_, hi_, at_x)); packed[isl == i] = sx[isl == i] - lo_ + [at_x, 0]; at_x += hi_[0] - lo_[0]
sheet = np.zeros((max(h_[1] - l_[1] for l_, h_, _ in boxes), at_x, 3))
for l_, h_, x_ in boxes: sheet[:h_[1] - l_[1], x_:x_ + h_[0] - l_[0]] = img[l_[1]:h_[1], l_[0]:h_[0]]
crop = Image.fromarray(sheet.round().astype(np.uint8)); SUV = packed / crop.size
# Two pieces of the photo, cut along her teeth's lower edge pixel by pixel: the upper teeth stay, the lower lip opens with the
# jaw as her lip does (one piece stretched the teeth down to the lip; cut along triangles the edge was a saw). The triangles the
# piece is whole in both, each showing only its own pixels, so shut, the two make the photo again.
c = np.asarray(crop).astype(float)
white = (c.mean(2) > 150) & (c.max(2) - c.min(2) < 60)                            # teeth: bright, little colour
# Cut where her teeth end on her face, not in the picture: her mouth lies turned and in two halves on the face's texture. Each
# texel of the piece gets the place on her face it is drawn at; her row of teeth is the white there joined side to side (a
# lip's shine stays apart), the largest piece; below its lowest point at each side-to-side place is her lower lip.
from scipy import ndimage
cw, chh = crop.size; at = np.full((chh, cw, 3), np.nan)
for t in ST:
    q = SUV[t] * [cw, chh]; lo_, hi_ = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int) + 1
    lo_ = np.maximum(lo_, 0); hi_ = np.minimum(hi_, [cw, chh])
    if (hi_ <= lo_).any() or (hi_ - lo_).max() > cw // 3: continue                 # across the texture's seam: not drawn from here
    X, Y = np.meshgrid(np.arange(lo_[0], hi_[0]) + .5, np.arange(lo_[1], hi_[1]) + .5)
    T_ = np.array([[q[0, 0] - q[2, 0], q[1, 0] - q[2, 0]], [q[0, 1] - q[2, 1], q[1, 1] - q[2, 1]]])
    if abs(np.linalg.det(T_)) < 1e-9: continue
    l12 = np.linalg.solve(T_, np.stack([X.ravel() - q[2, 0], Y.ravel() - q[2, 1]])); l3 = 1 - l12.sum(0)
    ins = (l12 >= -1e-3).all(0) & (l3 >= -1e-3)
    w_ = np.stack([l12[0], l12[1], l3])[:, ins]; pos = w_.T @ SP[t]
    at[(Y.ravel()[ins] - .5).astype(int), (X.ravel()[ins] - .5).astype(int)] = pos
has = ~np.isnan(at[..., 0]); cell = .0003                                         # 0.3 mm on her face
gx = np.round((at[..., 0] - np.nanmin(at[..., 0])) / cell); gy = np.round((at[..., 1] - np.nanmin(at[..., 1])) / cell)
gw, gh = int(np.nanmax(gx)) + 1, int(np.nanmax(gy)) + 1; grid = np.zeros((gh, gw), bool)
grid[gy[has & white].astype(int), gx[has & white].astype(int)] = True
row_, n_ = ndimage.label(ndimage.binary_closing(grid, structure=np.ones((1, 9), bool)))
teeth_g = row_ == (np.bincount(row_.ravel())[1:].argmax() + 1) if n_ else grid
low = np.where(teeth_g.any(0), np.argmax(teeth_g, 0), -1)                          # lowest tooth point at each place across (y grows up)
lip = np.zeros(has.shape, bool); xi = gx[has].astype(int); yi = gy[has].astype(int)
lip[has] = (low[xi] >= 0) & (yi < low[xi] - 1)
# Past her teeth's ends (the corners curve up): the lower lip as the mesh has it.
mesh_lip = Image.new('L', crop.size, 0); dl = ImageDraw.Draw(mesh_lip)
for t in ST[lower_lip[k][ST].all(1)]: dl.polygon([tuple(q) for q in SUV[t] * crop.size], fill=255)
end = np.zeros(has.shape, bool); end[has] = low[xi] < 0
lip = lip | (np.asarray(mesh_lip) > 0) & (end | ~has)
Image.fromarray(np.where(lip[..., None], (c * .5 + [127, 0, 0]), c).astype(np.uint8)).save(os.environ.get('TEETH_CUT', '/dev/null'), 'PNG')   # the cut, to look at
lipa = np.asarray(Image.fromarray((lip * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1))).astype(np.uint8)
face_pbr = j['materials'][H['material']]['pbrMetallicRoughness']                  # lit as her face is: its colour factor and roughness
def photo_material(name, alpha):
    b = io.BytesIO(); Image.fromarray(np.dstack([np.asarray(crop), alpha]), 'RGBA').save(b, 'PNG')
    j['images'].append({'bufferView': view(np.frombuffer(b.getvalue(), np.uint8)), 'mimeType': 'image/png', 'name': name})
    j['textures'].append({'sampler': crisp, 'source': len(j['images']) - 1}); t = len(j['textures']) - 1
    j['materials'].append({'name': name, 'alphaMode': 'MASK', 'alphaCutoff': .5, 'doubleSided': True,   # seen from below, the lip's top faces away: drawn anyway, or the dark behind shows (the person's iPhone, 「黑」)
                           'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': face_pbr.get('roughnessFactor', .55), 'baseColorFactor': face_pbr.get('baseColorFactor', [1, 1, 1, 1]), 'baseColorTexture': {'index': t}},
                           'emissiveTexture': {'index': t}, 'emissiveFactor': j['materials'][H['material']].get('emissiveFactor', [.35, .35, .35])})
    return len(j['materials']) - 1
# On a phone, far off, a texture is read from its smaller copies: there the two cut-outs both fade below the cutoff where they
# meet, and the dark behind showed as a line under her teeth (#1529 「唇黑黑的」). So: read without smaller copies, the teeth
# reach a little down under the lip, and the lip lies 0.3 mm in front of them.
j.setdefault('samplers', []).append({'magFilter': 9729, 'minFilter': 9729}); crisp = len(j['samplers']) - 1
under = np.asarray(Image.fromarray(lipa).filter(ImageFilter.MinFilter(3)))
mteeth, mlip = photo_material('TeethPhoto', 255 - under), photo_material('LipPhoto', lipa)
print('teeth piece', len(SP), 'points', len(ST), 'triangles; photo', crop.size, 'lower lip', int(lip.sum()), 'pixels')
# Behind them, her face's own skin set back for the opening still wore the photo's lips and teeth: opening, a pink band showed
# under the teeth. Painted the mouth's dark there (the photo pieces carry their own copy of the picture).
from PIL import ImageDraw
fi = j['textures'][j['materials'][H['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
face = g.image(fi).convert('RGB'); fw, fh = face.size; cover = Image.new('L', face.size, 0); draw = ImageDraw.Draw(cover)
# Only its inner ring (the triangles all in ring 1): the outer ring keeps her lips' own picture, so what a phone shows at the
# photo pieces' edge is lip (the person's iPhone, 0.19.100 and 0.19.101: 「黑」, a black line round her teeth and in her lower lip).
for t in strip[ring[1][weld[strip]].all(1)]: draw.polygon([tuple(q) for q in UV[t] * [fw, fh]], fill=255)
lo, hi = (UV[strip.ravel()] * [fw, fh]).min(0) - 40, (UV[strip.ravel()] * [fw, fh]).max(0) + 40
rest = Image.new('L', face.size, 0); dr = ImageDraw.Draw(rest)                    # the skin round it shares the edge texels: kept off it
in_set = np.zeros(len(I), bool); in_set[np.isin(I.view([('', I.dtype)] * 3).ravel(), strip.view([('', strip.dtype)] * 3).ravel())] = True
for t in I[~in_set]:
    q = UV[t] * [fw, fh]
    if (q.max(0) >= lo).all() and (q.min(0) <= hi).all(): dr.polygon([tuple(x) for x in q], fill=255)
cover = Image.fromarray((np.asarray(cover) > 0) & ~(np.asarray(rest.filter(ImageFilter.MaxFilter(2 * max(2, fw // 512) + 1))) > 0))
face.paste(Image.new('RGB', face.size, (45, 20, 24)), mask=cover); g.set_image(fi, face)
add('upper teeth', SP, SUV, ST, mteeth, False, N0[k])
add('photo lower lip', SP + N0[k] * .0003, SUV, ST, mlip, True, N0[k])
BP = SP.copy(); BP[:, 2] -= THICK
add('upper teeth back', BP, SUV, ST[:, ::-1], mt, False)                          # its back, facing in
add('lower teeth', *used(place_fitted, TUV, TT[~upper_tri & ~is_gum]), mt, True)
add('lower gums', *used(place_fitted, TUV, TT[~upper_tri & is_gum]), mgum, True)
add('tongue', tongue_place(GV), GUV, GT, mg, True)
# Under the app's limit (32 Mi texels in all): the largest texture other than her face's made just small enough.
total = sum(np.prod(g.image(i).size) for i in range(len(j['images'])))
if total > 32 * 1024 * 1024:
    big = max((i for i in range(len(j['images'])) if i != fi), key=lambda i: np.prod(g.image(i).size)); im = g.image(big); w_, h_ = im.size
    f_ = np.sqrt((w_ * h_ - (total - 32 * 1024 * 1024) - 4096) / (w_ * h_)); g.set_image(big, im.resize((int(w_ * f_), int(h_ * f_)), Image.LANCZOS))
    print('texture', big, (w_, h_), '->', g.image(big).size, 'to stay under the limit')
g.save(sys.argv[2]); print('wrote', sys.argv[2])
