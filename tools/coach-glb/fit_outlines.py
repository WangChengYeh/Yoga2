"""One smooth change of the coach's chin and jaw, fitted to two pictures of her at once (45 degrees and the side).

    node tools/coach-glb/render_views.mjs luna.glb views [--smile]
    python3 tools/coach-glb/fit_outlines.py luna.glb views --pic45 45.png --pic90 side.png --out face.json [--smile]
    python3 tools/coach-glb/glb_edit.py luna.glb new.glb --shape-field face.json

luna.glb: the build BEFORE this change (a fit started from an already changed one fits only the rest). --smile in both, or in neither:
as she is in the pictures. Each picture is laid on hers, and its angle found, by compare_views.py, which measures the result too.
The change goes up, down, forward and back only, so the front view keeps its width; it may not move the cheeks or bend the skin
(a hollow shows only under a light from the side: render_views.mjs draws that too)."""
import sys, os, json, argparse, numpy as np, cv2
import glb_edit as E
from compare_views import VIEWS, ZONES, OFF, against
from luna_mouth import points
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('views', help='render_views.mjs of luna.glb')
for n in ('--pic45', '--pic90', '--out'): ap.add_argument(n, required=True)
ap.add_argument('--sigma', type=float, default=.016, help='how far each centre reaches, m'); ap.add_argument('--ridge', type=float, default=.05)
ap.add_argument('--top', type=float, default=1.44, help='nothing above this height moves, m'); ap.add_argument('--bend', type=float, default=1, help='how strongly bending the skin is held back')
ap.add_argument('--smile', action='store_true', help='the pictures smile, and views was drawn with --smile')
O = ap.parse_args(); OUT = O.out; SIG, LAM = O.sigma, O.ridge
g=E.Glb(O.glb)
pr=E.jaw_surfaces(g)                                        # the same skin glb_edit.py --shape-field moves, in the mouth of the pictures
MOUTH=(0,0) if O.smile else (0,1)
Ps=[points(g,p,MOUTH) if len(pr)>2 else g.acc(p['attributes']['POSITION']).astype(float) for p in pr]; Is=[g.acc(p['indices']).astype(int).reshape(-1,3) for p in pr]
P0=np.vstack(Ps); I0=np.vstack([i+at for i,at in zip(Is,np.cumsum([0]+[len(p) for p in Ps]))]); keep=(P0[:,1]>1.3)&(P0[:,1]<1.6)&(np.abs(P0[:,0])<.12)
I0=I0[keep[I0].all(1)]
proj=lambda X,r: np.c_[450+3000*(X@r),600-3000*(X[:,1]-1.55)]
def outline(X,r):
    q=proj(X,r); m=np.zeros((2400,1800),np.uint8)
    for t in np.array_split(np.round(q[I0]*2*16).astype(np.int32),max(1,len(I0)//2000)):
        for tri in t: cv2.fillConvexPoly(m,tri,1,shift=4)
    c=max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0,:].astype(float)/2
    c=gaussian_filter1d(c,5,axis=0,mode='wrap'); t=np.gradient(c,axis=0); n=np.c_[t[:,1],-t[:,0]]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    if np.sum(n*(c-c.mean(0)))<0: n=-n
    return c,n
# the pictures' outlines in our picture's pixels, and the angle each is seen from
def target(view, path):
    pic = cv2.imread(path); assert pic is not None, path
    got, _, _, q = against(view, pic, {d: cv2.imread(os.path.join(O.views, n + '.png')) for d, n in VIEWS[view].items()})
    print(f"{path}: seen from {got['degrees']} degrees, {got['larger']} times its size, turned {got['turn']} degrees"); return q - OFF, np.radians(got['degrees'])
(T45, A45), (T90, A90) = target('45', O.pic45), target('side', O.pic90)
VIEW={k:np.array([np.cos(a),0,np.sin(a)]) for k,a in (('45',A45),('side',A90))}   # what the picture's right is; the camera's height is 1.55
TG={'45':T45,'side':T90}; tree={k:cKDTree(v) for k,v in TG.items()}
CH=O.top; YR=600-3000*(CH-1.55)
# only what compare_views.py measures: how she holds her head moves the neck in a picture
def SEL(k,c):
    under=ZONES[k]['under the chin']; low=c[:,1]>=under[0]
    return (c[:,1]>max(YR+20,1018 if k=='side' else 0))&(c[:,1]<under[1])&(c[:,0]>np.where(low,under[2],600))
def gap(X,k):
    c,n=outline(X,VIEW[k]); s=SEL(k,c); c,n=c[s][::4],n[s][::4]; d,i=tree[k].query(c); v=TG[k][i]-c; return c,n,(v*n).sum(1),d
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
