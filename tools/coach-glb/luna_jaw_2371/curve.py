"""#2371. Work in mm from the approved #2466, keeping all rig and morph data."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'luna_cheek_2230'))
from finish import Glb, read, write_dense, save_compact, ramp, unit, transport
from weld_seam import weld

SOURCE = 'f3fdd0ddfc44342b07f100d7d9666731de0c6da5df85d7079e06478f0635c51d'


def widen(p):
    x, y, z = p.T
    u = abs(x - 2.9)
    base = ramp(1374, 1387, y) * ramp(19, 40, z)
    pad = 1.28 * base * ramp(2, 19, u) * ramp(37, 24, u)
    pad *= ramp(1412, 1397, y) * ramp(82, 72, z)
    lift = 1.75 * base * ramp(30, 52, u) * ramp(64, 54, u)
    lift *= ramp(103, 94, u+z) * ramp(61, 50, z) * ramp(1438, 1420, y)
    wing = .50 * ramp(1391, 1412, y) * ramp(1430, 1415, y) * ramp(24, 40, u)
    wing *= ramp(48, 37, u) * ramp(42, 57, z) * ramp(77, 64, z)
    dome = (.19 - .75*ramp(67,55,z)) * base * ramp(23, 9, u) * ramp(1405, 1392, y) * ramp(81, 71, z)
    volume = 1.73*ramp(48,60,u)*ramp(71,62,u)*ramp(1414,1428,y)*ramp(1456,1434,y)
    volume *= ramp(12,31,z)*ramp(60,48,z)
    pad += 1.55 * base * ramp(14,29,u) * ramp(43,33,u) * ramp(63,51,z) * ramp(1412,1402,y)
    return np.column_stack((np.sign(x - 2.9) * (pad + wing + volume), lift + dome, -1.04 * pad - 1.01 * volume))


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
    region = ramp(17,33,u) * ramp(75,60,u) * ramp(21,40,z) * ramp(84,70,z)
    region *= ramp(1383,1408,y) * ramp(1460,1437,y)
    region *= 1 - ramp(45,30,u)*ramp(65,72,z)*ramp(1419,1430,y)
    inside = np.flatnonzero(region>0)
    near = np.flatnonzero((abs(y-1420)<70)&(z>0)&(u<85))
    tree = cKDTree(p[near])
    d = cKDTree(p[inside]).sparse_distance_matrix(tree, 20,output_type='coo_matrix')
    d.data = np.exp(-.5 * (d.data/7.4)**2) * np.concatenate(area)[near][d.col]
    q = unit(d.tocsr() @ n[near])
    n[inside] = unit(n[inside]+region[inside,None]*(q-n[inside]))
    print('jaw normals',len(inside))
    for part, values in zip(parts,np.split(n,np.cumsum(list(map(len,N)))[:-1])):
        write_dense(g,part['attributes']['NORMAL'],values.astype('f4'))


def lashes(g, part):
    # 42 strands, each has seven triangular sections. Keep the three
    # original crown fibres in this primitive and its UVs unchanged.
    a = part['attributes']
    p = read(g,a['POSITION'])
    before = 1000*p[162:].astype(float).reshape(42,7,3,3)
    c = before.mean(2)
    root = c[:,0]
    rng = np.random.default_rng(2466)
    after = before.copy()
    t = np.linspace(0,1,7)
    for i in range(42):
        j = i%21
        sign = np.sign(root[i,0])
        across = root[i+int(j<20)]-root[i-int(j>0)]
        across /= abs(across[0])
        off = rng.uniform(-.39,.39) if j not in (0,20) else 0
        base = root[i] + off*across + [0,.28,.02]
        length = rng.uniform(.70,1.02)
        direction = c[i]-root[i]
        line = base + direction*length
        line[:,0] += sign * (rng.uniform(-.7,.86)*t + rng.uniform(-.15,.73)*t*t)
        line[:,1] += .74*t**3 - .48*np.sin(t*np.pi)
        line[:,2] -= .58*t**3
        ring = before[i]-c[i,:,None]
        thickness = rng.uniform(1.31,1.65) * (1 - .25*t**2)
        after[i] = line[:,None] + thickness[:,None,None]*ring
    p[162:] = after.reshape(-1,3)/1000
    write_dense(g,a['POSITION'],p)


def main(src, dst):
    if sha256(src.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected #2466')
    g = Glb(src)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    assert g.j['materials'][patch['material']]['name'] == 'LipPatch'
    face = [parts[i] for i in (0,1,15)]
    for part in face:
        transport(g, part, widen, False)
    normals(g, face)
    lashes(g, parts[10])
    assert weld(g) == (229,0)
    parts.append(patch)
    save_compact(g,dst)
    print(sha256(dst.read_bytes()).hexdigest(),dst.stat().st_size)


if __name__ == '__main__':
    main(*map(Path,sys.argv[1:]))
