"""A coach's GLB from a recipe, run inside Blender by scripts/coach.mjs (npm run coach -- <id>):

  blender -b --python scripts/coach/make_coach.py -- coaches/<id>.json <assets folder> <out.glb>

MakeHuman's body (the Blender extension MPFB), shaped by the recipe's sliders, with hair, clothes, shoes and skin from
MakeHuman's own asset pack, on the Mixamo skeleton: the 22 joints Yoga2 moves (docs/GLB_IMPORT.md). Body and pack are
CC0, so what comes out is free to use. How to write a recipe: coaches/README.md.
"""
import importlib, json, math, os, sys

import addon_utils, bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from finish import finish

recipe_path, assets, out = sys.argv[sys.argv.index('--') + 1:]
R = json.load(open(recipe_path, encoding='utf8'))

package = next((m.__name__ for m in addon_utils.modules(refresh=True) if m.__name__.split('.')[-1] == 'mpfb'), None)
if not package: sys.exit('COACH_FAIL the Blender extension MPFB is not installed')
addon_utils.enable(package, default_set=True)
part = lambda name: importlib.import_module(f'{package}.services.{name.lower()}').__dict__[name]
Human, Target, Export = part('HumanService'), part('TargetService'), part('ExportService')


def asset(kind, name, end='.mhclo'):
    folder = os.path.join(assets, kind, name)
    files = [f for f in os.listdir(folder) if f.endswith(end)] if os.path.isdir(folder) else []
    if not files: sys.exit(f'COACH_FAIL no {kind} called {name}; there are: {", ".join(sorted(d for d in os.listdir(os.path.join(assets, kind)) if not d.startswith(".")))}')
    return os.path.join(folder, files[0])


def age(years):  # MakeHuman's slider: 25 years in the middle, 90 at the end. Coaches are grown up (coach.mjs checks too).
    return .5 + (max(20, min(90, years)) - 25) / 65 * .5 if years >= 25 else .5 - (25 - max(20, years)) / 15 * .3125


for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
b = R.get('body', {})
woman = R['sex'] == 'woman'
race = {'asian': 0.0, 'caucasian': 0.0, 'african': 0.0}; race[R.get('look', 'asian')] = 1.0
body = Human.create_human(macro_detail_dict=dict(gender=0.0 if woman else 1.0, age=age(R.get('age', 28)), muscle=b.get('muscle', .55), weight=b.get('weight', .45),
    proportions=b.get('proportions', .75), height=b.get('height', .5), cupsize=b.get('bust', .45), firmness=.7, race=race))
for name, value in R.get('targets', {}).items():  # 'eye-height2-incr' is both eyes: l-eye-… and r-eye-…
    found = [f for f in (Target.target_full_path(n) for n in (name, f'l-{name}', f'r-{name}')) if f and os.path.basename(f).split('.')[0] in (name, f'l-{name}', f'r-{name}')]
    if not found: sys.exit(f'COACH_FAIL no MakeHuman target called {name}')
    for f in sorted(set(found)): Target.load_target(body, f, weight=value)
rig = Human.add_builtin_rig(body, 'mixamo')


def ease_shoulders(o, reach=.26, turns=160):
    """The arm bone's hold on the skin fades over the shoulder instead of ending at a line, so a lifted arm makes no corner (issue 822)."""
    me = o.data; names = [g.name for g in o.vertex_groups]; W = np.zeros((len(me.vertices), len(names)), np.float64); co = np.array([v.co for v in me.vertices])
    for v in me.vertices:
        for g in v.groups: W[v.index, g.group] = g.weight
    bones = [i for i, n in enumerate(names) if n.startswith('mixamorig:')]; e = np.array([x.vertices for x in me.edges]); n = np.bincount(e.ravel(), minlength=len(co))[:, None]
    for side in ('Left', 'Right'):
        c = np.array(rig.matrix_world @ rig.data.bones[f'mixamorig:{side}Arm'].head_local); k = np.clip(1.25 * (1 - np.linalg.norm(co - c, axis=1) / reach), 0, 1)[:, None] * .6
        for _ in range(turns):
            B = W[:, bones]; s = np.zeros_like(B); np.add.at(s, e[:, 0], B[e[:, 1]]); np.add.at(s, e[:, 1], B[e[:, 0]]); W[:, bones] = B * (1 - k) + s / np.maximum(n, 1) * k
        for i in np.nonzero(k[:, 0] > 0)[0]:
            w = W[i, bones]; top = np.argsort(-w)[:4]; w = {bones[j]: w[j] for j in top if w[j] > .005}; t = sum(w.values())
            for j in bones:
                if j in w: o.vertex_groups[j].add([int(i)], w[j] / t, 'REPLACE')
                else: o.vertex_groups[j].remove([int(i)])


ease_shoulders(body)

Human.set_character_skin(asset('skins', R['skin'], '.mhmat'), body, skin_type='MAKESKIN')
tints, seen = {}, set()


def wear(kind, name, asset_type, tint=None):
    o = Human.add_mhclo_asset(asset(kind, name), body, asset_type=asset_type, subdiv_levels=0, material_type='MAKESKIN')
    o.name = f'{asset_type}-{name}'
    if tint: tints[o.name] = tint
    return o


wear('eyes', 'high-poly', 'Eyes')
# No teeth: the mouth stays closed, and they came through between the lips as a white line.
wear('eyelashes', R.get('eyelashes', 'eyelashes01'), 'Eyelashes')
wear('eyebrows', R.get('eyebrows', 'eyebrow001'), 'Eyebrows', R.get('hair', {}).get('color'))
if R.get('hair'): wear('hair', R['hair']['style'], 'Hair', R['hair'].get('color'))
# Clothes stand 4 mm off the skin, or it comes through them at a bent hip.
for c in R['clothes']:
    o = wear('clothes', c['name'], 'Clothes', c.get('colors') or c.get('color'))
    off = [v.normal * .004 for v in o.data.vertices]
    for block in ([k.data for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else [o.data.vertices]):
        for point, d in zip(block, off): point.co = point.co + d

# The shape becomes the mesh itself; MakeHuman's helper points and the skin under the clothes go.
Export.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True)
Target.bake_targets(body) if body.data.shape_keys else None
srgb = lambda c: [int(c.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def picture(material):
    """the colour picture of a MakeSkin material"""
    nodes = [n for n in material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
    return next((n.image for n in nodes if 'diffuse' in (n.name + n.label + n.image.name).lower()), nodes[0].image if nodes else None)


def halves(o, w, h):
    """where on the picture the upper and the lower clothes are. A suit is one mesh of loose pieces (a shirt, trousers): a piece
    whose top is at the waist or below is a lower one."""
    me, uv = o.data, o.data.uv_layers.active.data; z = np.array([(o.matrix_world @ v.co).z for v in me.vertices]); root = np.arange(len(z))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for e in me.edges: a, b = find(e.vertices[0]), find(e.vertices[1]); root[a] = b
    piece = np.array([find(i) for i in range(len(z))]); waist = (rig.matrix_world @ rig.data.bones['mixamorig:Spine1'].head_local).z
    low = {k for k in set(piece) if z[piece == k].max() < waist}; at = np.zeros((2, h, w), bool)
    for poly in me.polygons:
        q = np.array([uv[i].uv for i in poly.loop_indices]) * (w, h); a = np.clip(np.floor(q.min(0)).astype(int) - 1, 0, (w - 1, h - 1)); c = np.clip(np.ceil(q.max(0)).astype(int) + 1, 0, (w, h))
        at[int(piece[poly.vertices[0]] in low), a[1]:c[1], a[0]:c[0]] = True
    return at[0] & ~at[1], at[1]


for o in [x for x in bpy.data.objects if x.type == 'MESH']:
    kind = o.name.split('-')[0]
    for slot in o.material_slots:
        img = picture(slot.material)
        if not img: continue
        w, h = img.size; most = 2048 if o is body else 1024
        img = img.copy()
        if max(w, h) > most: img.scale(round(w * most / max(w, h)), round(h * most / max(w, h)))
        w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        tint = tints.get(o.name)
        if tint:  # the cloth's own folds and the hair's own strands, in the colour asked for
            parts = [(np.ones((h, w), bool), tint)] if isinstance(tint, str) else list(zip(halves(o, w, h), (tint[0], tint[-1])))
            light = px[..., :3] @ np.array([.3, .59, .11], np.float32); shown = px[..., 3] > .5
            for where, colour in parts:
                if colour is None: continue
                at = where & shown
                if not at.any(): continue
                mid = np.median(light[at]); k = np.clip((light / max(mid, .05)) ** .7, .4, 1.4)[..., None]
                px[..., :3] = np.where(where[..., None], np.clip(np.array(srgb(colour), np.float32) * k, 0, 1), px[..., :3])
        new = bpy.data.images.new(f'{o.name}-colour', w, h, alpha=True); new.pixels.foreach_set(px.ravel()); new.pack()
        m = bpy.data.materials.new(o.name if o is not body else 'Body'); m.use_nodes = True; t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = t.nodes.new('ShaderNodeTexImage'); tex.image = new; t.links.new(tex.outputs['Color'], p.inputs['Base Color'])
        if kind in ('Hair', 'Eyelashes', 'Eyebrows', 'Eyes'): t.links.new(tex.outputs['Alpha'], p.inputs['Alpha'])
        p.inputs['Roughness'].default_value = .25 if kind == 'Eyes' else .6 if o is body else .85; p.inputs['Metallic'].default_value = 0
        slot.material = m
    for poly in o.data.polygons: poly.use_smooth = True

low = min((o.matrix_world @ v.co).z for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices); rig.location.z -= low


def each(m, kind):
    # Hair is cards with holes: cut out, not blended, so that nothing shows through in the wrong order.
    if kind == 'Hair': m.update(alphaMode='MASK', alphaCutoff=.35, doubleSided=True)
    elif kind in ('Eyelashes', 'Eyebrows', 'Eyes'): m.update(alphaMode='BLEND', doubleSided=kind != 'Eyes')
    elif kind == 'Clothes': m['doubleSided'] = True
    if kind == 'Eyelashes' and R['sex'] == 'man': m['pbrMetallicRoughness']['baseColorFactor'][3] = .35  # a man's, not made up


finish(out, 'MakeHuman body and assets: CC0', each)
