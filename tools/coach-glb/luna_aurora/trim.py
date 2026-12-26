import subprocess,struct
import numpy as np
from pathlib import Path
from weld_seam import read
def trim(g):
 p=g.j['meshes'][0]['primitives'][0]
 assert g.j['materials'][p['material']]['name']=='Body'
 i=g.j['images'][0]['bufferView']
 P=read(g,p['attributes']['POSITION']).astype('<f4')
 V=read(g,p['attributes']['TEXCOORD_0']).astype('<f4')
 I=read(g,p['indices']).astype('<u4')
 J=read(g,p['attributes']['JOINTS_0'])
 W=read(g,p['attributes']['WEIGHTS_0'])
 arms=np.column_stack([((J==k)*W).sum(1) for k in (13,34)]).astype('<f4')
 payload=struct.pack('<II',len(P),I.size)+P.tobytes()+V.tobytes()+I.tobytes()+arms.tobytes()+g.views[i]
 g.views[i]=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],input=payload,stdout=subprocess.PIPE,check=True).stdout
 return g
