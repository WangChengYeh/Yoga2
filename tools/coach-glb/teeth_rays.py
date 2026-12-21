# Rays from in front and below at her closed mouth (side 0/15/30 deg, up 20/35/50 deg): how many first reach
# the dark painted behind the photo teeth. 0 is the pass (the person's iPhone, 「黑」, issue 1534).
#   python3 tools/coach-glb/teeth_rays.py <coach.glb>
import sys, numpy as np; sys.path.insert(0,'tools/coach-glb'); from glb_edit import Glb
f=sys.argv[1]; dark_rgb=np.array(eval(sys.argv[2]) if len(sys.argv)>2 else [45,20,24])
g=Glb(f); j=g.j; pr=j['meshes'][0]['primitives']
src=j['textures'][j['materials'][pr[1]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
img=np.asarray(g.image(src).convert('RGB')).astype(int); h,w=img.shape[:2]
tris=[];tag=[]
for i,q in enumerate(pr):
    P=g.acc(q['attributes']['POSITION']).astype(float); I=g.acc(q['indices']).reshape(-1,3); T=P[I]
    C=T.mean(1); m=(C[:,1]>1.25)&(C[:,1]<1.50)&(np.abs(C[:,0])<.09)&(C[:,2]>0.0)
    T=T[m]; tris.append(T)
    if i==1:
        FUV=g.acc(q['attributes']['TEXCOORD_0']).astype(float)[I[m]]*[w,h]; nface=len(T)
        tag+=['face']*len(T)
    else: tag+=[j['materials'][q['material']]['name']]*len(T)
    if i==0: off=len(T)
T=np.concatenate(tris); tag=np.array(tag); e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]
def first(o,d):
    p=np.cross(d,e2); det=(e1*p).sum(1); ok=np.abs(det)>1e-12
    inv=np.where(ok,1/np.where(ok,det,1),0); s=o-T[:,0]; u=(s*p).sum(1)*inv; qv=np.cross(s,e1); v=(qv*d).sum(1)*inv; t=(e2*qv).sum(1)*inv
    hit=ok&(u>=0)&(v>=0)&(u+v<=1)&(t>0)
    if not hit.any(): return None
    k=np.where(hit)[0][np.argmin(t[hit])]
    if tag[k]!='face': return tag[k]
    uv=FUV[k-off]; q=uv[0]*(1-u[k]-v[k])+uv[1]*u[k]+uv[2]*v[k]; c=img[min(h-1,int(q[1])),min(w-1,int(q[0]))]
    return 'face-dark' if (c.mean()<70 and c[0]<110) else 'face'
tot=0
for side in (0,15,30):
  for up in (20,35,50):
    a,b=np.radians(side),np.radians(up); d=np.array([np.sin(a)*np.cos(b),np.sin(b),-np.cos(a)*np.cos(b)])
    n=0
    for x in np.linspace(-.04,.04,41):
        for y in np.linspace(1.395,1.45,45):
            if first(np.array([x,y,.09])-d*.3,d)=='face-dark': n+=1
    tot+=n; print(f'side {side} up {up}: dark {n}')
print('TOTAL', tot)
sys.exit(1 if tot else 0)
