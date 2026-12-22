# Last step: the body vertices near the neck seam go back to where the source had them (so the head and body meet as
# before; the head is never touched), and the new body texture goes in as material 0's image.
# Usage: finish.py source.glb shaped.glb body.jpg out.glb
import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
from scipy.spatial import cKDTree
src,shaped,jpg,out=sys.argv[1:5]
def ss(x,e0,e1): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
M=GLB(src); pr=M.j['meshes'][0]['primitives']
B0=M.acc([p for p in pr if p['material']==0][0]['attributes']['POSITION']).astype(float)
N0=M.acc([p for p in pr if p['material']==0][0]['attributes']['NORMAL']).astype(float)
H0=M.acc([p for p in pr if p['material']==1][0]['attributes']['POSITION']).astype(float)
d,_=cKDTree(H0).query(B0); seam=B0[d<1e-5]
g=GLB(shaped); p=[p for p in g.j['meshes'][0]['primitives'] if p['material']==0][0]
Q=g.acc(p['attributes']['POSITION']).astype(float); N=g.acc(p['attributes']['NORMAL']).astype(float)
ds,_=cKDTree(seam).query(B0); w=(1-ss(ds,0.0,0.025))[:,None]
Q2=Q*(1-w)+B0*w; N2=N*(1-w)+N0*w; N2/=np.linalg.norm(N2,axis=1,keepdims=True)
p['attributes']['POSITION']=g.add(Q2.astype(np.float32),34962,True); p['attributes']['NORMAL']=g.add(N2.astype(np.float32),34962)
ti=g.j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; g.set_image(g.j['textures'][ti]['source'],open(jpg,'rb').read(),'image/jpeg')
g.save(out); print('seam vertices',len(seam))
