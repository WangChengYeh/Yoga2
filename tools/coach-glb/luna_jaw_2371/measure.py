"""#2371. Front cross sections and jaw normal variation in the closed pose."""
from pathlib import Path
import sys

import numpy as np

from curve import Glb, read
from depth import X, row


def report(path):
    g = Glb(path)
    sections, angles = [], []
    for i in (0, 1, 15):
        part = g.j['meshes'][0]['primitives'][i]
        attr = part['attributes']
        p = read(g, attr['POSITION']).astype(float) * 1000 - [2.9, 0, 0]
        n = read(g, attr['NORMAL']).astype(float)
        tri = read(g, part['indices']).reshape(-1, 3)
        sections.append(p[tri])
        x, y, z = (p + 1000*read(g, part['targets'][1]['POSITION'])).T
        jaw = (abs(x) >= 33) & (abs(x) <= 56) & (y >= 1410) & (y <= 1440) & (z >= 40)
        edge = np.sort(np.column_stack((tri.ravel(),np.roll(tri,1,axis=1).ravel())),axis=1)
        a, b = np.unique(edge[jaw[edge].all(1)],axis=0).T
        angles.extend(np.degrees(np.arccos(np.clip((n[a]*n[b]).sum(1),-1,1))))
    print(path, 'closed jaw edges, mean/P90 in degrees:',len(angles),
          np.round([np.mean(angles),np.percentile(angles,90)],3))
    face = np.concatenate(sections)
    for y in (1395,1400,1405,1410,1415,1420,1425,1430,1435):
        z,_ = row(face,y)
        print(y,'smiling front width (mm, z > 35)',np.ptp(X[z>35]))


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        report(Path(arg))
