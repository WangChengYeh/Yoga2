"""One smooth change of the coach's chin and jaw, fitted to two pictures of her at once (45 degrees and the side).

    python tools/coach-glb/fit_outlines.py luna.glb --pic45 A.png --pic90 B.png --ours45 a.png --ours90 b.png --out face.json
    python tools/coach-glb/glb_edit.py luna.glb new.glb --shape-field face.json

luna.glb: the build BEFORE this change (a fit started from an already changed one fits only the rest).
ours45, ours90: that build's head drawn 900 x 1200 by an orthographic camera at 3000 pixels a metre, its middle 1.55 m up.
The pictures are laid on ours by the face above the mouth, which does not change. The change goes up, down, forward and
back only, so the front view keeps its width; it may not move the cheeks or bend the skin (a hollow shows only under a
light from the side: look at the result in viewer.html?lit=1 as well). Needs avatar_001's body3d package (facemesh)."""
import sys, os, json, argparse, numpy as np, cv2
import facemesh
import glb_edit as E
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
ap = argparse.ArgumentParser(); ap.add_argument('glb')
for n in ('--pic45', '--pic90', '--ours45', '--ours90', '--out'): ap.add_argument(n, required=True)
ap.add_argument('--sigma', type=float, default=.016, help='how far each centre reaches, m'); ap.add_argument('--ridge', type=float, default=.05)
ap.add_argument('--top', type=float, default=1.425, help='nothing above this height moves, m'); ap.add_argument('--bend', type=float, default=2, help='how strongly bending the skin is held back')
O = ap.parse_args(); G45, G90, OUT = O.pic45, O.pic90, O.out; SIG, LAM = O.sigma, O.ridge
S=8
def subcontour(path, box, warp=None):
    """smooth sub-pixel outline of the figure, in the picture's own pixels"""
    im=cv2.imread(path); x0,y0,x1,y1=box; c=im[y0:y1,x0:x1].astype(float)
    bg=np.median(im[5:60].reshape(-1,3),0); d=np.abs(c-bg).max(2)
    d=cv2.GaussianBlur(d,(0,0),.7); up=cv2.resize(d,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC)
    m=(up>22).astype(np.uint8); n,l,st,_=cv2.connectedComponentsWithStats(m); m=(l==1+np.argmax(st[1:,4])).astype(np.uint8)
    q=max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0,:].astype(float)
    q=gaussian_filter1d(q,6,axis=0,mode='wrap'); return (q+.5)/S-.5+[x0,y0]
def ours(path):
    im=cv2.imread(path).astype(float); bg=np.median(im[5:40].reshape(-1,3),0); m=(np.abs(im-bg).max(2)>14).astype(np.uint8)
    n,l,st,_=cv2.connectedComponentsWithStats(m); m=(l==1+np.argmax(st[1:,4])).astype(np.uint8)
    return max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0,:].astype(float)
A=ours(O.ours90); B=subcontour(G90,(400,190,660,450))
# the profile from the forehead to the upper lip, which is not being changed
a=A[(A[:,1]>560)&(A[:,1]<950)&(A[:,0]>600)]; 
nose_a=a[np.argmax(a[:,0])]; fb=B[(B[:,0]>590)&(B[:,1]<400)]; nose_b=fb[np.argmax(fb[:,0])]
print('nose ours',nose_a,'gpt',nose_b)
T=lambda p,q: np.c_[p[0]*(np.cos(p[1])*q[:,0]-np.sin(p[1])*q[:,1]),p[0]*(np.sin(p[1])*q[:,0]+np.cos(p[1])*q[:,1])]+p[2:]
best=None
for s0 in (3.5,3.9,4.3,4.7,5.1):
    p0=np.r_[s0,0,nose_a-s0*nose_b]
    f=lambda p: cKDTree(T(p,B)).query(a)[0]
    r=least_squares(f,p0,loss='soft_l1',f_scale=3,x_scale=[.05,.01,10,10])
    if best is None or r.cost<best.cost: best=r
    print(s0,r.x.round(3),round(r.cost,1))
p=best.x; print('mean gap px',np.abs(f(p)).mean())
g=E.Glb(O.glb)
pr=[E.prim(g,n) for n in ('Head','Body')]; Ps=[g.acc(p['attributes']['POSITION']).astype(float) for p in pr]; Is=[g.acc(p['indices']).astype(int).reshape(-1,3) for p in pr]
P0=np.vstack(Ps); I0=np.vstack([Is[0],Is[1]+len(Ps[0])]); keep=(P0[:,1]>1.3)&(P0[:,1]<1.6)&(np.abs(P0[:,0])<.12)
I0=I0[keep[I0].all(1)]
VIEW={'45':np.array([.70710678,0,.70710678]),'90':np.array([0,0,1.])}   # what the picture's right is; the camera's height is 1.55
proj=lambda X,r: np.c_[450+3000*(X@r),600-3000*(X[:,1]-1.55)]
def outline(X,r):
    q=proj(X,r); m=np.zeros((2400,1800),np.uint8)
    for t in np.array_split(np.round(q[I0]*2*16).astype(np.int32),max(1,len(I0)//2000)):
        for tri in t: cv2.fillConvexPoly(m,tri,1,shift=4)
    c=max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0,:].astype(float)/2
    c=gaussian_filter1d(c,5,axis=0,mode='wrap'); t=np.gradient(c,axis=0); n=np.c_[t[:,1],-t[:,0]]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    if np.sum(n*(c-c.mean(0)))<0: n=-n
    return c,n
# the targets in our picture's pixels
B=subcontour(G90,(400,190,660,450)); T90=np.c_[p[0]*(np.cos(p[1])*B[:,0]-np.sin(p[1])*B[:,1]),p[0]*(np.sin(p[1])*B[:,0]+np.cos(p[1])*B[:,1])]+p[2:]
b=cv2.imread(G45); bc=cv2.resize(b[190:500,420:700],None,fx=4,fy=4,interpolation=cv2.INTER_LANCZOS4); LB=np.asarray(facemesh.find(bc))[:,:2]*[bc.shape[1],bc.shape[0]]/4+[420,190]
R=cv2.imread(O.ours45); LA=np.asarray(facemesh.find(R))[:,:2]*[900,1200]; ix=[33,133,263,362,1,61,291]
M,_=cv2.estimateAffinePartial2D(LB[ix].astype(np.float32),LA[ix].astype(np.float32)); print('45 scale %.3f, 90 scale %.3f'%(np.linalg.norm(M[:,0]),p[0]))
B=subcontour(G45,(420,190,700,460)); T45=B@M[:,:2].T+M[:,2]
TG={'45':T45,'90':T90}; tree={k:cKDTree(v) for k,v in TG.items()}
CH=O.top; YR=600-3000*(CH-1.55)
SEL={'45':lambda c:(c[:,1]>YR+20)&(c[:,1]<1150)&(c[:,0]>530),'90':lambda c:(c[:,1]>1018)&(c[:,1]<1170)&(c[:,0]>490)}
def gap(X,k):
    c,n=outline(X,VIEW[k]); s=SEL[k](c); c,n=c[s][::4],n[s][::4]; d,i=tree[k].query(c); v=TG[k][i]-c; return c,n,(v*n).sum(1),d
gx=np.arange(0,.061,.010); gy=np.arange(1.345,1.446,.010); gz=np.arange(P0[keep,2].max()-.10,P0[keep,2].max()-.005,.010)
C=np.array(np.meshgrid(gx,gy,gz)).reshape(3,-1).T
skin=P0[keep]; C=C[cKDTree(skin).query(C)[0]<.008]; V=np.zeros((len(C),2)); print('centres',len(C))
def basis(X):
    A=np.c_[np.abs(X[:,0]),X[:,1],X[:,2]]; return sum(np.exp(-((A[:,None]-at[None])**2).sum(2)/(2*SIG**2)) for at in (C,C*[-1,1,1]))
zf=skin[:,2].max(); rng=np.random.default_rng(0)
still=skin[(skin[:,1]>CH)|(skin[:,1]<1.335)|((skin[:,1]>1.413)&(np.abs(skin[:,0])<.030)&(skin[:,2]>zf-.05))|(skin[:,2]<zf-.115)]; still=still[rng.choice(len(still),1500,replace=False)]; Bs=basis(still)
Bk=basis(skin); X=P0.copy()
face=np.where((skin[:,1]>1.385)&(skin[:,1]<1.47)&(skin[:,2]>zf-.09))[0]; pk=rng.choice(face,1200,replace=False); tr=cKDTree(skin[face]); _,nb=tr.query(skin[pk],k=400)
Bend=Bk[pk]-np.stack([Bk[face[n[200:]]].mean(0) for n in nb]); BW=O.bend
for it in range(9):
    X=P0.copy(); X[keep,1:]+=Bk@V
    rows=[];rhs=[]
    for k,r in VIEW.items():
        c,n,e,d=gap(X,k); q=proj(X[keep],r); dd,j=cKDTree(q).query(c,k=3); 
        ok=(np.abs(e)<45)&(dd[:,0]<12)
        print(it,k,'mean %.2f max %.1f px'%(np.abs(d[ok]).mean(),d[ok].max()),end='  ')
        bb=Bk[j].mean(1)[ok]; nn=n[ok]; w=1/np.sqrt(ok.sum())
        # picture x = 3000 r_z dz, picture y = -3000 dy
        rows.append(w*np.c_[-3000*nn[:,1:]*bb,3000*r[2]*nn[:,:1]*bb]); rhs.append(w*(e[ok]+np.r_[[0]]+(np.c_[-3000*nn[:,1:]*bb,3000*r[2]*nn[:,:1]*bb]@np.r_[V[:,0],V[:,1]])))
    print(); Z=np.zeros_like(Bs); ws=3000*.8/np.sqrt(len(Bs)); rows+= [ws*np.c_[Bs,Z],ws*np.c_[Z,Bs]]; rhs+=[np.zeros(2*len(Bs))]
    wb=3000*BW/np.sqrt(len(Bend)); Zb=np.zeros_like(Bend); rows+=[wb*np.c_[Bend,Zb],wb*np.c_[Zb,Bend]]; rhs+=[np.zeros(2*len(Bend))]
    rows.append(LAM*3000*np.eye(2*len(C))); rhs.append(np.zeros(2*len(C)))
    sol=np.linalg.lstsq(np.vstack(rows),np.concatenate(rhs),rcond=None)[0]; V=.4*V+.6*np.c_[sol[:len(C)],sol[len(C):]]
D=Bk@V; lipm=(skin[:,1]>1.413)&(skin[:,1]<1.45)&(np.abs(skin[:,0])<.030)&(skin[:,2]>zf-.05); print('lips max %.1f mm, upper face %.1f mm'%(1000*np.linalg.norm(D[lipm],axis=1).max(),1000*np.linalg.norm(D[skin[:,1]>1.455],axis=1).max())); print('largest move %.1f mm; lips/upper face %.2f mm'%(1000*np.linalg.norm(D,axis=1).max(),1000*np.linalg.norm(Bs@V,axis=1).max()))
json.dump({'sigma':SIG,'centres':C.round(4).tolist(),'move':V.round(6).tolist()},open(OUT,'w'))
o=[]
for k,r in VIEW.items():
    im=np.full((1200,900,3),255,np.uint8)
    for X_,col in ((P0,(170,170,170)),(X,(40,40,220))): cv2.polylines(im,[np.round(outline(X_,r)[0]*16).astype(np.int32)],True,col,2,cv2.LINE_AA,4)
    cv2.polylines(im,[np.round(TG[k]*16).astype(np.int32)],True,(230,120,0),2,cv2.LINE_AA,4); o.append(im[880:1200,440:780])
cv2.imwrite(OUT.replace('.json','.png'),cv2.resize(np.vstack(o),None,fx=1.5,fy=1.5))
