# per-texel 3D position for a primitive: rasterise its triangles in UV space
import numpy as np
def uv_positions(P,UV,I,size,select=None):
    H=W=size; pos=np.full((H,W,3),np.nan,np.float32)
    U=UV[:,0]*W; V=UV[:,1]*H
    tris=I if select is None else I[select]
    for t in tris:
        x=U[t]; y=V[t]
        x0=max(int(np.floor(x.min())),0); x1=min(int(np.ceil(x.max())),W-1); y0=max(int(np.floor(y.min())),0); y1=min(int(np.ceil(y.max())),H-1)
        if x0>x1 or y0>y1: continue
        den=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(den)<1e-12: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        w0=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/den; w1=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/den; w2=1-w0-w1
        ins=(w0>=-0.02)&(w1>=-0.02)&(w2>=-0.02)
        if not ins.any(): continue
        p=w0[...,None]*P[t[0]]+w1[...,None]*P[t[1]]+w2[...,None]*P[t[2]]
        sub=pos[y0:y1+1,x0:x1+1]; sub[ins]=p[ins]
    return pos
