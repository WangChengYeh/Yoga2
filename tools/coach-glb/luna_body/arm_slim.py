# Slimmer arms about their own bones, shoulder to wrist, with smooth ramps so the outline stays even.
# Per side: upper-arm factor, forearm factor. Skin only, skeleton untouched.
import sys,argparse,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
ap=argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--upL',type=float,default=0.93); ap.add_argument('--upR',type=float,default=0.965); ap.add_argument('--fore',type=float,default=0.93)
a=ap.parse_args(); g=GLB(a.src); j=g.j
skin=j['skins'][0]; names=[j['nodes'][k]['name'] for k in skin['joints']]; ibm=g.acc(skin['inverseBindMatrices']).reshape(-1,4,4)
J=lambda n: np.linalg.inv(ibm[names.index(n)].T)[:3,3]
def ss(x,e0,e1): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
for p in j['meshes'][0]['primitives']:
    if p['material']!=0: continue
    P=g.acc(p['attributes']['POSITION']).astype(np.float64); Q=P.copy()
    JI=g.acc(p['attributes']['JOINTS_0']).astype(int); W=g.acc(p['attributes']['WEIGHTS_0']).astype(float)
    if W.max()>1.5: W=W/W.sum(1,keepdims=True)
    for side,up in (('Left',a.upL),('Right',a.upR)):
        ids=[names.index(side+n) for n in ('Arm','ForeArm','Hand')]; w=(W*np.isin(JI,ids)).sum(1)
        A,E,H=J(side+'Arm'),J(side+'ForeArm'),J(side+'Hand'); L1=np.linalg.norm(E-A); L2=np.linalg.norm(H-E)
        ax1=(E-A)/L1; ax2=(H-E)/L2; bis=(ax1+ax2)/np.linalg.norm(ax1+ax2)
        fore=((P-E)@bis)>0
        base=np.where(fore[:,None],E,A); ax=np.where(fore[:,None],ax2,ax1)
        d=P-base; al=(d*ax).sum(1); perp=d-ax*al[:,None]
        s=np.where(fore,L1+al,al)            # distance along the arm from the shoulder joint
        # factor along the arm: 1 at the shoulder cap, up by 0.10 m, ease to the forearm value past the elbow, back to 1 at the wrist
        f=1+(up-1)*ss(s,0.03,0.10)
        f=f+(a.fore-up)*ss(s,L1-0.03,L1+0.06)
        f=1+(f-1)*(1-ss(s,L1+L2-0.06,L1+L2-0.01))
        k=np.clip(w*2-0.2,0,1)*(np.sign(P[:,0])==(1 if side=='Left' else -1))*(s>-0.02)
        Q-=perp*((1-f)*k)[:,None]
    N=g.acc(p['attributes']['NORMAL']).astype(np.float64); I=g.acc(p['indices']).reshape(-1,3)
    def vn(V):
        fn=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]); n=np.zeros_like(V)
        for kk in range(3): np.add.at(n,I[:,kk],fn)
        return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
    n0=vn(P); n1=vn(Q); mv=np.clip(np.linalg.norm(Q-P,axis=1)/0.002,0,1); Nn=N+mv[:,None]*(n1-n0); Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)
    p['attributes']['POSITION']=g.add(Q.astype(np.float32),34962,True); p['attributes']['NORMAL']=g.add(Nn.astype(np.float32),34962)
    print('arm moved max',np.linalg.norm(Q-P,axis=1).max().round(4))
g.save(a.out)
