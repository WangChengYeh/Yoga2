# "背太粗": a slimmer upper back on top of round 3. Skin only, skeleton untouched.
# - shoulder-blade and lat region narrower (back half, fading to the sides)
# - upper back flatter (less thickness from the side)
# - trapezius between neck and shoulder lower, so the shoulder line slopes more
import sys,argparse,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
ap=argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--width',type=float,default=0.90); ap.add_argument('--flat',type=float,default=0.010); ap.add_argument('--trap',type=float,default=0.008); ap.add_argument('--delt',type=float,default=1.0); ap.add_argument('--deltrad',type=float,default=0.075)
a=ap.parse_args()
g=GLB(a.src); j=g.j
skin=j['skins'][0]; names=[j['nodes'][k]['name'] for k in skin['joints']]; ibm=g.acc(skin['inverseBindMatrices']).reshape(-1,4,4)
J=lambda n: np.linalg.inv(ibm[names.index(n)].T)[:3,3]
def ss(x,e0,e1): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def bump(x,c,h): return np.exp(-((x-c)/h)**2)
def field(P):
    P=P.copy(); x,y,z=P[:,0].copy(),P[:,1].copy(),P[:,2].copy()
    torso=1-ss(np.abs(x),0.155,0.195)
    back=ss(-z,-0.03,0.04)
    band=ss(y,1.08,1.16)*(1-ss(y,1.33,1.40))
    w=band*back*torso*ss(np.abs(x),0.02,0.08)
    P[:,0]=x*(1+(a.width-1)*w)
    fb=bump(y,1.27,0.075)*ss(-z,0.03,0.08)*torso
    P[:,2]+=a.flat*fb
    tw=bump(y,1.41,0.035)*ss(np.abs(x),0.05,0.08)*(1-ss(np.abs(x),0.15,0.19))*ss(-z,-0.05,0.0)
    P[:,1]-=a.trap*tw
    # shoulder cap (deltoid) slimmer about the arm bone, top of the arm only; mid upper arm keeps its girth
    for sgn,arm,fore in ((1,'LeftArm','LeftForeArm'),(-1,'RightArm','RightForeArm')):
        A0=J(arm); A1=J(fore); ax=(A1-A0)/np.linalg.norm(A1-A0)
        d=P-A0; tpar=d@ax; perp=d-np.outer(tpar,ax); rad=np.linalg.norm(perp,axis=1)
        o=np.array([0.6*sgn,1.0,0.0]); o=o-(o@ax)*ax; o/=np.linalg.norm(o)
        dirw=ss((perp@o)/(rad+1e-9),-0.15,0.35)      # upper and outer side only; the armpit side stays put
        aw=ss(tpar,-0.05,-0.01)*(1-ss(tpar,0.04,0.09))*(1-ss(rad,a.deltrad-0.025,a.deltrad))*(np.sign(P[:,0])==sgn)*dirw
        P=P-perp*((1-a.delt)*aw)[:,None]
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
