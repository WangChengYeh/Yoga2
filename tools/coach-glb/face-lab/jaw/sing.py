"""Add optional singing controls without changing existing channels. Input: C9 jaw preview."""
from pathlib import Path
import sys
import numpy as np
from luna_mouth import parts,points
from weld_seam import Glb
from luna_willow.compact import save_compact

NAMES=['viseme_ee','viseme_oh','viseme_ou','mouthSmile','mouthNarrow']

def add(g,arr):
    def view(data):
        idx=len(g.views)
        g.views.append(data.tobytes())
        g.j['bufferViews'].append({'buffer':0,'byteLength':data.nbytes})
        return idx
    a=np.flatnonzero(np.any(arr,axis=1)).astype('<u4')
    if not len(a): a=np.array([0],dtype='<u4')
    acc={'componentType':5126,'count':len(arr),'type':'VEC3','min':arr.min(0).tolist(),'max':arr.max(0).tolist(),
         'sparse':{'count':len(a),'indices':{'bufferView':view(a),'componentType':5125},'values':{'bufferView':view(arr[a])}}}
    g.j['accessors'].append(acc)
    return len(g.j['accessors'])-1

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def offsets(p):
    x,y,z=p.T*1000
    x=x-.9
    m=smooth(51,23,abs(x))*smooth(46,68,z)*smooth(1407,1428,y)*smooth(1451,1443,y)
    c=smooth(3,23,abs(x))
    for width,up,forward in [(.095,.85,0),(-.145,0,.8),(-.165,0,1.12),(.02,.55,0),(-.18,0,.75)]:
        yield (np.stack([x*width,c*up,(1-.5*c)*forward],1)*m[:,None]*.001).astype('<f4')

def build(src,out):
    g=Glb(src)
    for i,(name,q) in enumerate(list(parts(g))):
        p=points(g,q,(0.,1.))
        for d in offsets(p):
            if i not in (0,1,15,16): d.fill(0)
            if i in (15,16):
                from scipy.spatial import cKDTree
                from scipy.sparse import coo_matrix
                from scipy.sparse.csgraph import connected_components
                pairs=cKDTree(p).query_pairs(.0000001,output_type="ndarray")
                graph=coo_matrix((np.ones(len(pairs)),pairs.T),shape=(len(p),len(p)))
                _,idx=connected_components(graph,directed=False)
                for j in range(3):
                    d[:,j]=(np.bincount(idx,weights=d[:,j])/np.bincount(idx))[idx]
            # Round offsets only after grouping coincident vertices.
            grid=np.array([2**29,2**27,2**28])
            d=(np.rint(d*grid)/grid).astype("<f4")
            q['targets'].append({'POSITION':add(g,d)})
    mesh=g.j['meshes'][0]
    mesh['weights'].extend([0]*len(NAMES))
    mesh['extras']['targetNames'].extend(NAMES)
    save_compact(g,out)

if __name__=='__main__':build(*map(Path,sys.argv[1:]))
