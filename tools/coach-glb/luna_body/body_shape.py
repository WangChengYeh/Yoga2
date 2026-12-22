# Round 3 body: narrower waist, a flatter and narrower upper back, slimmer upper arms (less shoulder bulk), the bust
# lifted (firm under a sports top, size unchanged). Smooth fields on the skin only; the skeleton is not touched.
import sys,argparse,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
ap=argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--waist',type=float,default=0.93); ap.add_argument('--back',type=float,default=0.008); ap.add_argument('--lats',type=float,default=0.95)
ap.add_argument('--arm',type=float,default=0.9); ap.add_argument('--lift',type=float,default=0.009)
a=ap.parse_args()
g=GLB(a.src); j=g.j
def ss(x,e0,e1): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def bump(x,c,h): return np.exp(-((x-c)/h)**2)
skin=j['skins'][0]; names=[j['nodes'][k]['name'] for k in skin['joints']]; ibm=g.acc(skin['inverseBindMatrices']).reshape(-1,4,4)
J=lambda n: np.linalg.inv(ibm[names.index(n)].T)[:3,3]
def field(P):
    P=P.copy(); x,y,z=P[:,0],P[:,1],P[:,2]
    torso=1-ss(np.abs(x),0.15,0.19)
    # waist: narrower in width, a little in depth, peak at the navel's height
    zc=0.0
    ww=bump(y,1.045,0.055)*torso
    P[:,0]=x*(1+(a.waist-1)*ww)
    P[:,2]=zc+(z-zc)*(1+(a.waist-1)*0.5*ww)
    # upper back: forward a little behind the shoulder blades, the lats narrower
    bw=bump(y,1.26,0.07)*ss(-z,0.02,0.07)*torso
    P[:,2]+=a.back*bw
    lw=bump(y,1.20,0.07)*ss(np.abs(x),0.07,0.12)*torso*ss(-z,-0.04,0.02)
    P[:,0]=P[:,0]*(1+(a.lats-1)*lw)
    # upper arms: slimmer about the bone, from the shoulder cap to the elbow
    for sgn,arm,fore in ((1,'LeftArm','LeftForeArm'),(-1,'RightArm','RightForeArm')):
        A0=J(arm); A1=J(fore); ax=(A1-A0)/np.linalg.norm(A1-A0); L=np.linalg.norm(A1-A0)
        d=P-A0; tpar=d@ax; perp=d-np.outer(tpar,ax); rad=np.linalg.norm(perp,axis=1)
        aw=ss(tpar,-0.04,0.0)*(1-ss(tpar,0.05,0.10))*(1-ss(rad,0.05,0.07))*(np.sign(x)==sgn)
        P=P-perp*((1-a.arm)*aw)[:,None]
    # bust: the lower curve lifted and the fold under it smoothed; front of the chest only
    front=ss(z,0.04,0.08)*(1-ss(np.abs(x),0.12,0.16))
    lw2=bump(y,1.155,0.045)*front
    P[:,1]+=a.lift*lw2
    P[:,2]+= -0.25*a.lift*bump(y,1.13,0.03)*front     # less of a shelf under it
    return P
for p in j['meshes'][0]['primitives']:
    if p['material']!=0: continue
    P=g.acc(p['attributes']['POSITION']).astype(np.float64); Q=field(P)
    N=g.acc(p['attributes']['NORMAL']).astype(np.float64); I=g.acc(p['indices']).reshape(-1,3)
    def vn(V):
        f=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]); n=np.zeros_like(V)
        for k in range(3): np.add.at(n,I[:,k],f)
        return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
    n0=vn(P); n1=vn(Q); mv=np.clip(np.linalg.norm(Q-P,axis=1)/0.002,0,1); Nn=N+mv[:,None]*(n1-n0); Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)
    p['attributes']['POSITION']=g.add(Q.astype(np.float32),34962,True); p['attributes']['NORMAL']=g.add(Nn.astype(np.float32),34962)
    print('body moved max',np.linalg.norm(Q-P,axis=1).max().round(4))
g.save(a.out)
