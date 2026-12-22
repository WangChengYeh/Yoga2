import json,struct,numpy as np
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,path):
        d=open(path,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; s.j=json.loads(d[20:20+l])
        b0=20+l; bl=struct.unpack('<I',d[b0:b0+4])[0]; s.buf=bytearray(d[b0+8:b0+8+bl])
    def acc(s,i):
        j=s.j;buf=bytes(s.buf);A=j['accessors'][i]; c=NC[A['type']]; n=A['count']*c
        if 'bufferView' in A:
            bv=j['bufferViews'][A['bufferView']]; off=bv.get('byteOffset',0)+A.get('byteOffset',0)
            stride=bv.get('byteStride')
            esz=np.dtype(CT[A['componentType']]).itemsize
            if stride and stride!=esz*c:
                raw=np.frombuffer(buf,dtype=np.uint8,count=stride*A['count'],offset=off).reshape(A['count'],stride)[:,:esz*c]
                arr=np.ascontiguousarray(raw).view(CT[A['componentType']]).reshape(-1).copy()
            else: arr=np.frombuffer(buf,dtype=CT[A['componentType']],count=n,offset=off).copy()
        else: arr=np.zeros(n,CT[A['componentType']])
        arr=arr.reshape(A['count'],c) if c>1 else arr
        sp=A.get('sparse')
        if sp:
            ib=j['bufferViews'][sp['indices']['bufferView']]; io=ib.get('byteOffset',0)+sp['indices'].get('byteOffset',0)
            idx=np.frombuffer(buf,dtype=CT[sp['indices']['componentType']],count=sp['count'],offset=io)
            vb=j['bufferViews'][sp['values']['bufferView']]; vo=vb.get('byteOffset',0)+sp['values'].get('byteOffset',0)
            vals=np.frombuffer(buf,dtype=CT[A['componentType']],count=sp['count']*c,offset=vo)
            arr[idx]=vals.reshape(sp['count'],c) if c>1 else vals
        return arr
    def add(s,arr,target=None,minmax=False,ctype=None):
        arr=np.ascontiguousarray(arr)
        typ={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[arr.shape[1] if arr.ndim>1 else 1]
        ct={np.dtype(np.float32):5126,np.dtype(np.uint16):5123,np.dtype(np.uint32):5125,np.dtype(np.uint8):5121}[arr.dtype]
        while len(s.buf)%4: s.buf.append(0)
        off=len(s.buf); s.buf+=arr.tobytes()
        bv={'buffer':0,'byteOffset':off,'byteLength':arr.nbytes}
        if target: bv['target']=target
        s.j['bufferViews'].append(bv)
        A={'bufferView':len(s.j['bufferViews'])-1,'componentType':ct,'count':len(arr),'type':typ}
        if minmax: A['min']=arr.min(0).tolist(); A['max']=arr.max(0).tolist()
        s.j['accessors'].append(A); return len(s.j['accessors'])-1
    def set_image(s,idx,data,mime):
        while len(s.buf)%4: s.buf.append(0)
        off=len(s.buf); s.buf+=data
        s.j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(data)})
        s.j['images'][idx]={**s.j['images'][idx],'bufferView':len(s.j['bufferViews'])-1,'mimeType':mime}
    def save(s,path,compact=True):
        if compact: s.compact()
        s.j['buffers'][0]['byteLength']=len(s.buf)
        js=json.dumps(s.j,separators=(',',':')).encode();
        while len(js)%4: js+=b' '
        b=bytes(s.buf)
        while len(b)%4: b+=b'\0'
        out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x004E4942)+b
        open(path,'wb').write(out)
    def prune(s):
        j=s.j; refs=set()
        for m in j['meshes']:
            for p in m['primitives']:
                refs|=set(p['attributes'].values()); 
                if 'indices' in p: refs.add(p['indices'])
                for t in p.get('targets',[]): refs|=set(t.values())
        for sk in j.get('skins',[]):
            if 'inverseBindMatrices' in sk: refs.add(sk['inverseBindMatrices'])
        for an in j.get('animations',[]):
            for sm in an['samplers']: refs.add(sm['input']); refs.add(sm['output'])
        order=sorted(refs); rm={o:i for i,o in enumerate(order)}
        import copy
        j['accessors']=[copy.deepcopy(j['accessors'][o]) for o in order]
        for m in j['meshes']:
            for p in m['primitives']:
                p['attributes']={k:rm[v] for k,v in p['attributes'].items()}
                if 'indices' in p: p['indices']=rm[p['indices']]
                p['targets']=[{k:rm[v] for k,v in t.items()} for t in p.get('targets',[])] if 'targets' in p else p.get('targets')
                if p['targets'] is None: del p['targets']
        for sk in j.get('skins',[]):
            if 'inverseBindMatrices' in sk: sk['inverseBindMatrices']=rm[sk['inverseBindMatrices']]
        for an in j.get('animations',[]):
            for sm in an['samplers']: sm['input']=rm[sm['input']]; sm['output']=rm[sm['output']]
    def compact(s):
        s.prune()
        j=s.j; used=set()
        for A in j['accessors']:
            if 'bufferView' in A: used.add(A['bufferView'])
            sp=A.get('sparse')
            if sp: used.add(sp['indices']['bufferView']); used.add(sp['values']['bufferView'])
        for im in j.get('images',[]):
            if 'bufferView' in im: used.add(im['bufferView'])
        order=sorted(used); remap={o:i for i,o in enumerate(order)}; nb=bytearray(); nbv=[]
        for o in order:
            bv=dict(j['bufferViews'][o]); data=s.buf[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]
            while len(nb)%4: nb.append(0)
            bv['byteOffset']=len(nb); nb+=data; nbv.append(bv)
        for A in j['accessors']:
            if 'bufferView' in A: A['bufferView']=remap[A['bufferView']]
            sp=A.get('sparse')
            if sp: sp['indices']['bufferView']=remap[sp['indices']['bufferView']]; sp['values']['bufferView']=remap[sp['values']['bufferView']]
        for im in j.get('images',[]):
            if 'bufferView' in im: im['bufferView']=remap[im['bufferView']]
        j['bufferViews']=nbv; s.buf=nb
