# The top: recoloured #c7b6e8 -> #ac95df (light and shade kept), white piping along its own edge and two curved side lines
# on the front, the painted fold under the bust evened out. Usage: body_tex.py positions.glb out.jpg
import sys,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB; from uvpos import uv_positions
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
g=GLB(sys.argv[1]); out_jpg=sys.argv[2]; HEM_GROW=int(os.environ.get('HEM_GROW','5'))
# the body texture is read from the GLB itself (image of material 0)
prims=g.j['meshes'][0]['primitives']
def get(mat):
    p=[p for p in prims if p['material']==mat][0]
    return g.acc(p['attributes']['POSITION']).astype(np.float64),g.acc(p['attributes']['TEXCOORD_0']).astype(np.float64),g.acc(p['indices']).reshape(-1,3)
# ---- body: white piping on the top
P,UV,I=get(0)
import io
_ti=g.j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; _im=g.j['images'][g.j['textures'][_ti]['source']]
_bv=g.j['bufferViews'][_im['bufferView']]; _o=_bv.get('byteOffset',0)
T=np.asarray(Image.open(io.BytesIO(bytes(g.buf[_o:_o+_bv['byteLength']]))).convert('RGB')).astype(np.float32)/255; S=T.shape[0]
hsv_h=None
def hue(a):
    r,g_,b=a[...,0],a[...,1],a[...,2]; mx=a.max(-1); mn=a.min(-1); d=mx-mn+1e-6
    h=np.where(mx==r,((g_-b)/d)%6,np.where(mx==g_,(b-r)/d+2,(r-g_)/d+4))*60; return h,(mx-mn)/(mx+1e-6),mx
h,s,v=hue(T); top=(h>235)&(h<285)&(s>0.12)&(v>0.35)
top=ndimage.binary_opening(top,iterations=1)
# triangles touching the top
uvpx=(UV*S).astype(int).clip(0,S-1); vt=top[uvpx[:,1],uvpx[:,0]]
sel=vt[I].any(1) | ( (P[I][:,:,1].mean(1)>1.0)&(P[I][:,:,1].mean(1)<1.42) )
pos=uv_positions(P,UV,I,S,sel)
ok=~np.isnan(pos[...,0])
toppos=pos[top&ok]
# the top's own edge: top texels next to non-top texels inside the same island (not the island's border)
edge_t=top&ok&~ndimage.binary_erosion(top|~ok,iterations=2)
ep=pos[edge_t]; ep=ep[(ep[:,1]>1.15)]
# smooth the edge's 3D points (their texel steps made the band wobble)
et=cKDTree(ep); _,nb=et.query(ep,k=40); ep=ep[nb].mean(1)
tree=cKDTree(ep)
d,_=tree.query(toppos,distance_upper_bound=0.03)
pipe=np.zeros(top.shape,np.float32)
y=toppos[:,1]; x=toppos[:,0]; z=toppos[:,2]
edge=np.clip(1-np.abs(d-0.0065)/0.0022,0,1)*(y>1.16)
# side lines on the front, curving round the bust from the armhole to the hem (as the reference's)
tt=np.clip((1.31-y)/0.24,0,1)
xf=0.118-0.050*np.sin(tt*np.pi*0.62)+0.006*tt
prin=np.clip(1-np.abs(np.abs(x)-xf)/0.0022,0,1)*(z>0.0)*(y<1.29)*(y>1.065)
pipe[top&ok]=np.maximum(edge,prin)
# soften the painted fold under the bust: the top's light and shade there evened out
und=np.zeros(top.shape,np.float32); und[top&ok]=np.exp(-((y-1.135)/0.03)**2)*(z>0.02)
und=ndimage.gaussian_filter(und,6)[...,None]
blur=np.stack([ndimage.gaussian_filter(T[...,k],12) for k in range(3)],-1)
T=T*(1-0.85*und)+blur*0.85*und
pipe=ndimage.gaussian_filter(pipe,0.8)
cur=np.array([0xc7,0xb6,0xe8])/255.; tgt=np.array([0xac,0x95,0xdf])/255.
# the colour change also reaches the top's soft edge (hem and armholes), weighted by how much of the top a texel is, so
# the hem's last texels keep the top's colour and the hem does not climb (tests/slow/back-top.test.js measures it)
soft=(h>225)&(h<295)&(v>0.30)
wt=np.clip((s-0.05)/0.07,0,1)*soft
wt=np.maximum(wt,top.astype(np.float32))[...,None]
T=T*(1-wt)+np.clip(T*(tgt/cur),0,1)*wt
# the front hem: the darker colour reads as a slightly higher hem, so the top is carried about 2 mm further down on the
# front (the hem stays level with the back's: tests/slow/back-top.test.js)
fr=top&ok
fr_pos=np.nan_to_num(pos)
lowband=ok&(fr_pos[...,2]>0.02)&(np.abs(fr_pos[...,0])<0.13)&(fr_pos[...,1]>1.060)&(fr_pos[...,1]<1.085)
grow=ndimage.binary_dilation(fr&lowband,iterations=HEM_GROW)&lowband&~top
if grow.any():
    tc=np.median(T[fr&lowband],0)
    T[grow]=np.clip(tc*np.clip(T[grow].mean(-1,keepdims=True)/max(T[grow].mean(),1e-3),0.85,1.1),0,1)
print('hem texels added',int(grow.sum()))
white=np.array([0.97,0.96,0.99],np.float32)
lum=T.mean(-1,keepdims=True); shade=np.clip(lum/0.78,0.6,1.1)   # keep the fabric's light and shade
T2=T*(1-pipe[...,None])+np.clip(white*shade,0,1)*pipe[...,None]
Image.fromarray((T2*255+.5).clip(0,255).astype(np.uint8)).save(out_jpg,quality=90)
print('top texels',top.sum(),'pipe texels',(pipe>0.5).sum())
