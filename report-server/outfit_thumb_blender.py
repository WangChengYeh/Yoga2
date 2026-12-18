"""Run by Blender (outfit_thumbs.py): one 造型 GLB → a small front picture, head to knees, for its button in 我的造型 (issue 1147)."""
import bpy, sys, mathutils
argv = sys.argv[sys.argv.index('--') + 1:]; src, out, w, h = argv[0], argv[1], int(argv[2]), int(argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
pts = [o.matrix_world @ mathutils.Vector(c) for o in bpy.context.scene.objects if o.type == 'MESH' for c in o.bound_box]
lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
mid = (lo + hi) / 2; tall = hi.z - lo.z; wide = max(hi.x - lo.x, 1e-3)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = tall * 0.74
co = bpy.data.objects.new('c', cam); bpy.context.scene.collection.objects.link(co)
co.location = (mid.x, lo.y - 10, hi.z - tall * 0.35); co.rotation_euler = (1.5708, 0, 0); bpy.context.scene.camera = co
s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'; s.eevee.taa_render_samples = 8
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 3; so = bpy.data.objects.new('s', sun); so.rotation_euler = (0.9, 0, 0.3); s.collection.objects.link(so)
s.render.resolution_x, s.render.resolution_y = w, h; s.render.film_transparent = False
s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.86, 0.92, 0.86, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0; s.view_settings.view_transform = 'Standard'
s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 82; s.render.filepath = out
bpy.ops.render.render(write_still=True)
