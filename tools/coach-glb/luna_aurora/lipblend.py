"""Blend the transition from the lower-lip atlas to the chin."""
import numpy as np
from weld_seam import read,write_dense


def lipblend(g):
    ps=g.j['meshes'][0]['primitives']
    p=next(p for p in ps if g.j['materials'][p['material']]['name']=='Head'
           and g.j['accessors'][p['attributes']['POSITION']]['count']==3978)
    ai=p['attributes']['TEXCOORD_0']
    uv=read(g,ai)
    atlas=uv[11*101:30*101].reshape(19,101,2)
    t=np.linspace(0,1,19)[:,None]
    x=np.linspace(-37.5,37.5,101)
    def ease(s):
        a=np.clip(s,0,1)
        return a*a*(3-2*a)
    # Cross over to the neutral skin samples in the bottom margin.
    edge=ease((t-.733)/.19)
    centre= np.exp(-(x/18)**4)
    atlas[:,:,0]+=(168*np.tanh(x/4)-8*x)*.91*edge*centre/4096
    atlas[:,:,1]+=(12.7+4.5*np.exp(-(x/8)**2))*centre*edge/4096
    atlas[:,:,1]=np.minimum(atlas[:,:,1],314/4096)
    write_dense(g,ai,uv)
    # A neutral-atlas sample alone cannot remove the highlight jump. Match
    # the edge normals to the neighbouring skin in the resting expression.
    from scipy.spatial import cKDTree
    head=ps[1]
    def closed(q):
        return read(g,q['attributes']['POSITION'])+read(g,q['targets'][1]['POSITION'])
    q=closed(p)[11*101:30*101]
    _,ids=cKDTree(closed(head)).query(q,k=8)
    skin=read(g,head['attributes']['NORMAL'])[ids].mean(axis=1).reshape(19,101,3)
    index=p['attributes']['NORMAL']
    n=read(g,index)
    panel=n[11*101:30*101].reshape(19,101,3)
    panel+=(skin-panel)*edge[:,:,None]
    panel/=np.linalg.norm(panel,axis=-1,keepdims=True)
    write_dense(g,index,n)
    return g
