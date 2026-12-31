"""Run sparse channel deltas through the existing two-channel lip and teeth checks."""
from sing import *
import numpy as np
from weld_seam import read
from luna_chin_2230.lip_cover import check_covers
from luna_mouth import STATES
import teeth_rays
from copy import deepcopy

g=Glb(sys.argv[1])
mesh=g.j['meshes'][0]
assert mesh['extras']['targetNames']==['mouthOpen','mouthClosed']+NAMES
assert mesh['weights']==[0,1]+[0]*len(NAMES)
extra=[q['targets'][2:] for q in mesh['primitives']]
mesh['extras']['targetNames']=mesh['extras']['targetNames'][:2]
for q in mesh['primitives']:q['targets']=q['targets'][:2]
from weld_seam import write_dense
bad=0
for i,name in enumerate(NAMES+['aa','ee','smile']):
    for w in ((.25,.5,.75,1.) if i<len(NAMES) else (1.,)):
        weights = dict(aa=[0,0,0,0,.96],ee=[.6,0,0,0,.96],smile=[0,0,0,.6,.96]).get(name)
        if weights is None:
            weights=np.eye(len(NAMES))[i]
        b=deepcopy(g)
        for k,(_,q) in enumerate(parts(b)):
            delta=sum(float(v)*read(g,extra[k][j]['POSITION']) for j,v in enumerate(weights) if v)
            if k not in (0,1,15,16):
                assert not delta.any()
                continue
            idx=q['attributes']['POSITION']
            write_dense(b,idx,read(b,idx)+w*delta)
            tri=read(b,q['indices']).reshape(-1,3)
            tri=tri[np.any(np.any(delta[tri]!=0,axis=2),axis=1)]
            for state in [*STATES,(.45,.6875),(0,0)]:
                a=points(g,q,state)+w*delta
                def normal(p):
                    t,u,v=p[tri].transpose(1,0,2)
                    return np.cross(u-t,v-t)
                n=normal(points(g,q,state))
                flips=np.sum((np.sum(n*normal(a),axis=1)<=0)&(np.linalg.norm(n,axis=1)>1e-14))
                bad+=flips
                if flips: print('flip',name,w,k,state,flips,flush=True)
        if w==1: bad+=teeth_rays.check(b)
        counts=check_covers(b)
        bad+=sum(counts.values())
        print(name,w,'protrusions',sum(counts.values()),flush=True)
if bad: raise ValueError(f"{bad} failed checks")
