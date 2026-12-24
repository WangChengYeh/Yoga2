"""Blend the outer lip normals with the adjacent skin at rest."""
from weld_seam import read,write_dense
from scipy.spatial import cKDTree
import numpy as np
def edge(g):
    def smooth(a,b,x):
        t=np.clip((x-a)/(b-a),0,1)
        return t*t*(3-2*t)
    ps=g.j['meshes'][0]['primitives']
    def rest(i):
        p=ps[i]
        return (read(g,p['attributes']['POSITION'])+read(g,p['targets'][1]['POSITION']))*1000.
    def unit(v):
        return v/np.linalg.norm(v,axis=-1,keepdims=True).clip(min=1.e-7)
    P=rest(1)
    head=read(g,ps[1]['attributes']['NORMAL'])
    ids=(P[:,1]>1390)&(P[:,1]<1464)&(P[:,2]>44)&(abs(P[:,0]-3)<60)&(head[:,2]>.49)
    tree=cKDTree(P[ids])
    for idx in (15,20):
        p=ps[idx]
        ai=p['attributes']['NORMAL']
        orig=read(g,ai)
        R=rest(idx)
        count=3030 if idx==15 else len(R)
        x,y,z=R[:count].T
        u=abs(x-2.95)
        dist,indices=tree.query(R[:count],k=12)
        k=unit((head[ids][indices]*np.exp(-((dist/6.)**2))[:,:,None]).sum(1))
        t=np.linspace(0,1,30) if idx==15 else np.linspace(0,1,29)
        w=smooth(11,30,u)
        if idx==15:
            v=np.repeat(t,101)
            w=np.maximum(w,np.maximum(smooth(.3,.05,v),smooth(.53,.83,v)))
        else:
            w=np.maximum(w,smooth(1434,1440,y))
        orig[:count]=unit(orig[:count]+(k-orig[:count])*w[:,None])
        write_dense(g,ai,orig)
    return g
