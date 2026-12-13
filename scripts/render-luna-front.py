# Luna's front picture as Blender's Workbench "Studio" render: the look the person chose for the
# coach (2026-12-13: 「這張比較好看」「我們要 match 這張」). src/coach-look.js shades the coach in the
# app to match this picture; docs/LUNA_FRONT_RENDER.md tells how they were matched.
#   /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 --python scripts/render-luna-front.py -- \
#     public/models/luna-v2.glb docs/images/luna-front-studio [--dark]
# Writes <out>.png (1200×1600) and <out>.json (joint positions in the world and in the picture, 0–1).
# The pose is the GLB's own (arms down in an A); the light background is #e3e4e2, --dark gives #383838.
import bpy, sys, json, math
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view

args = sys.argv[sys.argv.index('--') + 1:]
src, out, dark = args[0], args[1], '--dark' in args
bpy.ops.wm.read_factory_settings(use_empty=True)          # Blender's defaults: AgX colour, Workbench "Default" studio light
bpy.ops.import_scene.gltf(filepath=src)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
for pb in arm.pose.bones: pb.matrix_basis = Matrix()       # the GLB's rest pose
bpy.context.view_layer.update()
joints = {}
for n in ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
          'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']:
    pb = arm.pose.bones.get(n)
    if pb: joints[n] = list(arm.matrix_world @ pb.head)
bpy.ops.object.mode_set(mode='OBJECT')

sc = bpy.context.scene
cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0          # 2 m tall picture, centred 0.95 m up, from the front
cam.location = (0, -5, 0.95); cam.rotation_euler = (math.pi / 2, 0, 0)
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'                          # lights fixed to the view
sc.display.shading.color_type = 'TEXTURE'                    # the texture's colours as they are
sc.render.resolution_x, sc.render.resolution_y = 1200, 1600
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new('background')
sc.world.color = (0.05, 0.05, 0.05) if dark else (3.0, 3.15, 2.9)   # after AgX: #383838 or #e3e4e2
sc.render.filepath = out + '.png'
bpy.ops.render.render(write_still=True)
pixels = {k: list(world_to_camera_view(sc, cam, Vector(v)))[:2] for k, v in joints.items()}
json.dump({'world': joints, 'img': pixels}, open(out + '.json', 'w'), indent=1)
