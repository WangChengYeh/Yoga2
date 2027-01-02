"""Reproduce #3088 on 96a307b1e. Modify only float triplets; keep all other bytes."""
import sys, hashlib, struct, json
from pathlib import Path
import numpy as np

def build(src,dst):
    data = bytearray(Path(src).read_bytes())
    assert hashlib.sha256(data).hexdigest() == '886f5e1f4d6e521ef0d8bf11b42153716f24603e72b7d0e00803176284022d55'
    size = struct.unpack_from('<I',data,12)[0]
    doc = json.loads(data[20:20+size])
    def vec(k):
        a = doc['accessors'][k]
        v = doc['bufferViews'][a['bufferView']]
        assert a['type']=='VEC3' and a['componentType']==5126 and v.get('byteStride',12)==12
        return np.ndarray((a['count'],3),'<f4',data,28+size+v.get('byteOffset',0)+a.get('byteOffset',0))

    # The mouth overlay crosses the cheek/neck shell here. Match the local
    # lighting across that edge without moving a single facial vertex.
    x,y,z = vec(124).astype(float).T*1000
    normals = vec(125)
    w=np.exp(-.5*(((x-32)/4)**2+((y-1407)/3.4)**2+((z-62)/4)**2))
    mask = w>.02
    q=normals[mask].copy()
    q[:,1]-=.148*w[mask]
    normals[mask]=q/np.linalg.norm(q,axis=1)[:,None]

    pos = vec(0)
    start = pos.copy()
    def move(i,dx=0,dy=0,dz=0):
        # Move every duplicate on the UV seam by the same amount.
        pos[np.all(start==start[i],axis=1)] += np.array([dx,dy,dz])*.001*.74
    # Inside arch, front to back
    for i,dy in [(4539,4.3),(4545,3.8),(4541,-1.5),(11505,-1.9),(4546,-.5),(11509,-.7),(6452,2.5),(13378,2.5)]:
        move(i,dy=dy)
    for i,dx in [(6531,1.8),(13461,-1.8),(6533,.8),(13463,-.8)]:
        move(i,dx=dx)
    # Side profile at the front of the shorts
    for i,dz in [(4480,2.38),(11456,2.38),(18573,.82),(1155,.82),(4496,3.92),(11468,3.92),(4498,2.5),(11470,2.5)]:
        move(i,dz=dz)
    for i in [4480,11456]:
        move(i,dy=-3.6)
    # Front inner hem
    x,y,z=start.astype(float).T*1000
    w=np.exp(-.5*(((abs(x-1)-14)/38)**2+((y-685)/21)**2))
    idx=(w>.02)
    pos[idx,1]+=.006*.75*w[idx]
    print('Body positions',np.count_nonzero(np.any(pos!=start,axis=1)), 'overlay normals',mask.sum())
    assert Path(dst).resolve()!=Path(src).resolve()
    Path(dst).write_bytes(data)

if __name__=='__main__':
    build(*sys.argv[1:])
