"""Round the lower cheeks and soften the inner corners on the groomed #2348."""
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline, RectBivariateSpline

from finish import Glb, ramp, read, transport, save_compact, write_dense, unit
from weld_seam import weld

INPUT = "4083b2484bcd973c003b5102f717038b0bf6dda077c03b3a051219cdb6df9ea7"
MID = 2.946
# Rest-space depths. Keep the lip neighbourhood fixed and roll the
# outer cheek back into the ear instead of moving the mouth forward.
HEIGHTS=[1406,1416,1424,1433,1450,1465,1484,1493]
RADII=[30,35,39,43,46,50,55,62,72]
DEPTH=RectBivariateSpline(HEIGHTS,RADII,[
    [0]*9,[0]*9,
    [0,.1,.4,1.6,2.5,2.8,2.7,1,0],
    [0,.1,.6,4.3,6.28,7.5,6.48,2,0],
    [0,.2,.9,3.1,5.4,6.75,6.35,3,0],
    [0,.25,1,2,3,3.45,2.1,1,0],
    [0,.1,.2,.5,1.6,1.9,1.6,.7,0],[0]*9])
WIDTH=CubicSpline([1376,1392,1405,1415,1425,1435,1448,1464,1479],
                  [0,1,1.5,2.45,5.34,4.47,2.55,.55,0],bc_type='clamped')


def volume(p):
    x,y,z=p.T
    u=abs(x-MID)
    dz=-DEPTH.ev(y,u)*ramp(30,34,u)*ramp(72,63,u)
    dz*=ramp(1416,1425,y)*ramp(1493,1484,y)*ramp(26,56,z)*ramp(91,83,z)
    dz+=1.2*ramp(51,57,u)*ramp(66,60,u)*ramp(1421,1429,y)*ramp(1458,1444,y)*ramp(34,50,z)
    dz+=3.95*ramp(53,61,u)*ramp(70,64,u)*ramp(1434,1450,y)*ramp(1488,1473,y)*ramp(43,57,z)
    dz+=.75*ramp(53,60,u)*ramp(67,62,u)*ramp(1427,1437,y)*ramp(1450,1440,y)*ramp(32,51,z)
    return np.column_stack((np.zeros_like(z),np.zeros_like(z),dz))


def cheek(p):
    x,y,z=p.T
    u=abs(x-MID)
    dx=WIDTH(y.clip(1376,1479))*ramp(1479,1464,y)*ramp(16,44,u)*ramp(73,63,u)
    dx*=ramp(-25,12,z)*(.11+.89*ramp(30,48,z)*ramp(61,53,u))*ramp(62,51,z)
    dx+=1.14*ramp(52,59,u)*ramp(68,62,u)*ramp(1427,1437,y)*ramp(1465,1453,y)*ramp(40,55,z)
    lift=.16*ramp(1380,1388,y)*ramp(1405,1394,y)*ramp(29,51,z)*ramp(76,61,z)*ramp(31,18,u)*ramp(1,10,u)
    pad=.51*np.exp(-((y-1412)/8.8)**2-((u-36)/13)**2)*ramp(37,54,z)*ramp(15,24,u)*ramp(1427,1419,y)*ramp(1396,1405,y)
    return np.column_stack((np.sign(x-MID)*dx,lift,pad-.12*dx*ramp(26,49,z)*ramp(1441,1420,y)))


# Round the lateral ledge along the diagonal, keeping the oblique profile.
def jawline(p):
    x,y,z=p.T
    u=abs(x-MID)
    shift=3.2*np.exp(-((y-1421)/8.2)**2)*ramp(1400,1410,y)*ramp(1447,1437,y)
    shift*=ramp(45,56,u)*ramp(12,38,z)*ramp(71,55,z)
    soften=1.05*np.exp(-((y-1418)/10)**2)*ramp(1398,1406,y)*ramp(1433,1426,y)*ramp(35,48,u)*ramp(15,38,z)*ramp(67,55,z)
    floor=.49*ramp(1376,1386,y)*ramp(1398,1391,y)*ramp(32,49,z)*ramp(83,72,u+z)*ramp(26,13,u)*(.05+.95*ramp(0,13,u))
    return np.column_stack((-np.sign(x-MID)*(shift+soften),floor,.7*shift+soften))


def protect(g, part, key, saved):
    pos=read(g,key)
    x,y,z=((saved.astype(float)+read(g,part['targets'][1]['POSITION']))*1000).T
    keep=ramp(40,25,abs(x-MID))*ramp(1413,1423,y)*ramp(1444,1437,y)*ramp(36,53,z)
    pos+=keep[:,None]*(saved-pos)
    write_dense(g,key,pos)


def tear_duct(p):
    x, y, z = p.T
    u = abs(x - MID)
    dz = 5.0 * np.exp(-((u - 19.8)/6.9)**2 - ((y - 1499.5)/8.6)**2)
    dz *= ramp(5, 13, u) * ramp(31, 25, u) * ramp(54, 68, z)
    dz *= ramp(1479, 1491, y) * ramp(1518, 1506, y)
    return np.column_stack((np.zeros_like(dz), np.zeros_like(dz), dz))


def soften(g, part):
    """Diffuse only the local normals, across coincident UV boundaries."""
    a = part['attributes']
    p, normals = (read(g, a[k]) for k in ('POSITION', 'NORMAL'))
    points, first, ids = np.unique(p.round(6), axis=0, return_index=True, return_inverse=True)
    ids = ids.ravel()
    x, y, z = (points * 1000).T
    u = abs(x - MID)
    eye = ramp(5, 15, u)*ramp(39, 28, u)*ramp(1474, 1493, y)*ramp(1525, 1508, y)
    lower = ramp(14, 25, u)*ramp(73, 51, u)*ramp(1409, 1425, y)*ramp(1486, 1466, y)
    mix = .57 * np.maximum(.83 * eye, lower) * ramp(-2, 46, z)
    tri = ids[read(g, part['indices']).reshape(-1, 3)]
    tri = tri[mix[tri].max(1) > 0]
    smooth = normals[first].astype(float)
    src, dst = tri.ravel(), np.roll(tri, -1, axis=1).ravel()
    for _ in range(20):
        total = np.zeros_like(smooth)
        np.add.at(total, src, smooth[dst])
        np.add.at(total, dst, smooth[src])
        smooth = unit(smooth + mix[:, None]*(unit(total)-smooth))
    hit = mix[ids] > 0
    normals[hit] = smooth[ids[hit]]
    write_dense(g, a['NORMAL'], normals)


def match_closed_rows(g, part, rest):
    # In the closed pose, adjacent rows of the smiling lip sheet lie
    # within a few nanometres. Apply the same float-exact translation
    # to each connected group so that POSITION rounding preserves those edges.
    key = part['attributes']['POSITION']
    pos = read(g, key)
    closed = rest.astype(float) + read(g, part['targets'][1]['POSITION'])
    pairs = cKDTree(closed).query_pairs(1e-6, output_type='ndarray')
    graph = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(pos), len(pos)))
    _, group = connected_components(graph, directed=False)
    for label in np.unique(group[pairs[:, 0]]):
        hit = group == label
        move = (pos[hit].astype(float) - rest[hit]).mean(0)
        pos[hit] = rest[hit] + np.rint(move * 2**25) / 2**25
    write_dense(g, key, pos)


def blend_lip_normals(g, part, old):
    # Keep the cheek and lip sheet lit together as the smile opens. Their
    # closed poses sample different sides of the same displacement field.
    a = part['attributes']
    x, y, z = (read(g, a['POSITION']) * 1000).T
    mix = ramp(60, 48, abs(x - MID)) * ramp(1398, 1412, y)
    mix *= ramp(1465, 1447, y) * ramp(30, 48, z)
    normals = read(g, a['NORMAL'])
    hit = mix > 0
    normals[hit] = unit(normals[hit] + mix[hit, None] * (old[hit] - normals[hit]))
    write_dense(g, a['NORMAL'], normals)


def build(source, out):
    if sha256(source.read_bytes()).hexdigest() != INPUT:
        raise ValueError("Expected the groomed #2348 model")
    g = Glb(source)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    assert g.j['materials'][patch['material']]['name'] == 'LipPatch'
    old = {i: read(g, parts[i]['attributes']['NORMAL']).copy() for i in (1, 15)}
    rest = read(g, parts[15]['attributes']['POSITION']).copy()
    for i in (0, 1, 15):
        key=parts[i]["attributes"]["POSITION"]
        saved=read(g,key).copy()
        transport(g, parts[i], volume, False)
        transport(g, parts[i], cheek)
        transport(g, parts[i], jawline, False)
        protect(g, parts[i], key, saved)
    for i in (1, 2, 11, 12, 13, 14):
        transport(g, parts[i], tear_duct, False)
    match_closed_rows(g, parts[15], rest)
    soften(g, parts[1])
    for i in old:
        blend_lip_normals(g, parts[i], old[i])
    count, far = weld(g)
    assert count == 229 and far == 0
    parts.append(patch)
    save_compact(g, out)
    print(sha256(out.read_bytes()).hexdigest(), out.stat().st_size)


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
