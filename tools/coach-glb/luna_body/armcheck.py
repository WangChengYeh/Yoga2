# Python port of the repo's arm checks (tests/helpers/arms.js): girth, roundness, bumps, forearm ratio. Bind pose.
import sys,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
def run(f):
    g=GLB(f); j=g.j; skin=j['skins'][0]; names=[j['nodes'][k]['name'] for k in skin['joints']]
    ibm=g.acc(skin['inverseBindMatrices']).reshape(-1,4,4); J=lambda n: np.linalg.inv(ibm[names.index(n)].T)[:3,3]
    Ps=[];Js=[];Ws=[]
    for p in j['meshes'][0]['primitives']:
        a=p['attributes']; 
        if 'JOINTS_0' not in a: continue
        Ps.append(g.acc(a['POSITION']).astype(float)); Js.append(g.acc(a['JOINTS_0']).astype(int)); Ws.append(g.acc(a['WEIGHTS_0']).astype(float))
    P=np.concatenate(Ps); JI=np.concatenate(Js); W=np.concatenate(Ws)
    if W.max()>1.5: W=W/W.sum(1,keepdims=True)
    res={}
    for side in ['Left','Right']:
        a,e,h=J(side+'Arm'),J(side+'ForeArm'),J(side+'Hand')
        def wsum(ns):
            ids=[names.index(side+n) for n in ns]; return (W*np.isin(JI,ids)).sum(1)
        ax1=(e-a)/np.linalg.norm(e-a); up=np.array([0,1,0.]); u=up-up@ax1*ax1; u/=np.linalg.norm(u); v=np.cross(ax1,u)
        m=wsum(['Arm','ForeArm'])>=0.5; q=P[m]-a; s=q@ax1; k=(s>=0.16)&(s<=0.24); x=q[k]@u; y=q[k]@v
        th=(x.max()-x.min())*100; dp=(y.max()-y.min())*100
        # bumps / forearm
        L1=np.linalg.norm(e-a); L2=np.linalg.norm(h-e); ax2=(h-e)/L2; bis=(ax1+ax2)/np.linalg.norm(ax1+ax2)
        slab=0.015; s0=0.11; nb=12; ns=int((L1+L2-0.05-s0)//slab); R=np.full((ns,nb),np.nan)
        m2=wsum(['Arm','ForeArm','Hand'])>=0.5
        for p in P[m2]:
            fore=(p-e)@bis>0; r=p-(e if fore else a); ax=ax2 if fore else ax1; al=r@ax
            kk=int(np.floor(((L1+al) if fore else al)-s0)/slab) if False else int(np.floor((((L1+al) if fore else al)-s0)/slab))
            if kk<0 or kk>=ns: continue
            r=r-ax*al; uu=up-up@ax*ax; uu/=np.linalg.norm(uu); vv=np.cross(ax,uu)
            qq=int(np.floor((np.arctan2(r@vv,r@uu)+np.pi)/(2*np.pi)*nb))%nb; d=np.linalg.norm(r)
            if not (R[kk,qq]>=d): R[kk,qq]=d
        mm=np.array([np.nanmean(row) if (~np.isnan(row)).sum()>=nb/2 else np.nan for row in R])
        worst=0;wat=0
        for kk in range(2,ns-2):
            if np.isnan([mm[kk-2],mm[kk],mm[kk+2]]).any(): continue
            d=abs(mm[kk]-(mm[kk-2]+mm[kk+2])/2)*1000
            if d>worst: worst=d; wat=(s0+(kk+.5)*slab)*100
        xs=s0+(np.arange(ns)+.5)*slab-L1
        def mean(f0,f1): sel=(xs>f0)&(xs<f1)&~np.isnan(mm); return mm[sel].mean()
        res[side]=dict(girth=round(np.pi*(th+dp)/2,1),round=round(dp/th,2),bump=round(worst,1),at=round(wat,1),forearm=round(mean(.045,.09)/mean(-.09,-.045),3))
    return res
for f in sys.argv[1:]: print(f.split('/')[-1],run(f))
