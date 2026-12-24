import sys,hashlib
from pathlib import Path

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from glb_edit import Glb
from weld_seam import read
from face import sculpt,finish
from locks import locks
from smile import smile
from lipblend import lipblend
from body_profile import edit

def bounds(g):
    for i,a in enumerate(g.j['accessors']):
        if 'min' in a or 'max' in a:
            v=read(g,i)
            a['min']=v.min(0).tolist();a['max']=v.max(0).tolist()
def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def build(src,dst):
    assert digest(src)=='078cb7a668c24b91dce90d7b07c8c38ffd718fbed0f2bfd0ac7325bd92dba6e7'
    g=Glb(src)
    print(edit(g))
    sculpt(g)
    import detail
    detail.crown(g)
    smile(g,.89)
    lipblend(g)
    finish(g)
    # Final surface treatments
    locks(g)
    from topknot import topknot
    print('updo',topknot(g,35,1594,-126))
    detail.studs(g)
    from trim import trim
    trim(g)
    bounds(g)
    g.save(dst)
    print('triangles',sum(g.j['accessors'][p['indices']]['count']//3 for p in g.j['meshes'][0]['primitives']))
    print(digest(dst),Path(dst).stat().st_size)
if __name__=='__main__':build(sys.argv[1],sys.argv[2])
