"""python lunar_texture.py input.glb output.glb. Refresh the two JPEGs and body sampler."""
from glb_edit import Glb
from pathlib import Path
import tempfile, subprocess, sys, ctypes as ct
import numpy as np
from PIL import Image

def edit(src,dst):
    g=Glb(src)
    changed=set()
    with tempfile.TemporaryDirectory() as tmp:
        so=Path(tmp)/'atlas.so'
        subprocess.run(['c++','-std=c++17','-O3','-shared','-fPIC',str(Path(__file__).with_suffix('.cpp')),'-o',str(so)],check=True)
        lib=ct.CDLL(str(so))
        ptr=lambda a:ct.c_void_p(a.ctypes.data)
        for name in ('Body','Head'):
            body=int(name=='Body')
            mat=next(m for m in g.j['materials'] if m['name']==name)
            def image_id(m):
                t=m.get('pbrMetallicRoughness',{}).get('baseColorTexture')
                return g.j['textures'][t['index']]['source'] if t else None
            tid=image_id(mat)
            changed.add(g.j['images'][tid]['bufferView'])
            rgb=np.array(g.image(tid).convert('RGB'))
            h,w=rgb.shape[:2];mask=np.zeros((h,w),'u1')
            for p in g.j['meshes'][0]['primitives']:
                if image_id(g.j['materials'][p['material']])!=tid:continue
                a=p['attributes']
                pts=np.ascontiguousarray(np.c_[g.acc(a['TEXCOORD_0'])*[w,h]-.5,g.acc(a['POSITION'])*1000],'<f4')
                idx=np.ascontiguousarray(g.acc(p['indices']),'<i4')
                lib.raster(w,h,ptr(pts),ptr(idx),idx.size,ptr(mask),body)
            if body:assert (mask==2).any() and (mask==3).any()
            lib.finish(w,h,ptr(rgb),ptr(mask),body)
            g.set_image(tid,Image.fromarray(rgb))
    # A near-tangent triangle at the shorts seam can sample the whole atlas.
    # Keep bilinear filtering on Body only. Head retains mipmaps for distance.
    body=next(m for m in g.j["materials"] if m["name"]=="Body")
    g.j["textures"][body["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["sampler"]=g.j["samplers"].index({"magFilter":9729,"minFilter":9729})
    g.save(dst)
    old,new=Glb(src),Glb(dst)
    assert [i for i,(a,b) in enumerate(zip(old.views,new.views)) if a!=b]==sorted(changed)
    print('Only texture views changed:',sorted(changed))
if __name__=='__main__':edit(*sys.argv[1:])
