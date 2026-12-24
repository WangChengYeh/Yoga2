"""Build Luna Mira from the published Iris GLB. Positions below are mm in rig space."""
import sys, subprocess, hashlib
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from glb_edit import Glb
from weld_seam import read,write_dense,weld
from speech import speech

def ease(a,b,x):
    d=np.clip((x-a)/(b-a),0,1)
    return d*d*(3-2*d)
def norm(v): return np.linalg.norm(v,axis=1,keepdims=True)
def unit(v): return v/np.maximum(1e-12,norm(v))
def gauss(a): return np.exp(-a*a)

def sculpt(P):
    x,y,z=P.T
    c=x-2.95
    u=np.abs(c)
    side=np.sign(c)
    front=ease(25,66,z)
    # Open each orbital area with the same deformation for all ocular surfaces,
    # the eyelids, sculpted brows, lashes, temples and eye whites.
    dx,dy=u-33.2,y-1503.0
    orbit=ease(0,12,u)*ease(37,17,abs(dx))*ease(25,10,abs(dy))*front
    X=side*(.076*dx+.65)*orbit
    Y=(.139*dy-1.0+.023*dx)*orbit
    Z=(.46*gauss(dx/15))*orbit
    brow=gauss((y-1524)/8)*gauss((u-35)/25)*front
    Y+=brow*(.68-.065*(u-34))
    # Bridge, tip and alar base. Preserve the original philtrum and lip target.
    nose=ease(1445,1457,y)*ease(1528,1501,y)*ease(69,85,z)
    X-=c*.115*gauss(u/22)*nose*gauss((y-1465)/23)
    Y+=2.1*gauss((y-1464)/13)*gauss(u/19)*nose
    Z+=nose*gauss(u/11)*(1.6*gauss((y-1499)/15)-1.25*gauss((y-1475)/8)+.65*gauss((y-1464)/4))
    # Taper the jaw along the side walls, softly fill the malar area.
    frame=ease(37,66,u)*ease(-39,15,z)
    X-=side*frame*(3.65*gauss((y-1435)/38)+1.1*gauss((y-1486)/42))
    X-=side*ease(69,84,u)*gauss((y-1470)/29)*gauss((z-7)/28)*2.1
    cheek=front*gauss((u-46)/22)*gauss((y-1473)/18)*ease(1446,1464,y)
    Z+=1.75*cheek
    Y+=.85*cheek
    # Shorten and round the chin with no displacement at the neck junction.
    chin=ease(1416,1390,y)*ease(1360,1390,y)*ease(40,67,z)*gauss(u/45)
    Y+=3.9*chin
    Z+=.9*chin
    # Long, relaxed transition from the neck into the collar and jaw.
    neck=ease(1314,1370,y)*ease(1439,1382,y)*ease(44,9,z)*ease(-122,-88,z)
    X-=.123*(x-1.35)*neck
    Z-=.035*(z+48)*neck
    return P+np.column_stack((X,Y,Z))

def smooth_head(g,P,Q,N,p):
    # Smooth on the welded surface so UV islands keep shared positions.
    _,idx,inv=np.unique(P.round(3),axis=0,return_index=True,return_inverse=True)
    inv=inv.flatten()
    f=inv[g.acc(p['indices']).astype(int).reshape(-1,3)]
    A=coo_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,axis=1).ravel())),shape=(len(idx),len(idx))).tocsr()
    A=A+A.T
    A.setdiag(0);A.eliminate_zeros()
    A.data[:]=1
    L=A.multiply(1/np.maximum(1,np.asarray(A.sum(1)))).tocsr()
    x,y,z=P[idx].T
    hair=np.maximum(ease(1545,1584,y),ease(-26,-83,z))
    hair=np.maximum(hair,ease(1493,1540,y)*ease(53,84,abs(x)))
    hair*=ease(1407,1435,y)
    tip=ease(1448,1459,y)*ease(1490,1477,y)*ease(88,98,z)
    weight=np.maximum(.52*hair,.32*tip)[:,None]
    R=Q[idx]
    for _ in range(5):
        R=R+weight*(L@R-R)
    ds=R-Q[idx]
    Q=Q+(ds*np.minimum(1,1.9/np.maximum(norm(ds),1e-10)))[inv]
    # Normal offset from geometric rotation keeps authored fine detail.
    def normal(v):
        a,b,c=v[idx][f].transpose(1,0,2)
        F=np.cross(b-a,c-a)
        out=np.zeros_like(v[idx])
        for k in range(3): np.add.at(out,f[:,k],F)
        return unit(out)
    dN=normal(Q)-normal(P)
    N=unit(N+dN[inv])
    face=ease(1399,1418,y)*ease(1518,1497,y)*ease(25,55,z)
    face*=1-.60*ease(50,31,abs(x-3))*ease(13,4,abs(y-1430))
    w=(.68*face+.44*hair)[:,None].clip(0,.74)
    S=N[idx]
    for _ in range(5):
        S=unit(S+(L@S-S)*w)
    N=unit(N+(S-N[idx])[inv])
    return Q,N

def hair_strands(Q):
    # First 80 strands on the crown, 46 on the low bun. Recess stray ends
    # without rescaling their triangular cross sections. The last 42 are lashes.
    for lo,hi,centre,amount in [(0,80*54,[2,1517,-15],.044),(80*54,126*54,[2,1444,-111],.119)]:
        v=Q[lo:hi].reshape(-1,3,3)
        v+=(np.array(centre)-v.mean(1,keepdims=True))*amount
    v=Q[6804:11028].reshape(64,22,3,3)
    # Forehead flyaways previously projected through skin as dotted lines.
    # Sweep the tips back around the scalp and seat the whole bundle in hair.
    cen=v.mean(2,keepdims=True)
    a=.201
    yy,zz=cen[:,:,:,1]-1515,cen[:,:,:,2]+16
    v[:,:,:,1]+=yy*(np.cos(a)*.930-1)+zz*np.sin(a)*.930
    v[:,:,:,2]+=zz*(np.cos(a)*.930-1)-yy*np.sin(a)*.930

def face(g):
    ps=g.j['meshes'][0]['primitives']
    for i in [0,1,2,3,10,11,12,13,14]:
        p=ps[i];a=p['attributes']
        P=g.acc(a['POSITION']).astype(float)*1000
        if i==0:
            region=P[:,1]>1312
            Q=P.copy(); Q[region]=sculpt(P[region])
            write_dense(g,a["POSITION"],(Q*.001).astype("f4")); continue
        Q=sculpt(P)
        N=g.acc(a['NORMAL']).astype(float)
        if i==1: Q,N=smooth_head(g,P,Q,N,p)
        else:
            # Inverse transpose of the local warp.
            J=np.stack([(sculpt(P+e*.001)-Q)*1000 for e in np.eye(3)],axis=1)
            N=unit(np.linalg.solve(J,N[:,:,None])[:,:,0])
        if i==10: hair_strands(Q)
        write_dense(g,a['POSITION'],(Q*.001).astype('f4'))
        write_dense(g,a['NORMAL'],N.astype('f4'))
    for m in g.j['materials']:
        if m['name'].startswith('Cornea'):
            m['pbrMetallicRoughness']['baseColorFactor'][3]=.042
            m['pbrMetallicRoughness']['roughnessFactor']=.225
    b=g.j['images'][7]['bufferView']
    g.views[b]=subprocess.run(['node',str(here/'eyes.cjs')],input=g.views[b],stdout=subprocess.PIPE,check=True).stdout

def conform(g):
    count=0
    for p in g.j['meshes'][0]['primitives']:
        a=p['attributes']
        for index in list(a.values())+[t['POSITION'] for t in p['targets']]+[p['indices']]:
            acc=g.j['accessors'][index]
            if 'bufferView' in acc:
                g.j['bufferViews'][acc['bufferView']]['target']=34963 if index==p['indices'] else 34962
        w=read(g,a['WEIGHTS_0'])
        j=read(g,a['JOINTS_0'])
        count+=np.count_nonzero(j[w==0])
        j[w==0]=0
        write_dense(g,a['JOINTS_0'],j)
    for i,a in enumerate(g.j['accessors']):
        if 'min' in a or 'max' in a:
            v=read(g,i)
            a['min']=v.min(0).tolist()
            a['max']=v.max(0).tolist()
    return count

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def build(src,dst):
    assert digest(src)=='f60bbdd8018a27e3c8d3a17854566b00803e05f2b6f78e9a69d4d032fc247d19'
    g=Glb(src);m=g.j['meshes'][0];ps=m['primitives']
    sheet=ps.pop()
    assert g.j['materials'][sheet['material']]['name']=='LipPatch'
    face(g)
    import shoulder
    skin=g.j['skins'][0]
    a=ps[0]['attributes']
    P,J,W=[read(g,a[k]) for k in ('POSITION','JOINTS_0','WEIGHTS_0')]
    names=[g.j['nodes'][k]['name'] for k in skin['joints']]
    shoulder.field(P,J,W,g.acc(ps[0]['indices']).reshape(-1,3),names)
    write_dense(g,a['JOINTS_0'],J)
    write_dense(g,a['WEIGHTS_0'],W)
    n,dist=weld(g); print('weld',n,dist)
    assert n==229
    ps.append(sheet)
    speech(g)
    m['weights']=[0,1]
    print('cleared unused joint slots',conform(g))
    g.save(dst)
    print('triangles',sum(g.j['accessors'][p['indices']]['count']//3 for p in ps))
    print(digest(dst),Path(dst).stat().st_size)

if __name__=='__main__':build(*sys.argv[1:])
