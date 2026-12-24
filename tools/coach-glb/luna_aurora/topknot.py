"""Pulled-back ballet knot for the Iris/Mira topology. Units are millimetres.
Use the existing Head atlas and binding, leaving the folded LipPatch last.
The base bun and scalp share triangles, so bury that volume into the occiput
before sweeping the nape upward and coiling locks into a raised knot.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from weld_seam import write_dense,Glb

def ease(a,b,x):
    q=np.clip((x-a)/(b-a),0,1)
    return q*q*(3-2*q)

def unit(x):
    return x/np.maximum(1e-15,np.linalg.norm(x,axis=-1,keepdims=True))

def raise_hair(P):
    r=P-[2,1518,-21]
    x,y,z=P.T
    d=np.linalg.norm(r*[1.23,.97,1],axis=-1)
    soft=(d-104+np.sqrt((d-104)**2+65.))/2
    scale=1.-(soft/d)*ease(-82,-100,z)*ease(1560,1470,y)*ease(89,55,abs(x-2))
    T=r*scale[:,None]+[2,1518,-21]
    t=ease(-20,-111,z)*ease(1418,1490,y)*ease(1633,1500,y)
    T[:,0]-=.048*(x-2)*ease(-20,-59,z)*ease(1445,1510,y)*ease(1620,1540,y)
    T[:,1]+=44*t
    T[:,2]+=4*t
    return T

def add(g,p,X,V,tex,indices):
    def acc(v):
        x=np.ascontiguousarray(v)
        t='SCALAR' if x.ndim==1 else 'VEC'+str(x.shape[-1])
        key={np.dtype('uint8'):5121,np.dtype('float32'):5126,np.dtype('uint16'):5123}[x.dtype]
        view=len(g.views);g.views.append(x.tobytes());g.j['bufferViews'].append({'buffer':0,'target':34963 if t=='SCALAR' else 34962})
        obj={'componentType':key,'type':t,'count':len(x),'bufferView':view}
        if t=='VEC3':obj.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        g.j['accessors'].append(obj)
        return len(g.j['accessors'])-1
    n=len(X);w=np.tile(np.array([1,0,0,0],dtype='f4'),(n,1));J=(w*32).astype('u1')
    assert g.j['nodes'][g.j['skins'][0]['joints'][32]]['name']=='Head'
    zero=acc(np.zeros_like(X,dtype='f4'))
    a={'POSITION':acc((X*.001).astype('f4')),'NORMAL':acc(unit(V).astype('f4')),'TEXCOORD_0':acc(tex.astype('f4')),'JOINTS_0':acc(J),'WEIGHTS_0':acc(w)}
    assert n<65535
    q={'attributes':a,'material':p['material'],'indices':acc(indices.flatten().astype('u2')),'targets':[{'POSITION':zero},{'POSITION':zero}]}
    g.j['meshes'][0]['primitives'].insert(-1,q)


def surf(P,UV,flip=False):
    m,n=P.shape[:2]
    i=np.arange(m*n).reshape(m,n)[:-1,:-1].ravel()
    F=np.r_[np.c_[i,i+1,i+n],np.c_[i+1,i+n+1,i+n]]
    N=np.cross(np.gradient(P,axis=1),np.gradient(P,axis=0))
    if flip: N=-N;F=F[:,::-1]
    return P.reshape(-1,3),N.reshape(-1,3),UV.reshape(-1,2),F

def wave(x):
    return 1-abs(1-x%2)

def texture(u,v):
    x=654+167*wave(u)
    y=1401+.23*(x-740)+69*(wave(v)-.5)+4*np.sin((x-730)/50)
    return np.stack([x,y],axis=-1)/1600

def rear():
    a,b=np.meshgrid(np.linspace(-1,1,85),np.linspace(0,1,71))
    y=1413+191*b
    f=lambda z:PchipInterpolator([1413,1417,1425,1438,1460,1492,1528,1556,1584,1604],z)(y)
    z=f([-74,-86,-94,-105,-118,-132,-142,-145,-136,-102])
    w=f([28,40,51,64,75,89,94,94,90,67]);d=f([31,35,46,55,65,86,100,121,138,108])
    alpha=a*(1.00-.50*ease(.43,1.,b))+.025*np.sin(7*b+.9)
    ripple=.78*np.cos(26.*a+np.sin(17*a+6*b))+.36*np.cos(56*a+1.8*np.sin(20*a+6*b))
    x=2+(w+ripple)*np.sin(alpha)
    z=z+d*(1.-np.cos(alpha))-ripple*np.cos(alpha)+44*ease(.65,1,abs(a))
    P=np.stack([x,y+7*a*a,z],axis=-1)
    # Preserve the fibre spacing on the curving nape using physical arc lengths.
    chord=np.cumsum(np.linalg.norm(np.diff(P,axis=1,prepend=P[:,:1]),axis=2),axis=1)
    chord-=chord[:,42:43]
    v=chord/22.5+.11*np.sin(5*b+9*a)
    u=b*2.95-2.58-.17*np.cos(5*a+2*b)
    return surf(P,texture(u,v),True)

def bun(angle,cy,cz):
    phi,t=np.meshgrid(np.linspace(0,2*np.pi,97),np.linspace(-1,1,49))
    beta=t*np.pi*.5
    spiral=phi+beta*1.14
    rb=1+.048*np.cos(6*spiral+.8*np.cos(3*spiral))+.024*np.cos(13*spiral)+.018*np.sin(2*phi)
    radius=(np.cos(beta)**.93)*rb
    x=51*radius*np.cos(phi)
    y=45*radius*np.sin(phi)
    z=-37*np.sin(beta)*(1+(rb-1)*radius)+6*ease(.67,1,t)-2.1*t*np.cos(4*spiral)*radius
    P=np.stack([x,y,z],axis=-1)
    theta=np.deg2rad(angle);c,s=np.cos(theta),np.sin(theta);M=np.array([[1,0,0],[0,c,-s],[0,s,c]])
    P=P@M.T+[2,cy,cz]
    u=(beta+2)*.81+.06*np.sin(6*spiral)
    v=spiral*4/np.pi+.054*np.sin(7*spiral)
    X,N,T,F=surf(P,texture(u,v),True)
    # True pole caps and matching tangent normals at the UV wrap.
    m,n=P.shape[:2]
    N=N.reshape(m,n,3)
    N[:,0]=N[:,-1]=(N[:,0]+N[:,-1])/2
    N[0]=M[:,2];N[-1]=-M[:,2]
    N=N.reshape(-1,3)
    F[F<n]=0;F[F>=(m-1)*n]=(m-1)*n
    F=F[np.all(F!=np.roll(F,1,axis=1),axis=1)]
    keep,inv=np.unique(F,return_inverse=True)
    return X[keep],N[keep],T[keep],inv.reshape(-1,3)

def merge(surfs):
    P,N,UV,F=zip(*surfs)
    off=np.cumsum([0]+[len(u) for u in P])
    return np.vstack(P),np.vstack(N),np.vstack(UV),np.vstack([q+off[k] for k,q in enumerate(F)])

def topknot(g,angle=35,cy=1600,cz=-126):
    ps=g.j['meshes'][0]['primitives']
    p=ps[1];a=p['attributes']
    P=g.acc(a['POSITION']).astype(float)*1000
    N=g.acc(a['NORMAL']).astype(float)
    Q=raise_hair(P)
    J=np.stack([(raise_hair(P+e*.0001)-Q)*10000 for e in np.eye(3)],axis=1)
    R=unit(np.linalg.solve(J,N[:,:,None])[:,:,0])
    write_dense(g,a['POSITION'],(Q*.001).astype('f4'))
    write_dense(g,a['NORMAL'],R.astype('f4'))
    X,V,T,faces=merge([rear(),bun(angle,cy,cz)])
    add(g,p,X,V,T,faces)
    # Tuck away the old 52 low bun wisps, distinct from the crown and lashes.
    old=g.acc(81).astype(float)*1000
    v=old[74*54:126*54].reshape(-1,3,3)
    center=v.mean(1,keepdims=True)
    v+=.25*([2,1505,-15]-center)
    write_dense(g,81,(old*.001).astype('f4'))
    return len(X),len(faces)
