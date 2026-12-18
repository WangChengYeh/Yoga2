"""Two-piece garment UV baking for the existing Luna rig.

Usage: python3 scripts/coach/bake_wear.py PREPARED_FOLDER BASE.glb OUTPUT.glb
Pass --auto to select only confidently supported narrow two-piece styles; exit 3 if not supported.
PREPARED_FOLDER: photo.jpg, mask.png, reference.json and ref.jpg produced by outfit-job.
Requires numpy, scipy and Pillow. Front view with arms away from torso; inferred back.
This does not modify geometry or skin weights. Not a general-purpose clothing mesh fitter.
"""
import json,struct,io,sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, binary_fill_holes
from scipy.spatial import cKDTree
auto='--auto' in sys.argv[4:]
def unsupported(reason):
 print('BAKE_UNSUPPORTED '+reason, flush=True)
 raise SystemExit(3 if auto else 1)
folder=Path(sys.argv[1]); dst=Path(sys.argv[3]); base=Path(sys.argv[2]).read_bytes()
n=struct.unpack_from('<I',base,12)[0];j=json.loads(base[20:20+n]);bin=base[28+n:]
def a(i):
 x=j['accessors'][i];v=j['bufferViews'][x['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[x['type']];d={5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[x['componentType']];return np.frombuffer(bin,dtype=d,count=x['count']*k,offset=v.get('byteOffset',0)+x.get('byteOffset',0)).reshape(-1,k)
if j['materials'][0].get('name') != 'Body' or j['materials'][1].get('name') != 'Head' or len(j['skins'][0]['joints']) != 52:
 raise SystemExit('Unsupported base: expected the stock Luna rig and body atlas')
p=j['meshes'][0]['primitives'][0];pos=a(p['attributes']['POSITION']);uv=a(p['attributes']['TEXCOORD_0']);norm=a(p['attributes']['NORMAL']);idx=a(p['indices']).reshape(-1,3)
v=j['bufferViews'][j['images'][0]['bufferView']];im=Image.open(io.BytesIO(bin[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGB');S=2048; orig=np.array(im.resize((S,S),Image.Resampling.LANCZOS));out=orig.copy()
ref=json.load(open(folder/'reference.json')); image=np.array(Image.open(folder/'photo.jpg').convert('RGB')); H,W=image.shape[:2]; mask=np.array(Image.open(folder/'mask.png').convert('L'))>128
if mask.shape != (H,W) or mask.sum()<W*H*.025: raise SystemExit('Missing or invalid foreground mask')
ys,xs=np.nonzero(mask);l,r,t,b=np.percentile(xs,.3)/W,np.percentile(xs,99.7)/W,np.percentile(ys,.3)/H,np.percentile(ys,99.7)/H;L,T,R,B=ref['box'];J={k:np.array([(l+r)/2+(x-(L+R)/2)*(b-t)/(B-T),t+(y-T)/(B-T)*(b-t)])*[W,H] for k,(x,y,_) in ref['joints'].items()}
m=a(j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1);bones={j['nodes'][k]['name']:np.linalg.inv(m[i])[:3,3] for i,k in enumerate(j['skins'][0]['joints'])}
hips=(bones['LeftUpLeg']+bones['RightUpLeg'])/2; neck=bones['Neck']; foot=(bones['LeftFoot']+bones['RightFoot'])/2; shoulder=(bones['LeftArm'][0]-bones['RightArm'][0])/2
phips=(J['left_upLeg_joint']+J['right_upLeg_joint'])/2; pneck=J['neck_1_joint']; pfoot=(J['left_foot_joint']+J['right_foot_joint'])/2; pshoulder=(J['left_shoulder_1_joint'][0]-J['right_shoulder_1_joint'][0])/2
# Avoid background pixels near the silhouette when the edited image slightly changes width.
_,nearest=distance_transform_edt(~mask,return_indices=True)
source=image[nearest[0],nearest[1]]
def lab(c):
 l=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1,1.089])
 f=np.where(l>.008856,np.cbrt(l),7.787*l+16/116)
 return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
# Stock reference arm/shin samples. No intermediate conservative garment reader is needed.
own=np.array(Image.open(folder/'ref.jpg').convert('RGB'))/255
RH,RW=own.shape[:2]
def R(n): return np.array(ref['joints'][n+'_joint'][:2]) * [RW,RH]
def rat(q): return own[int(np.clip(q[1],0,RH-1)),int(np.clip(q[0],0,RW-1))]
rhalf=abs(R('left_shoulder_1')[0]-R('right_shoulder_1')[0])/2
bare=[]
for side in ('left','right'):
 bare += [rat(R(side+'_shoulder_1')+(R(side+'_hand')-R(side+'_shoulder_1'))*k+(0,o)) for k in np.linspace(.25,1.1,9) for o in (-rhalf*.04,rhalf*.04)]
 bare += [rat(R(side+'_upLeg')+(R(side+'_foot')-R(side+'_upLeg'))*k+(o,0)) for k in np.linspace(.5,1,8) for o in (-rhalf*.08,0,rhalf*.08)]
palette=np.asarray(bare)
skinref=np.median(lab(palette),axis=0)
def skin_distance(c):
 k=lab(c.astype(np.float32)/255)-skinref
 return np.sqrt(np.sum((k*np.array([.25,1,1]))**2,axis=-1))
# The photo supplies both connected garment silhouettes, not an assumed number of trouser legs.
X,Y=np.meshgrid(np.arange(W),np.arange(H))
height=np.where(Y<=phips[1],(phips[1]-Y)/(phips[1]-pneck[1]),(phips[1]-Y)/(pfoot[1]-phips[1]))
torso=(np.abs(X-phips[0])<pshoulder*1.35)&(height<1.12)&(height>-.35)
# Use skin from the uploaded image itself, not just stock avatar; reference is for old texture.
arm_zone=(np.abs(X-phips[0])>pshoulder*1.55)&(height>.40)&(height<1.1)
leg_zone=(height<-.36)&(height>-.75)
samples=image[(arm_zone|leg_zone)&mask]
if len(samples)<100: unsupported('not enough visible skin for colour registration')
target_skin=np.median(lab(samples[::8].astype(float)/255),axis=0)
newd=lab(image.astype(np.float32)/255)-target_skin
distance_new=np.sqrt(np.sum((newd*np.array([.20,1,1]))**2,axis=-1))
raw=(distance_new>13)&mask&torso
def component(m,region):
 labels,n=label(m&region)
 counts=np.bincount(labels.ravel());counts[0]=0
 if n==0: unsupported('no garment')
 # component that carries the central clothing, retain independent fine straps that touch the main panel.
 k=counts.argmax(); picked=labels==k
 if picked.sum()<max(250,W*H*.001): unsupported('too little cloth')
 return binary_fill_holes(picked)
topmask=component(raw,height>.36)
botmask=component(raw,height<.36)
newcloth=topmask|botmask
Image.fromarray((newcloth*255).astype("uint8")).save(folder/"bake-mask.png")
bottom_color=np.median(image[botmask],axis=0)
print('source components',topmask.sum(),botmask.sum(), 'hips',phips, 'neck',pneck)
# Soft antialiasing preserves a thin strap without a morphological opening that would erase it.
sd=distance_transform_edt(newcloth)-distance_transform_edt(~newcloth)
clothalpha=np.clip(.5+sd/3,0,1)
_, clothnearest=distance_transform_edt(~newcloth,return_indices=True)
clothimage=image[clothnearest[0],clothnearest[1]]
# Actual source coordinates for mesh points in bind pose.
y=pos[:,1]; h=(y-hips[1])/(neck[1]-hips[1]); py=np.where(h>=0,phips[1]-h*(phips[1]-pneck[1]),phips[1]+(hips[1]-y)/(hips[1]-foot[1])*(pfoot[1]-phips[1])); px=phips[0]+(pos[:,0]-hips[0])/shoulder*pshoulder
# Register cropped upper body using the visible shoulder straps, rather than the stock neck landmark.
# Align the bottom with the silhouette crotch; extend the central panel through the saddle.
strap_top=np.where(topmask)[0].min()
shoulder_y=(bones['LeftArm'][1]+bones['RightArm'][1])/2
crotch=pos[(np.abs(pos[:,0])<.008)&(pos[:,1]<hips[1]),1].min()
crotch_rows=np.where(~mask[int(phips[1]-.11*(b-t)*H):,int(phips[0])])[0]
if len(crotch_rows)==0: unsupported('cannot locate crotch silhouette')
photo_crotch=int(phips[1]-.11*(b-t)*H)+crotch_rows[0]
strap_row=topmask[min(H-1,strap_top+int(.03*(b-t)*H))]; thin_strap=strap_row.sum()<pshoulder*.28
triangle=np.count_nonzero(botmask[max(0,photo_crotch-8)]) < pshoulder*.35
if auto:
 # This projection deliberately handles compact, sleeveless two-piece garments only.
 # Reject candidates that might actually be sleeves, long trousers or a connected dress.
 arm=arm_zone&mask; leg=leg_zone&mask
 skin_match=np.linalg.norm((target_skin-skinref)*[.20,1,1])<10
 bare_arms=arm.sum()>100 and np.mean(distance_new[arm]<13)>.85
 bare_legs=leg.sum()>100 and np.mean(distance_new[leg]<13)>.85
 separated=height[topmask].min()>.43 and height[botmask].max()<.34
 short_bottom=height[botmask].min()>-.18
 if not (skin_match and bare_arms and bare_legs and separated and short_bottom and thin_strap):
  unsupported('not a confidently identified narrow two-piece outfit')
 print('BAKE_SELECTED narrow two-piece outfit', flush=True)
if thin_strap or triangle:
 py=np.interp(pos[:,1],[foot[1],crotch,hips[1]+.16,shoulder_y+.045,neck[1]], [pfoot[1],photo_crotch-6,phips[1]-.16/(neck[1]-hips[1])*(phips[1]-pneck[1]),strap_top+5,strap_top-19])
coords=np.column_stack((px,py))
def clothes_old(rgb):
 return skin_distance(rgb)>11
oldmask=clothes_old(orig.reshape(-1,3)).reshape(S,S)
distance=distance_transform_edt(~oldmask)
oldalpha=np.clip((17-distance)/12,0,1)
vertpx=np.clip((uv*S).astype(int),0,S-1)
vertcol=orig[vertpx[:,1],vertpx[:,0]]
vskin=(oldalpha[vertpx[:,1],vertpx[:,0]]<.01)&(vertcol.mean(1)>110)&(np.abs(pos[:,0])<.27)
tree=cKDTree(pos[vskin]); skincols=vertcol[vskin].astype(float)
# Match source skin to original model's texture by paired skin samples, preserving local shading.
sp=np.clip(np.rint(coords).astype(int),[0,0],[W-1,H-1]); ss=source[sp[:,1],sp[:,0]].astype(float)
pair=vskin & mask[sp[:,1],sp[:,0]] & (distance_new[sp[:,1],sp[:,0]]<9) & (pos[:,2]>-.01) & (np.abs(pos[:,0])<.17) & (pos[:,1]>.65)&(pos[:,1]<1.35)
delta=np.median(vertcol[pair].astype(float)-ss[pair],axis=0) if pair.sum()>=10 else np.zeros(3)
print('skin color correction',delta, 'pairs',pair.sum())
# For back use per-row cloth tones, preserving hem/waistband details without duplicating bust seams.
rowcloth=np.zeros((H,3))
for yy in range(H):
  on=newcloth[yy]&mask[yy]&(np.abs(np.arange(W)-phips[0])<pshoulder*1.3)
  rowcloth[yy]=np.median(image[yy,on],axis=0) if on.sum()>2 else (np.median(image[topmask],axis=0) if height[yy,0]>.36 else np.median(image[botmask],axis=0))
rowcloth=gaussian_filter(rowcloth,(2,0))

weights0=a(p['attributes']['WEIGHTS_0']); ids=a(p['attributes']['JOINTS_0'])
armjs=np.array([('Arm' in j['nodes'][k]['name'] or 'Hand' in j['nodes'][k]['name']) for k in j['skins'][0]['joints']]); armweight=(weights0*armjs[ids]).sum(1)

valid=np.zeros((S,S),bool); changed=np.zeros((S,S),bool)
for q in idx:
 if pos[q,1].max()<.60 or pos[q,1].min()>1.36:continue
 U=uv[q]*S-.5; lo=np.maximum(np.floor(U.min(0)).astype(int),0);hi=np.minimum(np.ceil(U.max(0)).astype(int),S-1); 
 if np.any(hi<lo):continue
 x,ygrid=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); A=U[1]-U[0];B=U[2]-U[0]; det=A[0]*B[1]-A[1]*B[0]
 if abs(det)<1e-7: continue
 u=((x-U[0,0])*B[1]-(ygrid-U[0,1])*B[0])/det;w=(A[0]*(ygrid-U[0,1])-A[1]*(x-U[0,0]))/det; inside=(u>=-.015)&(w>=-.015)&(u+w<=1.015)
 if not inside.any():continue
 Y,X=ygrid[inside],x[inside]; weights=np.stack((1-u[inside]-w[inside],u[inside],w[inside]),1); xyz=weights@pos[q]; P=weights@coords[q]; sx=np.clip(np.round(P[:,0]).astype(int),0,W-1);sy=np.clip(np.round(P[:,1]).astype(int),0,H-1); old=orig[Y,X].astype(float)
 # Only near torso/hips; arms and neck never recoloured. Avoid fitting to outside silhouette.
 region=(xyz[:,1]>.60)&(xyz[:,1]<1.35)&(np.abs(xyz[:,0])<.25)
 # skin restoration uses newly exposed front skin colour; sides/back infer same skin, shading from nearby original skin.
 alpha=clothalpha[sy,sx]*mask[sy,sx]*region*((weights@armweight[q]<.50)|(np.abs(xyz[:,0])<shoulder*.98))
 # The two front/back panels must meet continuously across the crotch.
 saddle=triangle & (np.abs(xyz[:,0]-hips[0])<.027)&(xyz[:,1]>=crotch-.007)&(xyz[:,1]<=crotch+.035)
 saddlealpha=np.clip((.027-np.abs(xyz[:,0]-hips[0]))/.008,0,1)*saddle
 alpha=np.maximum(alpha,saddlealpha)
 new=alpha>.001
 restore=(oldalpha[Y,X]>.001)&region
 # Use photo's actual fabric in front. Back uses matching fabric tone, no projected bust seams.
 facing=np.clip((xyz[:,2]+.045)/.08,0,1)
 facing=facing*facing*(3-2*facing)
 bc=rowcloth[sy].copy()
 # Let the original mesh's surface normal add a restrained, continuous shape to inferred back fabric.
 nr=weights@norm[q]; tone=1-.035*(1-np.abs(nr[:,2]));bc*=tone[:,None]
 clothcol=clothimage[sy,sx]*facing[:,None]+bc*(1-facing[:,None]);clothcol[saddle]=bottom_color;c=old.copy()
 if restore.any():
  d, ii=tree.query(xyz[restore],k=12)
  ww=1/np.maximum(d,.006)**2; ww/=ww.sum(1,keepdims=True)
  pred=(skincols[ii]*ww[...,None]).sum(1)
  # Front: recover visible skin detail (e.g. abdomen) while matching old colour at its boundary.
  spred=np.clip(source[sy[restore],sx[restore]].astype(float)+delta,0,255)
  mix=(facing[restore]*.85*mask[sy[restore],sx[restore]]*(distance_new[sy[restore],sx[restore]]<13))[:,None]
  val=pred*(1-mix)+spred*mix
  oa=oldalpha[Y[restore],X[restore]][:,None]
  c[restore]=val*oa+old[restore]*(1-oa)
 c=c*(1-alpha[:,None])+clothcol*alpha[:,None]
 sel=new|restore
 if sel.any():
  out[Y[sel],X[sel]]=c[sel].astype('uint8');changed[Y[sel],X[sel]]=True
 valid[Y,X]=True
# Extend changed pixels into texture gutters only, protecting other mapped triangles.
d,ind=distance_transform_edt(~changed,return_indices=True);spread=(d<=3)&~valid;out[spread]=out[ind[0][spread],ind[1][spread]]
texture=io.BytesIO();Image.fromarray(out).save(texture,format='JPEG',quality=95,subsampling=0);buf=texture.getvalue();off=(len(bin)+3)&~3;newbin=bin+b'\0'*(off-len(bin))+buf;v['byteOffset']=off;v['byteLength']=len(buf);j['buffers'][0]['byteLength']=len(newbin);newbin+=b'\0'*((-len(newbin))%4);s=json.dumps(j,separators=(',',':')).encode();s+=b' '*((-len(s))%4);dst.write_bytes(struct.pack('<III',0x46546c67,2,28+len(s)+len(newbin))+struct.pack('<II',len(s),0x4e4f534a)+s+struct.pack('<II',len(newbin),0x004e4942)+newbin);print('changed',changed.sum(),dst.stat().st_size)
