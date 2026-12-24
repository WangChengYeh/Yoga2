"""Apply the mouth sculpture to the unmodified Aurora intermediate."""
import sys, hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from glb_edit import Glb
from weld_seam import read,weld
from contour import form
from enamel import teeth
from edge_normals import edge

def build(src,dst):
    assert hashlib.sha256(Path(src).read_bytes()).hexdigest()=='9f41488e3fe6550d2355b891f2fa12d08756faab33b2f71424d4cb44b7b038c5'
    g=edge(teeth(form(Glb(src))))
    n,d=weld(g)
    assert n==229 and d==0
    for i,a in enumerate(g.j['accessors']):
        if 'min' in a or 'max' in a:
            v=read(g,i)
            a.update(min=v.min(0).tolist(),max=v.max(0).tolist())
    g.save(dst)
    print('Welded',n,'seam vertices. SHA-256',hashlib.sha256(Path(dst).read_bytes()).hexdigest())

if __name__=='__main__':
    build(*sys.argv[1:])
