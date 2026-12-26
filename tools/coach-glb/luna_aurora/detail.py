"""Rounded crown and fitted pearl studs in original rig space."""
import numpy as np
from scipy.sparse import coo_matrix
from face import ramp,unit,color,norm
from weld_seam import read,write_dense
from locks import add

def crown(g):
    p=g.j['meshes'][0]['primitives'][1]
    a=p['attributes'];P=read(g,a['POSITION']).astype(float)*1000
    q,first,idx=np.unique(P.round(3),axis=0,return_index=True,return_inverse=True)
    idx=idx.ravel()
    f=idx[g.acc(p['indices']).reshape(-1,3)]
    A=coo_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,axis=1).ravel())),shape=(len(first),)*2).tocsr()
    A=A+A.T;A.setdiag(0);A.eliminate_zeros();A.data[:]=1
    L=A.multiply(1/np.maximum(1,np.array(A.sum(1)))).tocsr()
    V=P[first];x,y,z=V.T
    w=np.maximum(ramp(1576,1620,y),ramp(1498,1529,y)*ramp(68,90,np.abs(x-2)))
    w*=ramp(-76,-38,z)
    R=V.copy()
    for _ in range(9):
        R+=(L@R-R)*.48*w[:,None]
    delta=R-V
    Q=P+(delta*np.minimum(1,2.1/np.maximum(1e-12,norm(delta))))[idx]
    y=Q[:,1];z=Q[:,2]
    y+=1.0*ramp(1602,1640,y)*ramp(-65,-22,z)
    def N(W):
        a,b,c=W[first][f].transpose(1,0,2);n=np.cross(b-a,c-a)
        t=np.zeros_like(W[first])
        for k in range(3):np.add.at(t,f[:,k],n)
        return unit(t)
    n=unit(read(g,a['NORMAL'])+(N(Q)-N(P))[idx])
    write_dense(g,a['NORMAL'],n.astype('f4'));write_dense(g,a['POSITION'],(Q*.001).astype('f4'))

def studs(g):
    vs,ns,fs,colors=[],[],[],[]
    # The lobe's lateral surface turns toward the front, near the jaw line.
    for sign,origin in [(-1,[-71.66,1458.5,-11.7]),(1,[74.91,1458.6,-11.9])]:
        origin=np.array(origin)
        normal=unit(np.array([.754*sign,-.095,.648]))
        along=unit(np.cross([0.,1.,0.],normal))
        up=np.cross(normal,along)
        turn=np.stack([along,up,normal])
        def put(P,N,F,C):
            fs.append(F+sum(len(q) for q in vs))
            vs.append(P@turn+origin);ns.append(N@turn)
            colors.append(C)
        # Pearl on a recessed warm-metal bezel.
        t,p=np.meshgrid(np.linspace(0,np.pi,21)[1:-1],np.arange(32)*(2*np.pi/32),indexing='ij')
        N=np.stack([np.sin(t)*np.cos(p),np.sin(t)*np.sin(p),np.cos(t)],axis=-1).reshape(-1,3)
        N=np.vstack([N,[0,0,1],[0,0,-1]])
        j=np.arange(t.size).reshape(t.shape);k=np.roll(j,-1,axis=1)
        F=np.vstack([np.stack([j[:-1],j[1:],k[:-1]],-1).reshape(-1,3),np.stack([j[1:],k[1:],k[:-1]],-1).reshape(-1,3),np.stack([np.full(32,len(N)-2),j[0],k[0]],-1),np.stack([np.full(32,len(N)-1),k[-1],j[-1]],-1)])
        P=N*2.96+[0,0,1.78]
        A=N@turn
        L=np.maximum(A@unit(np.array([-.23,.57,.88])),0)
        S=np.maximum(A@unit(np.array([.37*sign,.43,.82])),0)
        hi=np.maximum(A@unit(np.array([.81*sign,.47,.354])),0)
        C=(.36+.32*L+.22*L**6+.38*S**26+.52*hi**30+.10*np.exp(-((A[:,1]+.55)/.18)**2))[:,None]*[.934,.96,1.]
        C*=ramp(-1.,.32,N[:,2])[:,None]*.68+.32
        put(P,N,F,C)
        p,a=np.meshgrid(np.arange(32)*(2*np.pi/32),np.arange(10)*(2*np.pi/10))
        rim=np.stack([np.cos(p)*np.cos(a),np.sin(p)*np.cos(a),np.sin(a)],-1).reshape(-1,3)
        ring=np.stack([np.cos(p)*2.71,np.sin(p)*2.71,np.full(p.shape,.74)],-1).reshape(-1,3)+rim*.54
        b=np.arange(p.size).reshape(p.shape);d=np.roll(b,-1,axis=1);e=np.roll(b,-1,axis=0);h=np.roll(e,-1,axis=1)
        F=np.vstack([np.stack([b,d,e],-1).reshape(-1,3),np.stack([e,d,h],-1).reshape(-1,3)])
        C=(.27+.50*np.maximum((rim@turn)[:,1],0)+.24*np.cos(12*rim[:,2])**4)[:,None]*[1,.58,.31]
        put(ring,rim,F,C)
    P=np.vstack(vs);n=np.vstack(ns);C=np.vstack(colors)
    uv=np.tile([141.5,877.5],(len(P),1))/4096
    obj=add(g,P,uv,n,np.vstack(fs),1)
    color(g,obj,C)
