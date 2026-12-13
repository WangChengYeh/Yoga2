"""Blender 4.3+: build the CC0 Luna mobile character from the pinned source.
Run: blender -b -t 4 --python scripts/build-coach.py -- SOURCE.glb OUTPUT.glb

The source is 300,000 triangles on an atlas of several hundred small texture
pieces. Shrinking that mesh in place pulls the pieces' edges out of line and
leaves cracks on the face and clothes (the person, 2026-12-12: 「把Luna 教練修漂亮，
不要有破圖」). So the mobile mesh is welded into one closed surface, reduced,
given a new texture layout of large pieces, and its colour, surface detail
(normal map) and roughness are baked from the full source with wide margins.
"""
import bpy, sys, os, json, math
from mathutils import Vector, Matrix
args=sys.argv[sys.argv.index('--')+1:]
source,output=args[:2]
TRIANGLES=38000            # tests/character-asset.test.js allows 40,000
BASE,DETAIL,ROUGH=2048,1024,512
NORMAL_STRENGTH=.35        # the glTF normalTexture.scale (issue 341)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(source))
scene=bpy.context.scene
arm=next(o for o in scene.objects if o.type=='ARMATURE')
high=next(o for o in scene.objects if o.type=='MESH' and len(o.data.vertices)>1000)
for o in [arm,high]:
 if o.animation_data:o.animation_data_clear()
for p in arm.pose.bones:p.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
# Match the existing application's stable humanoid names, from hips upward.
rename={'Spine':'LunaTempUpper','Spine02':'Spine','Spine01':'Spine1','LunaTempUpper':'Spine2','neck':'Neck'}
for old,new in rename.items():
 if arm.data.bones.get(old):arm.data.bones[old].name=new
 if high.vertex_groups.get(old):high.vertex_groups[old].name=new
# Auxiliary head influences follow Head in this application.
head=high.vertex_groups.get('Head')
aux=[g.index for g in high.vertex_groups if g.name in ['headfront','head_end']]
for v in high.data.vertices:
 amount=sum(g.weight for g in v.groups if g.group in aux)
 if amount:head.add([v.index],amount,'ADD')
for name in ['headfront','head_end']:
 if high.vertex_groups.get(name):high.vertex_groups.remove(high.vertex_groups[name])

def select(*objs,active=None):
 bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.object and bpy.context.object.mode!='OBJECT' else None
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=active or objs[0]

# The mobile mesh: a copy of the source, welded at the texture seams so the
# reduction sees one surface, then reduced to the triangle budget.
low=high.copy();low.data=high.data.copy();scene.collection.objects.link(low)
select(low)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=1e-5)
bpy.ops.object.mode_set(mode='OBJECT')
faces=sum(len(p.vertices)-2 for p in low.data.polygons)
dec=low.modifiers.new('Mobile topology','DECIMATE');dec.ratio=TRIANGLES/faces;dec.use_collapse_triangulate=True
bpy.ops.object.modifier_move_to_index(modifier=dec.name,index=0)
bpy.ops.object.modifier_apply(modifier=dec.name)
for poly in low.data.polygons:poly.use_smooth=True
# A new layout of large texture pieces, used for every baked map.
for layer in list(low.data.uv_layers):low.data.uv_layers.remove(layer)
low.data.uv_layers.new(name='UVMap')
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.004,area_weight=.3,correct_aspect=True,scale_to_bounds=False)
bpy.ops.uv.pack_islands(rotate=True,margin=.006)
bpy.ops.object.mode_set(mode='OBJECT')

# Bake colour, normal and roughness from the full source.
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=4
bake=scene.render.bake;bake.use_selected_to_active=True;bake.cage_extrusion=.005;bake.max_ray_distance=.02;bake.margin=24;bake.margin_type='EXTEND'
mat=bpy.data.materials.new('Luna');mat.use_nodes=True;low.data.materials.clear();low.data.materials.append(mat)
nodes=mat.node_tree.nodes;links=mat.node_tree.links;bsdf=nodes['Principled BSDF']
def target(name,size,colour):
 image=bpy.data.images.new(name,size,size,alpha=False);image.colorspace_settings.name='sRGB' if colour else 'Non-Color'
 node=nodes.new('ShaderNodeTexImage');node.image=image;nodes.active=node;return image,node
# The source material's metallic glare is not wanted on skin.
for material in high.data.materials:
 if material and material.use_nodes:
  b=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  for link in list(b.inputs['Metallic'].links):material.node_tree.links.remove(link)
  b.inputs['Metallic'].default_value=0

# Colour: each texel takes the source colour at the NEAREST point of the full
# surface. A ray bake drags skin colour down the waistband and hems, where the
# reduction turned the step between skin and fabric into a slope.
import numpy as np
from mathutils.bvhtree import BVHTree
def world_mesh(o):
 me=o.data;co=np.empty(len(me.vertices)*3,np.float64);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
 M=np.array(o.matrix_world);co=co@M[:3,:3].T+M[:3,3]
 me.calc_loop_triangles();n=len(me.loop_triangles)
 tv=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('vertices',tv);tl=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('loops',tl)
 uv=np.empty(len(me.loops)*2,np.float64);me.uv_layers.active.data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
 return co,tv.reshape(-1,3),uv[tl.reshape(-1,3)]
def bary(p,a,b,c):
 v0,v1,v2=b-a,c-a,p-a
 d00=(v0*v0).sum(-1);d01=(v0*v1).sum(-1);d11=(v1*v1).sum(-1);d20=(v2*v0).sum(-1);d21=(v2*v1).sum(-1)
 den=np.where(np.abs(d00*d11-d01*d01)<1e-20,1e-20,d00*d11-d01*d01);v=(d11*d20-d01*d21)/den;w=(d00*d21-d01*d20)/den
 return np.stack([1-v-w,v,w],-1)
def nearest_colour(image):
 S=image.size[0]
 src=next(n.image for m in high.data.materials for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and 'basecolor' in n.image.name.lower())
 SW,SH=src.size;px=np.empty(SW*SH*4,np.float32);src.pixels.foreach_get(px);px=px.reshape(SH,SW,4)[...,:3]
 lco,ltri,luv=world_mesh(low);hco,htri,huv=world_mesh(high)
 tree=BVHTree.FromPolygons([tuple(v) for v in hco],[tuple(int(x) for x in t) for t in htri])
 texel=[];where=[]
 for t in range(len(ltri)):
  u=luv[t]*S;x0,y0=np.floor(u.min(0)).astype(int);x1,y1=np.ceil(u.max(0)).astype(int)
  xs,ys=np.meshgrid(np.arange(max(x0,0),min(x1,S)),np.arange(max(y0,0),min(y1,S)))
  if xs.size==0:continue
  p=np.stack([xs.ravel()+.5,ys.ravel()+.5],-1);w=bary(p,u[0],u[1],u[2]);inside=(w>=-.02).all(-1)
  if not inside.any():
   # A sliver smaller than a texel: no texel centre falls inside, and if its
   # piece sits far from the others its texels stayed black (dark marks in the
   # armpit). Colour the texels under its corners and centre instead.
   p=np.vstack([u,u.mean(0)[None]]);xs=np.clip(np.floor(p[:,0]).astype(int),0,S-1);ys=np.clip(np.floor(p[:,1]).astype(int),0,S-1)
   w=np.vstack([np.eye(3),np.full((1,3),1/3)]);inside=np.ones(4,bool)
  texel.append(ys.ravel()[inside]*S+xs.ravel()[inside]);where.append(w[inside]@lco[ltri[t]])
 texel=np.concatenate(texel);where=np.concatenate(where)
 face=np.empty(len(where),np.int64);hit=np.empty((len(where),3))
 for i,q in enumerate(where):
  loc,_,f,_=tree.find_nearest(q);face[i]=f;hit[i]=loc
 a,b,c=hco[htri[face,0]],hco[htri[face,1]],hco[htri[face,2]]
 w=np.clip(bary(hit,a,b,c),0,1);w/=w.sum(-1,keepdims=True)
 uv=(w[:,:,None]*huv[face]).sum(1)
 fx=np.clip(uv[:,0]*SW-.5,0,SW-1.001);fy=np.clip(uv[:,1]*SH-.5,0,SH-1.001);ix=fx.astype(int);iy=fy.astype(int);dx=(fx-ix)[:,None];dy=(fy-iy)[:,None]
 col=px[iy,ix]*(1-dx)*(1-dy)+px[iy,ix+1]*dx*(1-dy)+px[iy+1,ix]*(1-dx)*dy+px[iy+1,ix+1]*dx*dy
 out=np.zeros((S*S,3),np.float32);have=np.zeros(S*S,bool);out[texel]=col;have[texel]=True
 out=out.reshape(S,S,3);have=have.reshape(S,S)
 for _ in range(24):  # grow every piece outward into its margin
  acc=np.zeros_like(out);n=np.zeros((S,S),np.float32)
  for sy,sx in [(0,1),(0,-1),(1,0),(-1,0)]:
   m=np.roll(have,(sy,sx),(0,1));acc+=np.roll(out,(sy,sx),(0,1))*m[...,None];n+=m
  grow=(~have)&(n>0);out[grow]=acc[grow]/n[grow][:,None];have|=grow
 rgba=np.concatenate([out,np.ones((S,S,1),np.float32)],-1)
 image.pixels.foreach_set(rgba.ravel());image.update()
 print('LUNA_COLOUR',len(texel))
select(high,low,active=low)
base,base_node=target('luna_basecolor',BASE,True)
nearest_colour(base)
detail,detail_node=target('luna_normal',DETAIL,False)
bpy.ops.object.bake(type='NORMAL',normal_space='TANGENT')
# Hands: the normal bake's rays from one finger hit the next, which left dark blotches on the
# fingers (the person, 2026-12-12: 「手指髒髒的」). The hands keep their mesh's own smooth shading.
def flat_hands(image,grow=4):
 S=image.size[0];groups={g.index for g in low.vertex_groups if g.name in ('LeftHand','RightHand')}
 onhand=np.array([sum(x.weight for x in v.groups if x.group in groups)>.5 for v in low.data.vertices])
 _,ltri,luv=world_mesh(low);mask=np.zeros((S,S),bool)
 for t in np.nonzero(onhand[ltri].any(1))[0]:
  u=luv[t]*S;x0,y0=np.floor(u.min(0)).astype(int);x1,y1=np.ceil(u.max(0)).astype(int)
  xs,ys=np.meshgrid(np.arange(max(x0-1,0),min(x1+1,S)),np.arange(max(y0-1,0),min(y1+1,S)))
  if xs.size==0:continue
  inside=(bary(np.stack([xs.ravel()+.5,ys.ravel()+.5],-1),u[0],u[1],u[2])>=-.05).all(-1)
  mask[ys.ravel()[inside],xs.ravel()[inside]]=True
 for _ in range(grow):mask|=np.roll(mask,1,0)|np.roll(mask,-1,0)|np.roll(mask,1,1)|np.roll(mask,-1,1)
 px=np.empty(S*S*4,np.float32);image.pixels.foreach_get(px);px=px.reshape(S,S,4);px[mask,:3]=(.5,.5,1.);image.pixels.foreach_set(px.ravel());image.update()
 print('LUNA_FLAT_HANDS',int(mask.sum()))
flat_hands(detail)
rough,rough_node=target('luna_roughness',ROUGH,False)
bpy.ops.object.bake(type='ROUGHNESS')
# Final material: baked colour, normal detail and a matte roughness.
links.new(base_node.outputs['Color'],bsdf.inputs['Base Color'])
nm=nodes.new('ShaderNodeNormalMap');links.new(detail_node.outputs['Color'],nm.inputs['Color']);links.new(nm.outputs['Normal'],bsdf.inputs['Normal'])
# Weak normal detail (issue 341, 「醜被放大」 → 「重畫貼圖」): at the hems the bake caught the source's rolled
# edges at a slant, which lit up as black specks (back of the top, the neckline) and a frayed light rim
# close up. The colour has none of it; at 0.35 the specks are gone and the fabric still has its weave.
nm.inputs['Strength'].default_value=NORMAL_STRENGTH
links.new(rough_node.outputs['Color'],bsdf.inputs['Roughness'])
bsdf.inputs['Metallic'].default_value=0
for image in [base,detail,rough]:image.file_format='JPEG';image.pack()
bpy.data.objects.remove(high,do_unlink=True)

# Joints. Weights came over from the source with the reduction. Smooth them
# where two big joints meet (hips with the thighs, shoulders with the chest),
# so the crotch does not fold into a V in a wide stance and the armpit holds
# its shape with the arms up.
def smooth_region(groups,centre,radius,rounds=8,amount=.5):
 me=low.data;index={g.name:g.index for g in low.vertex_groups};ids=[index[g] for g in groups if g in index]
 near=[v.index for v in me.vertices if (low.matrix_world@v.co-centre).length<radius]
 nearset=set(near);nb={i:set() for i in near}
 for e in me.edges:
  a,b=e.vertices
  if a in nearset:nb[a].add(b)
  if b in nearset:nb[b].add(a)
 w=lambda v,g:next((x.weight for x in me.vertices[v].groups if x.group==g),0.)
 for _ in range(rounds):
  new={}
  for i in near:
   if not nb[i]:continue
   fall=1-(low.matrix_world@me.vertices[i].co-centre).length/radius
   new[i]={g:w(i,g)*(1-amount*fall)+amount*fall*sum(w(n,g) for n in nb[i])/len(nb[i]) for g in ids}
  for i,ws in new.items():
   for g,value in ws.items():
    if value>1e-4:low.vertex_groups[g].add([i],value,'REPLACE')
    else:low.vertex_groups[g].remove([i])
def joint(name):return arm.matrix_world@arm.data.bones[name].head_local
def heat_weights(groups,centre_z,below,above):
 """Blender's bone-heat weights for these joints, blended in around a height band."""
 copy=low.copy();copy.data=low.data.copy();scene.collection.objects.link(copy)
 for g in list(copy.vertex_groups):copy.vertex_groups.remove(g)
 for m in list(copy.modifiers):copy.modifiers.remove(m)
 mw=low.matrix_world.copy();copy.parent=None;copy.matrix_world=mw;select(copy,arm,active=arm)
 bpy.ops.object.parent_set(type='ARMATURE_AUTO')
 me=low.data;cme=copy.data
 index={g.name:g.index for g in low.vertex_groups};cindex={g.index:g.name for g in copy.vertex_groups}
 done=0
 for v,cv in zip(me.vertices,cme.vertices):
  z=(low.matrix_world@v.co).z
  if z<centre_z-below or z>centre_z+above:continue
  t=min(1,(z-(centre_z-below))/(below*.35),((centre_z+above)-z)/(above*.35))
  heat={cindex[g.group]:g.weight for g in cv.groups if cindex[g.group] in groups}
  have={n:next((g.weight for g in v.groups if g.group==index[n]),0.) for n in groups}
  total=sum(have.values());hsum=sum(heat.values())
  if total<1e-3 or hsum<1e-3:continue
  for n in groups:
   value=(1-t)*have[n]+t*heat.get(n,0.)/hsum*total
   if value>1e-4:low.vertex_groups[index[n]].add([v.index],value,'REPLACE')
   else:low.vertex_groups[index[n]].remove([v.index])
  done+=1
 bpy.data.objects.remove(copy,do_unlink=True)
 print('LUNA_HEAT',groups[0],done)
# The collarbones where a body has them (issue 426; the person: 「可以參考 ChatGPT avatar 的骨架」). The source
# starts both shoulder bones at the spine, level with the shoulder joints, so lifting them swung the chest.
# The ChatGPT avatar's rig, like a body, starts each one beside the top of the breastbone, just under the
# base of the neck, 42% of the way out to the shoulder joint, and runs down to it. Moved before the weights,
# so the bone-heat weights below see the new bones.
COLLAR_OUT,COLLAR_BELOW_NECK=.42,.025
select(arm);bpy.ops.object.mode_set(mode='EDIT')
inv=arm.matrix_world.inverted();neck=arm.matrix_world@arm.data.edit_bones['Neck'].head
for side in ['Left','Right']:
 b=arm.data.edit_bones[f'{side}Shoulder'];a=arm.data.edit_bones[f'{side}Arm']
 shoulder=arm.matrix_world@a.head;inner=shoulder.copy();inner.x*=COLLAR_OUT;inner.z=neck.z-COLLAR_BELOW_NECK
 a.use_connect=False;roll=b.roll;b.head=inv@inner;b.tail=inv@shoulder;b.roll=roll
bpy.ops.object.mode_set(mode='OBJECT')
print('LUNA_COLLAR',[tuple(round(c,3) for c in arm.matrix_world@arm.data.bones[f'{s}Shoulder'].head_local) for s in ['Left','Right']])
heat_weights(['Hips','LeftUpLeg','RightUpLeg','Spine'],joint('LeftUpLeg').z,.22,.12)
# The armpit with the arms up (the person, 2026-12-12: 「腋下 破圖」): the source's
# weights move the top's side edge and the skin under it apart, so the edge
# stands out like a fin. Bone-heat weights in the band from the chest to the
# shoulders keep cloth and skin that lie together moving together.
# Up to the base of the neck (issue 426, 「肩膀的形狀不對，應該外側向上」): with the arms up the collarbone lifts
# the shoulder's outer end; the band stopped 5 cm above the shoulder joint, so the top of the shoulder kept
# the source's chest weights and tore (6–7 cm) instead of rising with it.
heat_weights(['Spine2','Spine1','Neck','LeftShoulder','LeftArm','RightShoulder','RightArm'],joint('LeftArm').z,.24,.16)
for side in ['Left','Right']:
 smooth_region(['Spine2','Spine1',f'{side}Shoulder',f'{side}Arm'],joint(f'{side}Arm'),.11)
 # The flank under the armpit (issue 426): with the shoulder lifting, the step from the lower back's weights
 # to the arm's drew one row of edges out 6–7 cm; spread it over the side, down to the waist.
 smooth_region(['Spine','Spine1','Spine2',f'{side}Shoulder',f'{side}Arm'],joint(f'{side}Arm')-Vector((0,0,.08)),.18,rounds=12)
select(low)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)

# A real facial target. Coordinates are Blender Z-up, facing -Y.
low.shape_key_add(name='Basis')
jaw=low.shape_key_add(name='jawOpen')
head_index=low.vertex_groups['Head'].index
front=Vector((0,-1,0))
head_origin=joint('Head')
lip_z=head_origin.z+.055
changed=0
for v in low.data.vertices:
 head_weight=sum(g.weight for g in v.groups if g.group==head_index)
 world=low.matrix_world@v.co
 dx=(world.x-head_origin.x)/.045;dz=(world.z-lip_z)/.045
 face_depth=(world-head_origin).dot(front)
 influence=max(0,1-dx*dx-dz*dz)
 if head_weight>.8 and face_depth>.025 and influence>0:
  lower=max(0,min(1,(lip_z-world.z)/.025+.2))
  delta=Vector((0,0,-.007*influence*lower))
  jaw.data[v.index].co=v.co+low.matrix_world.inverted().to_3x3()@delta
  if delta.length>1e-6:changed+=1
jaw.value=0
low.name='LunaBody';low.data.name='LunaBody'
low['character']='Luna';low['source']='Grab3D woman-base-character';low['license']='CC0-1.0'
select(low,arm)
os.makedirs(os.path.dirname(os.path.abspath(output)),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(output),export_format='GLB',use_selection=True,export_animations=False,export_morph=True,export_morph_normal=False,export_image_format='JPEG',export_jpeg_quality=86,export_extras=True,export_yup=True,export_skins=True,export_tangents=False)
print('LUNA_BUILD',json.dumps({'vertices':len(low.data.vertices),'triangles':sum(len(p.vertices)-2 for p in low.data.polygons),'mouth_vertices':changed,'bytes':os.path.getsize(output)}))
