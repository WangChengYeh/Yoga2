"""Check the #3089 edit against #3061. Use Body Lab's 2 mm colour probe on hair."""
import sys
from model import Model, np, Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'body-lab'))
from texture import Glb, inside, pixels

old, new = [Model(path) for path in sys.argv[1:]]
assert old.g['nodes']==new.g['nodes'] and old.g['skins']==new.g['skins']
assert old.g['meshes']==new.g['meshes'] and old.g['materials']==new.g['materials']
assert len(old.buf)==len(new.buf)
allow=set()
for name,ids in [('front',np.r_[18625:18845,21069:21289]),('back',np.r_[5965:7083,7579:8391,11009:13491])]:
    for att in ['POSITION','NORMAL','TEXCOORD_0']:
        i=old.prims[name]['attributes'][att]
        allow.add(old.g['accessors'][i]['bufferView'])
        assert np.isin(np.where((old.read(i)!=new.read(i)).any(1))[0],ids).all()
assert {i for i,(u,v) in enumerate(zip(old.buf,new.buf)) if u!=v}==allow
for path,m in zip(sys.argv[1:],(old,new)):
    g=Glb(path)
    jumps=[]
    for name,ids in [('front',np.r_[18625:18845,21069:21289]),('back',np.r_[6271:7083,7579:8391])]:
        mat=m.g['materials'][m.prims[name]['material']]
        tex=mat['pbrMetallicRoughness']['baseColorTexture']['index']
        a=m.arr[name]
        f=a['faces'][np.isin(a['faces'],ids).all(1)]
        jumps.extend(inside(a['POSITION']*1000,a['TEXCOORD_0'],f,pixels(g,m.g['textures'][tex]['source'])))
    print(path,len(jumps),'faces, >6:',sum(np.array(jumps)>6),'peak:',round(max(jumps),2))
