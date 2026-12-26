"""Rest-space hair pass for the published Petal model."""
import hashlib
from pathlib import Path
import struct
import subprocess
import sys
import numpy as np
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from glb_edit import Glb
from weld_seam import write_dense
from reduce_hair import reduce_hair
from compact import save_compact

PETAL = 'deb16b6a99a88b7b8e691729272e8d002e32b40a84a8d50fe514c7ecf03662b2'


def surface(g, index):
    p = g.j['meshes'][0]['primitives'][index]
    attrs = p['attributes']
    xyz = g.acc(attrs['POSITION']) * 1000
    uv = g.acc(attrs['TEXCOORD_0'])
    tri = g.acc(p['indices']).reshape(-1, 3)
    if index == 18:
        # Unwrap just the rear panel in unused space on Head. Preserve the
        # separate hand-twisted knot above it and the original facial atlas.
        n = 71 * 85
        t, s = np.indices((71,85))
        uv[:n] = np.stack((1752+s*608/84, 472-t*408/70), axis=2).reshape(-1,2)/4096
        write_dense(g, attrs['TEXCOORD_0'], uv)
        # Feather the bottom of the outer layer into the underlying scalp.
        shift = np.clip(1-t/19.,0,1)
        xyz[:n,2] += (shift*shift*18).reshape(-1)
        pos = g.acc(attrs['POSITION'])
        pos[:n,2] = xyz[:n,2]/1000
        write_dense(g, attrs['POSITION'], pos)
        normals = g.acc(attrs['NORMAL'])
        panel = xyz[:n].reshape(71,85,3)
        geometric = np.cross(*np.gradient(panel,axis=(0,1)))
        geometric /= np.linalg.norm(geometric,axis=-1,keepdims=True)
        normals[:19*85] = geometric[:19].reshape(-1,3)
        write_dense(g, attrs['NORMAL'], normals)
        tri = tri[tri[:,0] < n]
        xyz,uv = xyz[:n],uv[:n]
    vertices = np.column_stack((xyz,uv)).astype('<f4')
    return struct.pack('<II', len(vertices), tri.size) + vertices.tobytes() + tri.astype('<u4').tobytes()


def build(src, dst, groom):
    assert hashlib.sha256(Path(src).read_bytes()).hexdigest() == PETAL
    g = Glb(src)
    primitives = g.j['meshes'][0]['primitives']
    rear = surface(g,18)
    lip = primitives.pop()
    assert g.j['materials'][lip['material']]['name'] == 'LipPatch'
    for i in (0,1):
        k = g.j['images'][i]['bufferView']
        data = g.views[k]
        packet = struct.pack('<I',len(data)) + data + surface(g,i)
        if i == 1:
            packet += rear
        # Mark the 8-pixel blocks used by the mesh, including the folded lip
        # sheet. Store a conservative two-block filter border around every UV.
        side = (3960,4096)[i] // 8
        used = np.zeros((side,side), dtype=np.uint8)
        for part in ([primitives[0]] if i == 0 else [primitives[j] for j in (1,10,15,18,19)]+[lip]):
            uv = g.acc(part['attributes']['TEXCOORD_0'])
            faces = g.acc(part['indices']).reshape(-1,3)
            cells = (side * uv[faces]).astype(int)
            low,high = cells.min(1), cells.max(1)
            for (x,y),(u,v) in zip(low,high):
                used[max(0,y-2):v+3,max(0,x-2):u+3] = 1
        packet += used.tobytes()
        g.views[k] = subprocess.check_output([groom,str(i)], input=packet)
        print(i, len(data), len(g.views[k]))
    k = g.j['images'][3]['bufferView']
    g.views[k] = subprocess.check_output(['node',here/'fringe.cjs'],input=g.views[k])
    reduce_hair(g)
    primitives.append(lip)
    save_compact(g, dst)
    print(hashlib.sha256(Path(dst).read_bytes()).hexdigest(), Path(dst).stat().st_size)


if __name__=='__main__':
    build(*sys.argv[1:])
