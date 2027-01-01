"""Lossless GLB buffer repacking, with the original six sparse mouth targets."""
import json
import struct
import numpy as np
from pathlib import Path

K = 1222 / 1.72
def portrait(v):
    return (v * K - [0, 1236, 0]) * [1,-1,1]
def world(p):
    return (p * [1,-1,1] + [0,1236,0]) / K

class Model:
    def __init__(self, path):
        raw = Path(path).read_bytes()
        end = struct.unpack_from('<I', raw, 12)[0] + 20
        self.g = json.loads(raw[20:end])
        self.buf = [raw[end+8+v['byteOffset']:end+8+v['byteOffset']+v['byteLength']] for v in self.g['bufferViews']]
        self.mesh = self.g['meshes'][0]
        self.prims = {self.g['materials'][p['material']]['name']:p for p in self.mesh['primitives']}
        self.arr = {}
        for name,pr in self.prims.items():
            self.arr[name] = {key:self.read(i) for key,i in pr['attributes'].items()}
            self.arr[name]['faces'] = self.read(pr['indices']).reshape(-1,3)
    def read(self, i):
        a = self.g['accessors'][i]
        assert not a.get('byteOffset')
        dtype = {5121:'u1',5123:'<u2',5126:'<f4',5125:'<u4'}[a['componentType']]
        return np.frombuffer(self.buf[a['bufferView']],dtype).reshape(a['count'],-1).copy()
    def write(self, i, arr):
        a = self.g['accessors'][i]
        a['count'] = len(arr)
        if 'min' in a:
            a['min'],a['max']=arr.min(0).tolist(),arr.max(0).tolist()
        self.buf[a['bufferView']] = arr.tobytes()
    def append(self,name,**values):
        data = self.arr[name]
        start = len(data['POSITION'])
        assert set(values)==set(data)-{'faces'}
        for key,v in values.items():
            data[key]=np.vstack((data[key],v)).astype(data[key].dtype)
        assert len(data['POSITION'])<65536
        return start
    def save(self,path):
        for name,pr in self.prims.items():
            for key,i in pr['attributes'].items():
                self.write(i,self.arr[name][key])
            self.write(pr['indices'],self.arr[name]['faces'].astype('<u2').reshape(-1,1))
            for t in pr['targets']:
                for i in t.values():
                    self.g['accessors'][i]['count']=len(self.arr[name]['POSITION'])
        data=bytearray()
        for v,b in zip(self.g['bufferViews'],self.buf):
            v.update(byteOffset=len(data),byteLength=len(b))
            data.extend(b)
            data.extend(bytes(-len(data)%4))
        self.g['buffers'][0]['byteLength']=len(data)
        j=json.dumps(self.g,separators=(',',':')).encode()
        j+=b' '*(-len(j)%4)
        Path(path).write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(data),len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data)

def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-12)

def normals(a,start,end):
    p=a['POSITION']
    f=a['faces']
    n=np.zeros_like(p)
    v=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
    for j in range(3):
        np.add.at(n,f[:,j],v)
    a['NORMAL'][start:end]=unit(n[start:end])
