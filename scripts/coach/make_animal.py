"""An animal coach's GLB from a recipe, run inside Blender by scripts/coach.mjs (npm run coach -- <id>):

  blender -b --python scripts/coach/make_animal.py -- coaches/<id>.json <out.glb>

A cat that stands on two legs and does yoga as a person does: Yoga2 moves 22 human joints (docs/GLB_IMPORT.md). The
recipe holds what was read from the pet's photo (colours, stripes, how flat the face is, eyes, ears), never the photo.
The shape is round solids melted together (a distance field, then a mesh); its fur is painted from each point's place
on the body. Nothing from anyone else is in it. How to write a recipe: coaches/README.md.

Here x is the animal's left, y up, z forward, in metres; `blender()` turns that into Blender's axes at the end.
"""
import json, math, os, sys

import bpy
import numpy as np
try: import openvdb as vdb
except ImportError: import pyopenvdb as vdb
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from finish import finish
from cat_mouth import arc as mouth_line

recipe_path, out = sys.argv[sys.argv.index('--') + 1:]
R = json.load(open(recipe_path, encoding='utf8'))
F = {'flat': .5, 'lids': .25, 'eyes': 0, 'mouth': 0, 'cheeks': .5, 'plump': .5, 'ears': .5, 'tail': .6, **R.get('shape', {})}
C = {'fur': '#c98f55', 'light': '#f0d9b8', 'dark': '#96572b', 'eyes': '#b5792a', 'nose': '#d98f88', **R.get('colors', {})}
rng = np.random.default_rng(7)
blender = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
linear = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
v = lambda *a: np.array(a, float)
mix = lambda a, b, t: a + (b - a) * t
BIG = F['eyes']; BROW = .020 * BIG  # the brows go up with bigger eyes

# ---- the skeleton: the Mixamo names and tree, a mascot's lengths ----
J = {'Hips': v(0, .76, 0), 'Spine': v(0, .84, .005), 'Spine1': v(0, .93, .005), 'Spine2': v(0, 1.02, -.005), 'Neck': v(0, 1.185, 0), 'Head': v(0, 1.235, .005), 'HeadTop': v(0, 1.6, .01)}
# The arms are made held out, half way between hanging and overhead: made hanging (43 degrees down), an arm overhead was turned
# 130 degrees and the shoulder folded into creases with gaps (the person, 2026-12-18: 「阿橘的模型修」).
ARM_DOWN = 0.; ALONG = {s: v(math.cos(ARM_DOWN) * s, -math.sin(ARM_DOWN), 0) for s in (1, -1)}
for side, s in (('Left', 1), ('Right', -1)):
    arm_ = v(.155 * s, 1.125, 0); out_ = lambda far_, z: arm_ + ALONG[s] * far_ + v(0, 0, z)
    J.update({f'{side}Shoulder': v(.04 * s, 1.145, 0), f'{side}Arm': arm_, f'{side}ForeArm': out_(.2476, .004), f'{side}Hand': out_(.4669, .02), f'{side}Tip': out_(.5695, .025),
              f'{side}UpLeg': v(.088 * s, .72, 0), f'{side}Leg': v(.108 * s, .40, .012), f'{side}Foot': v(.118 * s, .085, -.01), f'{side}ToeBase': v(.122 * s, .035, .085), f'{side}ToeTip': v(.124 * s, .035, .16)})
TREE = [('Hips', None, 'Spine'), ('Spine', 'Hips', 'Spine1'), ('Spine1', 'Spine', 'Spine2'), ('Spine2', 'Spine1', 'Neck'), ('Neck', 'Spine2', 'Head'), ('Head', 'Neck', 'HeadTop')]
for s in ('Left', 'Right'):
    TREE += [(f'{s}Shoulder', 'Spine2', f'{s}Arm'), (f'{s}Arm', f'{s}Shoulder', f'{s}ForeArm'), (f'{s}ForeArm', f'{s}Arm', f'{s}Hand'), (f'{s}Hand', f'{s}ForeArm', f'{s}Tip'),
             # Knuckles: from them the app knows where a hand points (straightHand in src/coach/lesson/rig.js).
             (f'{s}HandMiddle1', f'{s}Hand', f'{s}Tip'), (f'{s}HandIndex1', f'{s}Hand', f'{s}Tip'), (f'{s}HandPinky1', f'{s}Hand', f'{s}Tip'),
             (f'{s}UpLeg', 'Hips', f'{s}Leg'), (f'{s}Leg', f'{s}UpLeg', f'{s}Foot'), (f'{s}Foot', f'{s}Leg', f'{s}ToeBase'), (f'{s}ToeBase', f'{s}Foot', f'{s}ToeTip')]

for s in ('Left', 'Right'):
    for name, z in (('Middle1', 0), ('Index1', .022), ('Pinky1', -.022)): J[f'{s}Hand{name}'] = mix(J[f'{s}Hand'], J[f'{s}Tip'], .6) + v(0, 0, z)


def grown(p):
    """a mascot's proportions, put on at the very end: shorter legs, a bigger head"""
    p = np.array(p, float); y = p[..., 1].copy(); p[..., 1] = np.where(y < .70, y + .12 * np.clip((.70 - y) / .56, 0, 1), y) - .12
    k = 1 + .16 * smooth(1.19, 1.27, y); p[..., 0] *= k; p[..., 2] *= k; p[..., 1] += (y - 1.19) * (k - 1) * (y > 1.19); return p


# ---- the solids: (bone, melt, distance function, middle, reach) ----
solids = []


def ball(bone, at, size, melt=.03):
    at, size = np.array(at, float), np.array(size, float)
    def d(p): q = (p - at) / size; k = np.sqrt((q * q).sum(-1)); g = np.sqrt(((q / size) ** 2).sum(-1)); return k * (k - 1) / np.maximum(g, 1e-6)
    solids.append((bone, melt, d, at, size.max()))


def cone(bone, a, b, ra, rb, melt=.03, thin=None):
    """a round cone; thin: (direction, factor) presses it flat along that direction"""
    a, b = np.array(a, float), np.array(b, float); ab = b - a; l2 = ab @ ab
    def d(p):
        q = p - a; t = np.clip((q @ ab) / l2, 0, 1); w = q - t[..., None] * ab
        if thin is not None: n = thin[0] / np.linalg.norm(thin[0]); w = w + (w @ n)[..., None] * n * (thin[1] - 1)
        return np.sqrt((w * w).sum(-1)) - (ra + (rb - ra) * t)
    solids.append((bone, melt, d, (a + b) / 2, math.sqrt(l2) / 2 + max(ra, rb)))


fat = .85 + .3 * F['plump']; flat = F['flat']; HC = v(0, 1.380, .01)  # the middle of the head
# body: pear-shaped
ball('Spine2', (0, 1.075, 0), (.128 * fat, .12, .105 * fat), .05); ball('Spine1', (0, .96, .012), (.138 * fat, .13, .125 * fat), .05)
ball('Spine', (0, .87, .018), (.155 * fat, .13, .135 * fat), .05); ball('Hips', (0, .77, .005), (.155 * fat, .12, .135 * fat), .05)
cone('Neck', J['Neck'] - v(0, .05, 0), J['Head'] + v(0, .04, 0), .105, .120, .06)
PADS = {}
for side, s in (('Left', 1), ('Right', -1)):
    j = lambda n: J[side + n]
    ball('Spine2', (.106 * s, 1.045, 0), (.034, .060, .062), .03)  # the fold of the armpit: filled, so that nothing is seen through it when the arm hangs
    cone(side + 'Shoulder', j('Shoulder'), j('Arm'), .07, .062, .04); cone(side + 'Arm', j('Arm'), j('ForeArm'), .062, .05, .03); cone(side + 'ForeArm', j('ForeArm'), j('Hand'), .05, .044, .02)
    # A paw with four fingers and a thumb, apart from each other (issue 931, 「貓咪沒有手指？」), and pads in its palm.
    along = (j('Tip') - j('Hand')) / np.linalg.norm(j('Tip') - j('Hand')); z = v(0, 0, 1); paw = j('Hand') + along * .022; palm = v(-math.sin(ARM_DOWN) * s, -math.cos(ARM_DOWN), 0)
    ball(side + 'Hand', paw, (.050, .050, .050), .022); pads = PADS[side] = [(paw + along * .004 + palm * .050, .021)]
    for off, far_ in ((.0405, .030), (.0138, .041), (-.0135, .040), (-.0395, .028)):  # short and round: as thick as the paw, thin only side by side
        toe_ = paw + z * off + along * far_; ball(side + 'Hand', toe_, (.041, .041, .0168), .011); pads.append((toe_ + along * .020 + palm * .035, .0098))
    ball(side + 'Hand', paw + z * .056 + along * .004 + palm * .030, (.023, .023, .017), .014)
    cone(side + 'UpLeg', j('UpLeg'), j('Leg'), .094 * fat, .064, .025); cone(side + 'Leg', j('Leg'), j('Foot'), .064, .05, .025)
    cone(side + 'Foot', j('Foot') + v(0, -.028, 0), j('ToeBase') + v(0, .012, -.01), .052, .05, .03)
    for k in (-1, 0, 1): ball(side + 'ToeBase', j('ToeBase') + v(k * .031, 0, .036 - .008 * abs(k)), (.024, .03, .038), .01)
# tail, up behind the back
tail = [v(0, .74, -.10)]
for i in range(9): a = mix(-.5, 1.9, i / 8); tail.append(tail[-1] + v(.012 * i / 3, math.sin(a), -math.cos(a)) * .066 * (.35 + F['tail']))
for i in range(9): cone('Hips', tail[i], tail[i + 1], .036, .034, .015)
# head: wide and round, a flat face
ball('Head', HC, (.186, .150, .152), .03)
for s in (1, -1):
    ball('Head', HC + v(.088 * s, -.050, .045), (.080 + .04 * F['cheeks'], .074, .080), .035)                                         # cheeks
    ball('Head', HC + v(.030 * s, -.054, .150 - .012 * flat), (.040, .031, .034 - .010 * flat + .0), .012)                             # the two halves of the muzzle
    ball('Head', HC + v(.062 * s, .062 + BROW, .095 - .5 * BROW), (.055, .030, .042), .03)                                                               # brows
ball('Head', HC + v(0, -.092, .128 - .006 * flat), (.034, .026, .032), .016)                                                           # chin
cone('Head', HC + v(0, .045, .118), HC + v(0, -.018, .160 - .016 * flat), .030, .022, .03)                                             # bridge of the nose
NOSE = HC + v(0, -.021, .188 - .022 * flat); ball('Head', NOSE - v(0, 0, .004), (.0155, .0105, .011), .006)
EYE = [HC + v(mix(.073, .079, BIG) * s, mix(.008, .013, BIG), mix(.110, .115, BIG)) for s in (1, -1)]; ER = mix(.041, .051, BIG); EK = ER / .041
for e, s in zip(EYE, (1, -1)): ball('Head', e, (ER + .006,) * 3, .014)                                                                # lids, opened below
size = .68 + .5 * F['ears']; EARS = []
for s in (1, -1):
    base, tip = HC + v(.112 * s, .088, -.005), HC + v(.112 * s, .088, -.005) + v(.070 * s, .124, .010) * size
    cone('Head', base, tip, .070 * size, .015, .025, thin=(v(.25 * s, 0, 1), 1.7)); EARS.append((base, tip))


def field(p):
    """distance to the skin at points p, and how far each bone's own solids are (for the weights)"""
    total, near = np.full(p.shape[:-1], 9., np.float32), {}
    for bone, melt, d, mid, reach in solids:
        x = d(p).astype(np.float32); h = np.clip(melt - np.abs(total - x), 0, None) / melt
        total = np.minimum(total, x) - h * h * melt / 4; near[bone] = np.minimum(near.get(bone, 9.), x)
    return total, near


def opening(q, s):
    """seen from the front: inside the eye's opening (< 0), metres from its edge. Round; lids: the upper lid cuts it straight, lower towards the nose (0: not at all)."""
    q = q / EK; return EK * np.maximum((np.hypot(q[..., 0] / .0360, (q[..., 1] + .16 * np.clip(-q[..., 0] * s, 0, 1)) / mix(.0320, .0350, BIG)) - 1) * .035, q[..., 1] - (.034 + .004 * BIG) * (1 - 1.25 * F['lids']) - .05 * q[..., 0] * s - 5 * np.clip(-q[..., 0] * s - .02, 0, 1) ** 2 * -1)


def carve(p, total):
    for e, s in zip(EYE, (1, -1)): total = np.maximum(total, -np.maximum(opening(p - e, s), e[2] - p[..., 2]))
    for (a, b), s in zip(EARS, (1, -1)):  # the hollow of an ear, from the front
        f = v(-.15 * s, 0, 1); a2, b2 = mix(a, b, .18) + f * .046 * size, mix(a, b, .82) + f * .018 * size; ab = b2 - a2; q = p - a2; t = np.clip((q @ ab) / (ab @ ab), 0, 1); w = q - t[..., None] * ab
        total = np.maximum(total, -(np.sqrt((w * w).sum(-1)) - mix(.040, .008, t) * size))
    return total


# ---- mesh ----
STEP, low, high = .003, v(-.80, -.03, -.62), v(.80, 1.70, .27)
n = np.ceil((high - low) / STEP).astype(int); volume = np.full(n, 3 * STEP, np.float32); axes = [low[i] + np.arange(n[i]) * STEP for i in range(3)]; B = 40
for i in range(0, n[0], B):
    for j in range(0, n[1], B):
        for k in range(0, n[2], B):
            mid = v(axes[0][min(i + B // 2, n[0] - 1)], axes[1][min(j + B // 2, n[1] - 1)], axes[2][min(k + B // 2, n[2] - 1)])
            if field(mid[None])[0][0] > B * STEP: continue  # nothing near this block
            p = np.stack(np.meshgrid(*(a[o:o + B] for a, o in zip(axes, (i, j, k))), indexing='ij'), -1)
            volume[i:i + B, j:j + B, k:k + B] = carve(p, field(p)[0])
grid = vdb.FloatGrid(3 * STEP); grid.copyFromArray(np.clip(volume, -3 * STEP, 3 * STEP)); grid.transform = vdb.createLinearTransform(STEP)
points, tris, quads = grid.convertToPolygons(isovalue=0, adaptivity=0); points = points + low
bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh(name, pts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(blender(np.asarray(pts)).tolist(), [], [list(map(int, f)) for f in faces]); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


body = mesh('Body', points, [f[::-1] for f in tris] + [f[::-1] for f in quads]); only(body)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
d = body.modifiers.new('less', 'DECIMATE'); d.ratio = min(1, 70000 / (2 * len(quads) + len(tris))); bpy.ops.object.modifier_apply(modifier='less')
for f in body.data.polygons: f.use_smooth = True
world = lambda o: (lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1))(np.array([tuple(q.co) for q in o.data.vertices]))
P = world(body)

# ---- the picture's layout: the head is laid out 1.9 times as large, for the face ----
grow = lambda p: np.where((p[:, 1] > 1.2)[:, None], J['Neck'] + (p - J['Neck']) * (1 + .9 * smooth(1.2, 1.3, p[:, 1]))[:, None], p)
keep = blender(P).ravel(); body.data.vertices.foreach_set('co', blender(grow(P)).ravel()); body.data.update()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.002); bpy.ops.object.mode_set(mode='OBJECT')
body.data.vertices.foreach_set('co', keep); body.data.update()
SIZE = 2048
paint = bpy.data.materials.new('bake'); paint.use_nodes = True; t = paint.node_tree; t.nodes.clear(); emit, end, geo = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeNewGeometry'); target = t.nodes.new('ShaderNodeTexImage')
t.links.new(geo.outputs['Position'], emit.inputs['Color']); t.links.new(emit.outputs[0], end.inputs['Surface']); target.image = bpy.data.images.new('place', SIZE, SIZE, float_buffer=True, alpha=True); target.image.colorspace_settings.name = 'Non-Color'; t.nodes.active = target
body.data.materials.append(paint); scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 1; only(body)
bpy.ops.object.bake(type='EMIT', margin=8, use_clear=True)
px = np.empty(SIZE * SIZE * 4, np.float32); target.image.pixels.foreach_get(px); px = px.reshape(-1, 4); on = np.abs(px[:, :3]).sum(1) > 0; q = px[on, :3]; q = np.stack([q[:, 0], q[:, 2], -q[:, 1]], -1)

# ---- fur ----
table = rng.random((64, 64, 64)).astype(np.float32)


def noise(p, scale):
    g = p / scale; i = np.floor(g).astype(int); f = (g - i).astype(np.float32); f = f * f * (3 - 2 * f); total = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): total = total + table[(i[:, 0] + a) % 64, (i[:, 1] + b) % 64, (i[:, 2] + c) % 64] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
    return total


def segment(a, b):
    ab = b - a; return np.clip((q - a) @ ab / (ab @ ab), -.3, 1.3), ab


h = q - HC; head = smooth(1.235, 1.27, q[:, 1] + .10 * np.clip(q[:, 2], 0, .2)); ax = np.abs(q[:, 0]); hx = np.abs(h[:, 0]); front = smooth(-.01, .07, q[:, 2])
# which way the hair lies: away from the nose on the head, down everywhere else
away = h - (NOSE - HC); away /= np.linalg.norm(away, axis=1)[:, None] + 1e-6; way = mix(np.broadcast_to(v(0, -1, 0), q.shape), away, head[:, None])
reach_ = (ax - .155) * math.cos(ARM_DOWN) - (q[:, 1] - 1.125) * math.sin(ARM_DOWN)  # metres along the arm from the shoulder joint
limb = (reach_ > .012) & (ax > .16) & (q[:, 1] > .7) & (head < .5); way = np.where(limb[:, None], np.stack([np.sign(q[:, 0]) * math.cos(ARM_DOWN), np.full(len(q), -math.sin(ARM_DOWN)), np.zeros(len(q))], -1), way)
hair = sum(noise(q + way * s * .0016, .0016) for s in range(-5, 6)) / 11; hair = (hair - hair.mean()) / hair.std(); tuft = sum(noise(q + way * s * .004, .006) for s in range(-3, 4)) / 7; tuft = (tuft - tuft.mean()) / tuft.std()
wave = (noise(q, .05) - .5) * 2; ragged = .10 * hair + .10 * tuft
fur, light, dark, nose = (linear(C[k]) for k in ('fur', 'light', 'dark', 'nose'))
pale = np.zeros(len(q), np.float32); line = np.zeros(len(q), np.float32)
at = lambda x, y, rx, ry: ((hx - x) / rx) ** 2 + ((h[:, 1] - y) / ry) ** 2
face = head * smooth(.03, .08, h[:, 2])
soft = lambda k, a=1.3, b=.6: smooth(a, b, k + ragged * 1.5)
pale = np.maximum(pale, face * np.maximum.reduce([soft(at(.028, -.062, .055, .036)), soft(at(0, -.10, .052, .036)), .75 * soft(at(.062, .060 + 1.35 * BROW, .034, .016)), .6 * soft(at(.040, -.012, .016, .022))]))
chest = (1 - head) * front; pale = np.maximum(pale, chest * .85 * soft((q[:, 0] / .085) ** 2 + ((q[:, 1] - 1.0) / .22) ** 2, 1.4, .4))
pale = np.maximum(pale, .8 * (1 - head) * smooth(.085, .04, q[:, 1] + .02 * ragged)); hand = np.maximum(*(smooth(.0, .05, ((q - J[s + 'Hand']) @ (J[s + 'Tip'] - J[s + 'Hand'])) / .1 + .01 * ragged) * (ax > .4) for s in ('Left', 'Right'))); pale = np.maximum(pale, .7 * hand)
if R.get('pattern', 'tabby') == 'tabby':
    band = lambda x, width, sharp=.35: smooth(1 - width - sharp, 1 - width + sharp, np.sin(x * 2 * np.pi + wave * 1.1) * .5 + .5 + ragged * .6)
    up = face * smooth(.030, .050, h[:, 1]) * smooth(.165, .12, h[:, 1]); top = head * smooth(.05, .10, h[:, 1])  # the M, running back over the head
    m = np.zeros(len(q)); fan = hx / (1 + 1.6 * np.clip(h[:, 1], 0, .2) * 2)
    for x, w in ((0, .007), (.021, .007), (.043, .008)): m = np.maximum(m, smooth(1.5, .5, np.abs(fan - x + .004 * wave) / w + ragged * 2))
    line = np.maximum(line, .95 * m * np.maximum(up, top * smooth(.15, .05, hx)))
    cheek = head * smooth(.085, .115, hx) * smooth(.06, .02, h[:, 1]) * smooth(-.115, -.07, h[:, 1]); line = np.maximum(line, .5 * cheek * band((h[:, 1] + .35 * (hx - .09)) / .042, .34))  # cheeks
    line = np.maximum(line, .8 * head * smooth(.02, -.04, h[:, 2]) * band(h[:, 0] / .07 + .25, .45))                                                                                      # back of the head
    trunk = (1 - head) * smooth(.175, .135, ax) * smooth(.60, .70, q[:, 1]) * (~limb); back = smooth(.04, -.05, q[:, 2])
    line = np.maximum(line, trunk * np.maximum(.75 * (1 - .75 * smooth(.02, .09, q[:, 2])) * band((q[:, 1] + .25 * ax) / .085, .42), back * .95 * smooth(.030, .016, ax + .006 * wave)))
    line = np.maximum(line, .45 * chest * smooth(.96, 1.0, q[:, 1]) * band((q[:, 1] + .5 * ax) / .07, .34))                                                                             # rings on the chest
    for s in ('Left', 'Right'):
        g = 1 if s == 'Left' else -1; mine = q[:, 0] * g > .02; t1, _ = segment(J[s + 'Arm'], J[s + 'Hand'])
        line = np.maximum(line, .8 * mine * limb * smooth(.12, .25, t1) * smooth(1.02, .9, t1) * band(t1 * 5.0, .36)); leg = mine & (q[:, 1] < .70) & (q[:, 2] > -.14)
        line = np.maximum(line, .8 * leg * smooth(.70, .60, q[:, 1]) * smooth(.10, .16, q[:, 1]) * band(q[:, 1] / .088, .36) * (.55 + .45 * smooth(.03, .10, ax)))
    behind = (q[:, 2] < -.155) & (head < .5); line = np.maximum(line, .85 * behind * band(np.hypot(q[:, 1] - .74, q[:, 2] + .1) / .085, .42))
col = fur * (1 + .05 * wave[:, None]); col = mix(col, light, pale[:, None] * .9); col = mix(col, dark, np.clip(line * (1 - .55 * pale), 0, 1)[:, None] * .82)
col = mix(col, fur, (np.clip(-hair, 0, 2) * .16 * pale)[:, None]); col = col * (1 + (.075 * hair + .035 * tuft) * (1 - .65 * pale))[:, None]; col = mix(col, light, np.clip(hair - 1.5, 0, 1)[:, None] * .35)
put = lambda colour, k: mix(col, colour, np.clip(k, 0, 1)[:, None].astype(np.float32))
for side, s in (('Left', 1), ('Right', -1)):  # between the fingers and the toes a darker line; the pads of the palm
    al = (J[side + 'Tip'] - J[side + 'Hand']) / np.linalg.norm(J[side + 'Tip'] - J[side + 'Hand']); w = q - J[side + 'Hand'] - al * .022; ahead = w @ al; near_ = (np.linalg.norm(w, axis=1) < .12) & (ax > .3)
    for mid in (.0272, .0002, -.0265): col = put(mix(fur, dark, .6), near_ * .75 * smooth(.030, .046, ahead) * smooth(.0040, .0014, np.abs(w[:, 2] - mid)))
    for pad, r in PADS[side]: col = put(nose * (1 + .03 * wave[:, None]), smooth(1.15, .9, np.linalg.norm(q - pad, axis=1) / r))
    toe = q - J[side + 'ToeBase']; foot = (np.linalg.norm(toe, axis=1) < .10) & (toe[:, 2] > .028)
    for mid in (-.0155, .0155): col = put(mix(fur, dark, .6), foot * .75 * smooth(.028, .042, toe[:, 2]) * smooth(.0042, .0016, np.abs(toe[:, 0] - mid)))
for (a, b), s in zip(EARS, (1, -1)):  # inside an ear
    ab = b - a; w = q - a; tt = np.clip(w @ ab / (ab @ ab), 0, 1); off = w - tt[:, None] * ab; inside = (off[:, 2] > -.002) & (np.abs(off[:, 0]) < mix(.036, .008, tt) * size) & (q[:, 0] * s > 0) & (q[:, 1] > HC[1] + .11)
    col = put(mix(light, nose, .55) * (1 + .05 * hair[:, None]), inside * .85 * smooth(0, .014, mix(.040, .010, tt) * size - np.abs(off[:, 0])))
rim = linear('#5b3a30')
for e, s in zip(EYE, (1, -1)):  # the dark edge of the lids, and the corner of the eye
    edge = opening(q - e, s); ahead = q[:, 2] > e[2]; deep = np.linalg.norm(q - e, axis=1) < ER + .0035; col = put(rim, ahead * smooth(.0040, .0020, edge) * np.where(deep | (edge > -.0005), 1, .45))
    inner = e + v(-.036 * s, -.016, .030) * EK; col = put(mix(rim, fur, .35), .6 * smooth(.013, .005, np.linalg.norm((q - inner) * v(1, .75, .5), axis=1)))
nd = q - NOSE; col = put(nose * (1 + .03 * wave[:, None]), smooth(1.25, .95, np.sqrt((nd[:, 0] / (.0165 - .45 * np.clip(-nd[:, 1], 0, .012))) ** 2 + (nd[:, 1] / .0115) ** 2)) * (nd[:, 2] > -.02))
mouth = linear('#6b3f33'); my = h[:, 1] - (NOSE - HC)[1]; ms = face * (h[:, 2] > .09)
col = put(mouth, ms * .9 * smooth(.0024, .0008, hx) * (my < -.009) * (my > -.030)); arc = mouth_line(hx, F['mouth'])
col = put(mouth, ms * .9 * smooth(.0026, .0010, np.abs(my - arc)) * smooth(.050, .040, hx)); col = put(mouth, ms * .8 * smooth(.0030, .0016, np.hypot(hx - .0075, (my + .003) * 1.3)))
dots = sum(smooth(.0028, .0014, np.hypot(hx - x, h[:, 1] - y - .018 * F['mouth'])) for x, y in ((.030, -.052), (.042, -.050), (.054, -.052), (.034, -.062), (.046, -.061), (.040, -.071), (.052, -.070))); col = put(dark * .7, ms * .6 * dots * (my > arc + .005))
picture = np.ones((SIZE * SIZE, 4), np.float32); picture[:, :3] = fur; picture[on, :3] = np.clip(col, 0, 1)


def material(name, pixels, size, rough):
    img = bpy.data.images.new(f'{name}-colour', size, size); img.pixels.foreach_set(pixels.astype(np.float32).ravel()); img.pack(); m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    tex = t.nodes.new('ShaderNodeTexImage'); tex.image = img; t.links.new(tex.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = 0; return m


body.data.materials.clear(); body.data.materials.append(material('Body', picture, SIZE, .95))

# ---- eyes: a ball each, painted from the front ----
# A big eye's iris ends dark before the lids' edge: seen from the side, that edge is not smooth against a bright iris.
E = 512; yy, xx = np.mgrid[0:E, 0:E] / (E - 1) * 2 - 1; rr = np.hypot(xx, yy); an = np.arctan2(yy, xx); iris = linear(C['eyes'])
ray = sum(np.sin(an * k + ph) for k, ph in ((23, 1), (37, 2), (61, .5))) / 3; eye = np.ones((E, E, 4), np.float32); c = np.broadcast_to(linear('#3a2419'), (E, E, 3)).copy()
paint_ = lambda c, colour, k: mix(c, colour, np.clip(k, 0, 1)[..., None]); c = paint_(c, iris * (.92 + .10 * ray[..., None] + .30 * smooth(.2, -.7, yy)[..., None]), smooth(.13, 0, rr - mix(.80, .70, BIG))); c = paint_(c, iris * .55, .8 * smooth(.12, 0, rr - mix(.54, .64, BIG))); c = paint_(c, linear('#0d0a0a'), smooth(.04, 0, np.hypot(xx * 1.06, yy) - mix(.52, .62, BIG)))
c = paint_(c, linear('#ffffff'), smooth(.03, 0, np.hypot(xx + .17, yy - .20) - mix(.09, .15, BIG))); c = paint_(c, linear('#ffffff') * .8, .7 * smooth(.02, 0, np.hypot(xx - .18, yy + .17) - mix(.045, .075, BIG))); eye[..., :3] = np.clip(c, 0, 1); eyes_m = material('Eyes', eye, E, .12)
parts = [body]
for e, side in zip(EYE, ('left', 'right')):
    N, M = 32, 20; a = np.linspace(0, 2 * np.pi, N, endpoint=False); pts = [(0, 0, 1)] + [(math.sin(b) * math.cos(x), math.sin(b) * math.sin(x), math.cos(b)) for b in np.linspace(0, np.pi, M + 1)[1:-1] for x in a] + [(0, 0, -1)]
    pts = np.array(pts); faces = [(0, 1 + i, 1 + (i + 1) % N) for i in range(N)] + [(1 + r_ * N + i, 1 + (r_ + 1) * N + i, 1 + (r_ + 1) * N + (i + 1) % N, 1 + r_ * N + (i + 1) % N) for r_ in range(M - 2) for i in range(N)] + [(len(pts) - 1, 1 + (M - 2) * N + (i + 1) % N, 1 + (M - 2) * N + i) for i in range(N)]
    o = mesh(f'Eyes-{side}', e + pts * ER, faces); uv = o.data.uv_layers.new(name='UVMap'); idx = np.array([l.vertex_index for l in o.data.loops]); uv.data.foreach_set('uv', (pts[idx][:, :2] * .5 + .5).astype(np.float32).ravel()); o.data.materials.append(eyes_m)
    for f in o.data.polygons: f.use_smooth = True
    parts.append(o)

# ---- whiskers ----
pts, faces = [], []
def hairline(a, way_, length, bend, r=.0009):
    way_ = way_ / np.linalg.norm(way_); n0 = len(pts); side1 = np.cross(way_, v(0, 1, 0)); side1 /= np.linalg.norm(side1); side2 = np.cross(way_, side1)
    for i in range(9):
        t_ = i / 8; m_ = a + way_ * length * t_ + bend * t_ * t_; rad = r * (1 - .85 * t_)
        for k in range(3): w_ = 2 * math.pi * k / 3; pts.append(m_ + (side1 * math.cos(w_) + side2 * math.sin(w_)) * rad)
    for i in range(8):
        for k in range(3): faces.append((n0 + i * 3 + k, n0 + i * 3 + (k + 1) % 3, n0 + i * 3 + 3 + (k + 1) % 3, n0 + i * 3 + 3 + k))
if R.get('whiskers', True):
    for s in (1, -1):
        for i, (y, up_, length) in enumerate(((-.050, .20, .15), (-.054, .08, .17), (-.060, -.05, .175), (-.066, -.20, .165), (-.070, -.36, .14), (-.056, -.12, .12))): hairline(HC + v(.046 * s, y, .158 - .018 * flat), v(s, up_, .25), length, v(0, -.030, -.055))
        for i in range(3): hairline(HC + v((.050 + .010 * i) * s, .068, .128), v(.35 * s + .18 * i * s, 1, .35), .075, v(.02 * s, 0, -.03), .0007)
    w = mesh('Whiskers', pts, faces); m = bpy.data.materials.new('Whiskers'); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.92, .9, .86, 1); b.inputs['Roughness'].default_value = .6; w.data.materials.append(m); parts.append(w)

# ---- bones and weights: a point goes with the solids it is made of ----
arm = bpy.data.objects.new('Armature', bpy.data.armatures.new('Armature')); bpy.context.collection.objects.link(arm); only(arm); bpy.ops.object.mode_set(mode='EDIT')
for name, parent, to in TREE:
    b = arm.data.edit_bones.new('mixamorig:' + name); b.head, b.tail = blender(grown(J[name])), blender(grown(J[to]))
    if parent: b.parent = arm.data.edit_bones['mixamorig:' + parent]
bpy.ops.object.mode_set(mode='OBJECT')
near = field(P)[1]; names = [b for b, *_ in TREE if b in near]; D = np.stack([near[b] for b in names], 1); W = np.exp(-(D - D.min(1, keepdims=True)) / .014)
edges = np.array([e.vertices[:] for e in body.data.edges]); count = np.bincount(edges.ravel(), minlength=len(P))[:, None]
for _ in range(12): s_ = np.zeros_like(W); np.add.at(s_, edges[:, 0], W[edges[:, 1]]); np.add.at(s_, edges[:, 1], W[edges[:, 0]]); W = .5 * W + .5 * s_ / np.maximum(count, 1)
for side, sx in (('Left', 1), ('Right', -1)):  # round the shoulder the skin goes over from the body to the arm little by little
    w_ = P - J[side + 'Arm']; far_ = w_ @ ALONG[sx]; off_ = np.linalg.norm(w_ - far_[:, None] * ALONG[sx], axis=1); limbs = [names.index(side + b) for b in ('Arm', 'ForeArm', 'Hand')]
    trunk_ = [names.index(b) for b in ('Spine1', 'Spine2', side + 'Shoulder')]; rest_ = [i for i in range(len(names)) if i not in limbs]
    here = ((P[:, 0] * sx > 0) * smooth(.19, .10, off_) * smooth(-.14, -.06, far_) * smooth(.19, .13, far_) * (1 - smooth(.05, .5, W[:, names.index('Head')] + .6 * W[:, names.index('Neck')])))[:, None]  # 1 round the joint, 0 away from it and on the head
    body_ = np.exp(-(D[:, trunk_] - D[:, trunk_].min(1, keepdims=True)) / .04); body_ /= body_.sum(1, keepdims=True); share = smooth(-.08, .10, far_ - .03 * smooth(.0, .05, -w_[:, 1]))[:, None]  # under the arm the skin stays longer with the body: no slit there when the arm hangs
    new = np.zeros_like(W); new[:, limbs[0]] = share[:, 0]; new[:, trunk_] = (1 - share) * body_; W = W * (1 - here) + new * here
for _ in range(4): s_ = np.zeros_like(W); np.add.at(s_, edges[:, 0], W[edges[:, 1]]); np.add.at(s_, edges[:, 1], W[edges[:, 0]]); W = .5 * W + .5 * s_ / np.maximum(count, 1)
W[W < np.sort(W, 1)[:, -4:-3]] = 0; W /= W.sum(1, keepdims=True)
for k, b in enumerate(names):
    g = body.vertex_groups.new(name='mixamorig:' + b)
    for i in np.nonzero(W[:, k] > .004)[0]: g.add([int(i)], float(W[i, k]), 'REPLACE')
for o in parts:
    if o is not body: o.vertex_groups.new(name='mixamorig:Head').add(list(range(len(o.data.vertices))), 1, 'REPLACE')
    o.data.vertices.foreach_set('co', blender(grown(world(o))).ravel()); o.data.update(); o.parent = arm; o.modifiers.new('Armature', 'ARMATURE').object = arm


def each(m, kind):
    if kind == 'Whiskers': m['emissiveFactor'] = [.3, .29, .27]


finish(out, 'Made from a recipe by Yoga2 scripts/coach/make_animal.py; belongs to the person who made it', each)
