"""Out of Blender, into a GLB the app shows well. Used by make_coach.py (people) and make_animal.py (animals)."""
import json, os, struct

import bpy


def finish(out, copyright, each=None):
    """Everything in the scene into `out`. each(material, kind): what is special about one material (kind: its name up to
    the first '-'). A third of every colour shines by itself, as Luna's does: the app's lights are strong, and a face
    under them alone is hard."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_morph=False, export_apply=False, export_image_format='AUTO', export_yup=True, use_selection=True)
    d = open(out, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n])
    for m in j.get('materials', []):
        b = m.setdefault('pbrMetallicRoughness', {})
        if 'baseColorTexture' in b: b['baseColorFactor'] = [.65, .65, .65, 1]; m['emissiveTexture'] = dict(b['baseColorTexture']); m['emissiveFactor'] = [.35] * 3
        if each: each(m, m['name'].split('-')[0])
    j['asset']['copyright'] = copyright
    s = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); s += b' ' * (-len(s) % 4)
    open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 20 + len(s) + len(d) - 20 - n) + struct.pack('<I', len(s)) + b'JSON' + s + d[20 + n:])
    print('COACH_OK', out, os.path.getsize(out))
