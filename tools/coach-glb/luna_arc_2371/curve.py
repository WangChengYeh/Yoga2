"""#2371. Work in mm from the approved #2480, keeping all rig and morph data."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'luna_cheek_2230'))
from finish import Glb, read, write_dense, save_compact, ramp, unit, transport
from weld_seam import weld

SOURCE = '42e3292a3558fe763e2c17b82a7132fc2ab6a76fbd477a9300280793b70cfc8b'


def widen(p):
    # This field is in the closed pose. Shape the two sides separately
    # where the existing smile-to-rest motion is not symmetric.
    from scipy.interpolate import PchipInterpolator
    x, y, z = p.T
    u = abs(x - 2.9)
    # Heights and signed horizontal offsets for each side, in millimetres.
    h = [1395,1400,1405,1410,1415,1418,1420,1422,1423,1424,1425,1426,1427,1428,1429,1430,1431,1432,1435,1440,1445,1450]
    left = [0,0,.19,.65,1,1.27,1.48,1.76,1.89,1.70,1.00,-.04,-1.03,-1.89,-2.52,-2.93,-2.88,-2.69,-1.91,-.79,-.20,0]
    right = [0,0,.24,.80,.87,.89,.83,.28,-.04,-.63,-1.47,-2.16,-2.69,-3.05,-3.25,-3.16,-3.01,-2.76,-1.90,-.87,-.20,0]
    a, b = [PchipInterpolator(h, v)(np.clip(y,h[0],h[-1])) for v in (left, right)]
    amount = np.where(x < 2.9, a, b)
    amount *= ramp(23,39,u) * ramp(74,62,u)*ramp(24,42,z)*ramp(62,50,z)
    # Counterbalance the lateral change in depth to keep the 45° projection.
    return np.column_stack((np.sign(x - 2.9) * amount, np.zeros_like(y), -.98 * amount))


def floor(p):
    # Lift only the lower rim seen obliquely. Avoid the lips and nose.
    x,y,z = p.T
    rise = .25*ramp(1374,1386,y)*ramp(1401,1392,y)
    rise *= ramp(49,62,z)*ramp(76,68,z)*ramp(22,12,abs(x-2.9))
    return np.column_stack((np.zeros_like(x),rise,np.zeros_like(x)))


def normals(g, parts):
    # Smooth across the old band in the closed face. Weight by triangle
    # area so extra edge loops at the boundary do not pull the result.
    P, N, area = [], [], []
    for part in parts:
        a = part['attributes']
        xyz = read(g, a['POSITION']).astype(float) * 1000
        xyz += read(g, part['targets'][1]['POSITION']) * 1000
        tri = read(g, part['indices']).reshape(-1, 3)
        f, s, t = xyz[tri].transpose(1, 0, 2)
        size = np.linalg.norm(np.cross(s-f,t-f),axis=1)
        area.append(np.bincount(tri.ravel(), np.repeat(size,3), minlength=len(xyz)))
        P.append(xyz)
        N.append(read(g,a['NORMAL']))
    p = np.vstack(P)
    n = np.vstack(N).astype(float)
    x,y,z = p.T
    u = abs(x-2.9)
    region = ramp(17,33,u) * ramp(76,62,u) * ramp(15,33,z) * ramp(84,70,z)
    region *= ramp(1385,1412,y) * ramp(1457,1435,y)
    region *= 1 - ramp(45,30,u)*ramp(65,72,z)*ramp(1419,1430,y)
    inside = np.flatnonzero(region>0)
    near = np.flatnonzero((abs(y-1420)<70)&(z>0)&(u<85))
    tree = cKDTree(p[near])
    d = cKDTree(p[inside]).sparse_distance_matrix(tree, 20,output_type='coo_matrix')
    d.data = np.exp(-.5 * (d.data/8.3)**2) * np.concatenate(area)[near][d.col]
    q = unit(d.tocsr() @ n[near])
    n[inside] = unit(n[inside]+region[inside,None]*(q-n[inside]))
    print('jaw normals',len(inside))
    for part, values in zip(parts,np.split(n,np.cumsum(list(map(len,N)))[:-1])):
        write_dense(g,part['attributes']['NORMAL'],values.astype('f4'))


def lashes(g, part):
    # Keep the 42 roots, center lines and arc. Thicken only the taper.
    a = part['attributes']
    p = read(g,a['POSITION'])
    strands = p[162:].astype(float).reshape(42,7,3,3)
    center = strands.mean(2,keepdims=True)
    scale = np.array([1,1,1.04,1.12,1.27,1.59,2.35])
    p[162:] = (center+(strands-center)*scale[None,:,None,None]).reshape(-1,3)
    write_dense(g,a['POSITION'],p)


def main(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected #2480')
    g = Glb(src)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected the lip patch last')
    face = [parts[i] for i in (0,1,15)]
    for part in face:
        transport(g, part, widen, True)
        transport(g, part, floor, False)
    normals(g, face)
    lashes(g, parts[10])
    seam = weld(g)
    if seam != (229, 0):
        raise ValueError(f'Jaw weld mismatch: {seam}')
    parts.append(patch)
    save_compact(g,dst)
    print(sha256(dst.read_bytes()).hexdigest(),dst.stat().st_size)


if __name__ == '__main__':
    main(*map(Path,sys.argv[1:]))
