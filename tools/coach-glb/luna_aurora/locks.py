"""Groom front locks with cubic interpolating splines in head space."""
import numpy as np,subprocess
from pathlib import Path
from scipy.interpolate import CubicSpline
from weld_seam import write_dense

here=Path(__file__).parent
def add(g,V,uv,N,F,mat,ix=-1):
    def acc(v,typ='VEC3',dtype=5126,targ=34962,bounds=False):
        V=np.asarray(v,dtype={5126:'<f4',5123:'<u2',5121:'u1'}[dtype])
        r={'bufferView':len(g.views),'type':typ,'count':len(V),'componentType':dtype}
        if bounds:r.update(min=V.min(0).tolist(),max=V.max(0).tolist())
        g.views.append(V.tobytes());g.j['bufferViews'].append({'buffer':0,'target':targ})
        g.j['accessors'].append(r)
        return len(g.j['accessors'])-1
    J=np.tile([32,0,0,0],(len(V),1));W=np.tile([1,0,0,0],(len(V),1))
    A={'POSITION':acc(V*.001,bounds=True),'NORMAL':acc(N),'TEXCOORD_0':acc(uv,'VEC2'),'WEIGHTS_0':acc(W,'VEC4'),'JOINTS_0':acc(J,'VEC4',5121)}
    assert np.max(F)<65536
    z=acc(np.zeros_like(V),bounds=True)
    obj={'material':mat,'attributes':A,'indices':acc(F.ravel(),'SCALAR',5123,34963),'targets':[{'POSITION':z},{'POSITION':z}]}
    g.j['meshes'][0]['primitives'].insert(ix,obj)
    return obj
def unit(v):return v/np.maximum(1e-10,np.linalg.norm(v,axis=-1,keepdims=True))
def locks(g):
    bi=g.j['images'][3]['bufferView']
    g.views[bi]=subprocess.run(['node',str(here/'fibres.cjs')],input=g.views[bi],stdout=subprocess.PIPE,check=True).stdout
    mat=g.j['materials'][3];assert mat['name']=='LashesBrows'
    mat['pbrMetallicRoughness']['baseColorFactor'][3]=1
    ind=g.j['meshes'][0]['primitives'][3]['attributes']['TEXCOORD_0']
    uv=g.acc(ind);uv[:,1]-=139/512;write_dense(g,ind,uv)
    from fit import scalp
    conform=scalp(g)
    vs,ns,fs,ts=[],[],[],[]; opacity=[]
    def tuft(sign,swatch,Q,jitter=0,hand=False):
        # x across the head (from a slightly offset part), y, depth, width and
        # axial rotation of the strand ribbon along the temple.
        Q=np.array(Q,float)
        Q[:,0]=3+Q[:,0]*sign
        ctr=Q[:,:3]
        h=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ctr,axis=0),axis=1))]
        n=max(17,round(h[-1]/3.3));m=7 if swatch==0 else 5
        t=np.linspace(0,1,n)
        V=CubicSpline(h/h[-1],Q,axis=0,bc_type='natural')(t)
        ctr=V[:,:3]
        if jitter:
            ctr[:,0]+=jitter*np.sin(t*4+1);ctr[:,2]+=abs(jitter)*.32
        tang=unit(np.gradient(ctr,axis=0))
        beta=np.radians(V[:,4])
        side=np.stack([np.cos(beta),np.zeros(n),-sign*np.sin(beta)],axis=1)
        side=unit(side-tang*np.sum(side*tang,axis=1,keepdims=True))
        nor=unit(np.cross(tang,side))
        u=np.linspace(-.5,.5,m)[None,:,None];w=np.maximum(V[:,3],.6)[:,None,None]
        stripe=ctr[:,None,:]+w*(u*side[:,None,:]+(.25-u*u)*.36*nor[:,None,:])
        stripe=conform(stripe,t)
        N=unit(np.cross(np.gradient(stripe,axis=0),np.gradient(stripe,axis=1)))
        start,width=[(2,211),(217,166),(388,121)][swatch]
        T=np.zeros((n,m,2));T[:,:,0]=(start+.5+width*(.5+(-1 if hand else 1)*u[:,:,0]))/512
        T[:,:,1]=(146.5+t[:,None]*360)/512
        i=np.arange(n*m).reshape(n,m)[:-1,:-1].ravel()+sum(map(len,vs))
        F=np.vstack((np.c_[i,i+m,i+1],np.c_[i+1,i+m,i+m+1]))
        def S(a,b,x):
            d=np.clip((x-a)/(b-a),0,1);return d*d*(3-2*d)
        alpha=np.ones((n,m))
        X=np.abs(stripe[:,:,0]-3)
        # Feather temple sweeps before they run tangent to the skull.
        if swatch==0:
            alpha*=.96*S(86,52,X)*S(.86,.51,t[:,None])
            alpha*=S(1518,1546,stripe[:,:,1])
        elif swatch==1 and Q[-1,1]>1480:
            alpha*=S(88,62,X)*S(.95,.67,t[:,None])
        elif swatch==1:
            alpha*=.94
        if swatch==2:
            alpha*=.9
        opacity.append(alpha.ravel())
        vs.append(stripe.reshape(-1,3));ns.append(N.reshape(-1,3));fs.append(F);ts.append(T.reshape(-1,2))
    for s in [-1,1]:
        L=1 if s<0 else -1
        base=7.8*s
        # Airy sweep along the temples, pulling back over the ears.
        tuft(s,0,[[base+18,1617,56,14,14],[30,1607,72,23,20],[53,1590,72,40,35],[70,1565,61,38,44],[83,1540,41,30,53],[91,1527,16,20,66],[92,1525,-9,9,75]],hand=s<0)
        tuft(s,0,[[base+1,1619,54,12,15],[base+12,1609,74,22,15],[base+22,1586,85,32,16],[43,1565-3.2*L,88,34,19],[64,1546-3*L,72,26,34],[80,1527-3*L,48,24,49],[87,1522,18,14,69],[83,1525,-6,5,80]],hand=s>0)
        tuft(s,1,[[base+7,1620,47,15,8],[base+20,1607,76,26,22],[base+36,1586,82,31,24],[54,1562-3*L,81,28,27],[73,1537,61,19,40],[89,1514,31,9,70],[91,1491,23,4,78]],hand=s<0)
        # Tapered temple curls
        tuft(s,1,[[52,1585,54,11,34],[70,1550,61,10,43],[81,1512,48,8,44],[82,1484,46,9,42],[75,1456+3*L,51,8,34],[73,1437-5*L,51,5,38],[81,1422-6*L,43,1.5,46]],hand=s<0)
        tuft(s,2,[[54,1560,52,11,36],[70,1534,62,9,51],[78,1503,54,9,43],[77,1473,56,9,42],[69,1450,63,6,29],[68,1422,65,2,22]],hand=s>0)
        tuft(s,2,[[67,1546,37,9,54],[85,1523,41,10,52],[89,1500,35,11,49],[88,1476,34,8,57],[78,1450,45,7,48],[81,1421,42,2,25]],hand=s<0)
        # Face-framing wisps
        tuft(s,1,[[base+1,1611,60,9,15],[base+4,1592,84,18,12],[base+13,1568,94,22,14],[base+28,1550-5*L,93,20,20],[52,1530-5*L,85,13,31],[67,1518-6*L,69,10,44],[79,1493-3*L,50,4,40]],hand=s>0)
        tuft(s,2,[[base,1608,60,9,0],[base+1,1586,85,8,7],[base+7,1560,98,8,10],[base+18,1540-5*L,98,11,17],[base+38,1517-4*L,86,4,24],[base+45,1508-4*L,77,1,28]],hand=s>0)
        # Short curved crown wisps, plus one soft layer at each temple.
        tuft(s,2,[[base+7,1611,58,10,9],[base+9,1600,83,17,13],[base+18,1579,93,21,15],[base+27,1552-5*L,93,18,18],[48,1535-4*L,87,17,22],[65,1525-4*L,67,10,32],[74,1495,57,3,42]],hand=s<0)
        tuft(s,1,[[37,1582,62,16,29],[59,1557,73,17,35],[72,1535,67,14,51],[79,1509,52,9,60],[73,1490,55,7,48],[71,1460-6*L,60,4,42]],hand=s>0)
        tuft(s,2,[[47,1590,48,11,25],[59,1562,72,12,30],[74,1540,58,14,40],[79,1519,52,14,49],[79,1495,52,12,44],[73,1476,55,10,42],[69,1450,57,4,41]],hand=s<0)
        if s<0:
            tuft(s,2,[[base-1,1600,61,5,1],[base-3,1580,89,10,3],[base-2,1550,98,8,7],[base+7,1530,97,7,12],[base+18,1511,89,2,28]],hand=True)
    p=add(g,np.vstack(vs),np.vstack(ts),np.vstack(ns),np.vstack(fs),3)
    a=np.concatenate(opacity)
    v=np.full((len(a),4),255,dtype='u1')
    v[:,3]=np.rint(255*a)
    p['attributes']['COLOR_0']=len(g.j['accessors'])
    g.j['accessors'].append(dict(bufferView=len(g.views),componentType=5121,count=len(a),normalized=True,type='VEC4'))
    g.j['bufferViews'].append(dict(buffer=0,target=34962))
    g.views.append(v.tobytes())
    return p
