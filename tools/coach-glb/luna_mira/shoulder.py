"""Smooth steep shoulder binding transitions in an Iris-compatible Body.
All units are metres. Pass raw glTF JSON and writable BIN chunk to apply().
Does not change vertices, rig, facial targets or clothing data.
"""
import numpy as np
from scipy.sparse import csr_matrix

def field(P,J,W,T,names,passes=21,extent=1.,pivot=.32):
    def ease(x):
        t=x.clip(0,1)
        return t*t*(3.-2.*t)
    uni,first,ind=np.unique(P,axis=0,return_index=True,return_inverse=True)
    ind=ind.reshape(-1)
    # Weld identical positions for calculation only, so UV edges do not split.
    tri=ind[T]
    edge=np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]])
    edge=np.unique(np.sort(edge,1),axis=0)
    edge=edge[edge[:,0]!=edge[:,1]]
    x,y,z=uni.T.astype(float);x=abs(x)
    mask=ease((x-.098)/.060)*ease((.296-x)/.062)*ease((y-1.13)/.066)*ease((1.306-y)/.065)*ease((z+.161)/.055)*ease((.109-z)/.060)
    I=np.nonzero(mask>0)[0]
    E=edge[np.any(mask[edge]>0,1)]
    A=csr_matrix((np.ones(len(E)),E.T),shape=(len(uni),len(uni)));A=A+A.T
    A=A[I]; A=A.multiply(1/np.array(A.sum(1))).tocsr()
    F=np.zeros((len(uni),len(names)))
    np.add.at(F,(np.arange(len(uni))[:,None],J[first]),W[first])
    before=F.copy()
    for i in range(passes):
        F[I]+=.8*mask[I,None]*(A.dot(F)-F[I])
    F=before+(F-before)*extent
    for side,sign in [('Right',-1),('Left',1)]:
        a=names.index(side+'Arm')
        sub=I[uni[I,0]*sign>0]
        # Bias the transition toward each upper arm to preserve the lowered silhouette.
        p=pivot*mask[sub]*(4*F[sub,a]*(1-F[sub,a]))
        F[sub]*=(1-p[:,None]);F[sub,a]+=p
    ids=np.argsort(-F[I],axis=1,kind='stable')[:,:4];v=np.maximum(np.take_along_axis(F[I],ids,axis=1),0)
    v/=v.sum(1,keepdims=True);v=v.astype(np.float32)
    ids[v==0]=0
    loc=mask[ind]>0;t=np.searchsorted(I,ind[loc]);J[loc]=ids[t];W[loc]=v[t]
    return int(loc.sum())

def apply(g,raw,**kw):
    a=next(p for p in g['meshes'][0]['primitives'] if g['materials'][p['material']]['name']=='Body')
    def load(i):
        c=g['accessors'][i];v=g['bufferViews'][c['bufferView']]
        assert not v.get('byteStride') and not c.get('sparse')
        return np.frombuffer(raw, {5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[c['componentType']],c['count']*{'SCALAR':1,'VEC3':3,'VEC4':4}[c['type']],v.get('byteOffset',0)+c.get('byteOffset',0)).reshape(c['count'],-1)
    P,J,W=(load(a['attributes'][x]) for x in ['POSITION','JOINTS_0','WEIGHTS_0'])
    names=[g['nodes'][k]['name'] for k in g['skins'][0]['joints']]
    return field(P,J,W,load(a['indices']).reshape(-1,3),names,**kw)

if __name__=='__main__':
    import struct,json,sys
    from pathlib import Path
    b=bytearray(Path(sys.argv[1]).read_bytes())
    n=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+n])
    print(apply(g,memoryview(b)[n+28:],**(dict(zip(('passes','extent','pivot'),[int(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5])])) if len(sys.argv)>3 else {})))
    Path(sys.argv[2]).write_bytes(b)
