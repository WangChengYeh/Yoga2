"""Luna Iris speech overlay. All original geometry and expressions remain intact.
Re-use the existing lip atlas, bright dental region and head binding. Units mm.
"""
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from glb_edit import Glb
from lip_patch import target

def grid_depth(g, closed, opened):
    """Orthographic front envelope in local head coordinates at 0.25 mm."""
    Z = np.full((241,341), -100.)
    for i in (1,4,5,15):
        q = g.j['meshes'][0]['primitives'][i]
        pos = (g.acc(q['attributes']['POSITION']).astype(float) + closed*target(g,q,1) + opened*target(g,q,0))*1000
        pos[:,:2] = (pos[:,:2] - [-40.,1390.])*4
        t = pos[g.acc(q['indices']).reshape(-1,3)]
        ok=(t[:,:,0].max(1)>=0)&(t[:,:,1].max(1)>=0)&(t[:,:,0].min(1)<340)&(t[:,:,1].min(1)<240)&(t[:,:,2].max(1)>40)
        for a,b,c in t[ok]:
            d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
            if abs(d) < 1e-6 or (i in (1,15) and d<0): continue
            x0,y0 = np.maximum(np.floor(np.minimum(np.minimum(a,b),c)[:2]).astype(int),0)
            x1,y1 = np.minimum(np.ceil(np.maximum(np.maximum(a,b),c)[:2]).astype(int)+1,[341,241])
            y,x = np.ogrid[y0:y1,x0:x1]
            u=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/d
            v=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/d
            patch=Z[y0:y1,x0:x1]
            np.maximum(patch, a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]), out=patch, where=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1.000001))
    return Z

def speech(g):
    parts=g.j['meshes'][0]['primitives']
    assert len(parts)==16 and g.j['materials'][parts[-1]['material']]['name']=='LipPatch'
    # Match the left and right smile corners on the shipped closed-mouth atlas.
    patch=parts[-1]; vox=g.acc(patch['attributes']['POSITION']).astype(float)+target(g,patch,1)
    data=(vox*1000).reshape(29,85,3)
    n=101
    xx=np.linspace(-37.5,37.5,n)
    u=np.array([0,70,103,125,155,180,210,259,300,345,390,429,452,480,509,545,594,630,657,691,725,755,841])
    v=np.array([40,40,44,47,58,68,75,78,78,82,89,92,92,89,83,79,77,72,63,49,44,43,43])
    y0=PchipInterpolator(u,v)(420+10*xx)/10
    def sample(d,x,y):return nd.map_coordinates(d,[y,42+x],order=1,mode='nearest')
    def gather(y):
        return np.stack([sample(data[:,:,j],xx,y) for j in range(3)],axis=-1)
    xyz0=gather(y0)
    def fade(z):return np.clip(z,0.,1.)**2*(3-2*np.clip(z,0.,1.))
    # Analytic aperture, fixed commissures, upper enamel does not follow the jaw.
    x=xyz0[:,0]; s=xx/29.8
    lift=np.clip(1-s*s,0,1)**1.3
    d=grid_depth(g,0,0); dc=grid_depth(g,1,0); do=grid_depth(g,0,1)
    def envelope(depth,x,y):
        return nd.map_coordinates(depth,[(y-1390)*4,(x+40)*4],order=1,mode='nearest')
    def positions(cl,op,d):
        upper=xyz0[:,1]+(1-cl)*(.28+.72*np.exp(-(xx/7)**2))*lift
        lower=xyz0[:,1]-((1-cl)*8.4+op*3.65)*lift
        # carry the lower band to the existing chin
        up=np.linspace(0,1,11)[:,None];dn=np.linspace(0,1,19)[:,None]
        U=y0*up; D=y0+(28-y0)*dn
        Y=np.vstack([U,D])
        P=np.stack([gather(y) for y in Y])
        yo=np.r_[(upper-xyz0[:,1])*up,(lower-xyz0[:,1])*(1+.25*dn)+(-3.2*(1-cl)-1.05*op)*dn**2*fade((34-np.abs(xx))/9)+(2.8*(1-cl)-.05*op)*dn**3*np.exp(-(xx/9)**2)]
        X=P[:,:,0]; Yg=P[:,:,1]+yo
        fadeX=fade((37.5-np.abs(xx))/4)
        fadeY=np.r_[fade(up/.37),fade((1-dn)/.11)]
        clearance=fadeX*fadeY
        E=envelope(d,X,Yg)
        Z=nd.gaussian_filter(E,(1.4,1.8))
        Z=np.maximum(Z,E-.25)+(.8-1.75*(1-clearance))
        # Smooth z run at the seam. Avoid carrying the deep ledge of a teeth card.
        ceil=nd.gaussian_filter1d(nd.maximum_filter1d(E[8:12].max(axis=0),size=3),1.3)+1.04
        ceil=np.maximum(ceil,Z[10])
        apex=nd.gaussian_filter1d(nd.maximum_filter1d(np.max([envelope(d, x, xyz0[:,1]+dy) for dy in np.arange(-2.5,2.6,.35)],axis=0),size=3),1.1)
        ceil=np.maximum(ceil,apex+1.65*lift)
        ceil=Z[10]+fade((36-np.abs(xx))/5)*(ceil-Z[10])
        for k in range(6):
            Z[10-k]=np.maximum(Z[10-k],ceil-.055*k*k-.06*k)
        ceil=ceil-(1-cl)*lift*3.8 - op*lift*1.6
        for k in range(11):
            Z[10+k]=np.maximum(Z[10+k],ceil-.58*k-.08*k*k)
        Z=nd.gaussian_filter(Z,(.60,.7))
        Z[10]+= .35*lift
        if cl: Z[11]=Z[10]
        P=np.stack([X,Yg,Z],axis=-1)
        Y[11:]+=1.3*np.sin(np.pi*dn)**2*lift
        return P,np.stack([(24.5+(xx+42)*10)+np.zeros_like(Y),24.5+10*Y],axis=-1)/4096
    mats={}
    def put(mat, P, T):
        nr,nc=P[0].shape[:2]
        i=np.arange(nr*nc).reshape(nr,nc)[:-1,:-1].ravel()
        f=np.vstack([np.column_stack((i,i+nc,i+1)),np.column_stack((i+1,i+nc,i+nc+1))])
        mats.setdefault(mat,[]).append(([a.reshape(-1,3) for a in P],T.reshape(-1,2),f))
    allP=[]
    for cl,op,D in ((0,0,d),(0,1,do),(1,0,dc)):
        p,uv=positions(cl,op,D)
        allP.append(p)
    put(1,[p[:11] for p in allP], uv[:11])
    put(1,[p[11:] for p in allP], uv[11:])
    # An inner lining and dental ribbon share the lip boundary.
    t=np.linspace(0,1,12)[:,None]
    cavity=[]
    for ix,p in enumerate(allP):
        a,b=p[10],p[11]
        spline=a[None,:,:]+(b-a)[None,:,:]*t[:,:,None]
        if ix!=2: spline[:,:,2]-=np.sin(t*np.pi)*.62*fade((30-np.abs(xx))/4)
        cavity.append(spline)
    # Dark inner surface samples the part of the Head atlas already devoted to the oral cavity.
    inside = np.flatnonzero(lift > 0)
    shadow=np.broadcast_to([2815.5/4096,2944.5/4096],(len(t),len(inside),2)).copy()
    shadow[:,:,0]+=(np.sin(np.pi*t)*3-np.cos(xx[inside]*.12)*2)/4096
    shadow[:,:,1]+=(t*6-9+np.sin(xx[inside]*.15))/4096
    put(1,[c[:,inside] for c in cavity],shadow)
    dental=[]
    i0,i1=16,85
    scallop=sum(.052*np.exp(-((np.abs(xx)-gutter)/.60)**2) for gutter in [0,8.7,15.5,21.3])
    for ix,p in enumerate(allP):
        a,b=p[10],p[11]
        z=a[None,:,:]+(b-a)[None,:,:]*t[:,:,None]*((.895 if ix!=1 else .648)-0.096*np.exp(-(xx/8)**2)-scallop)[None,:,None]
        if ix!=2: z[:,:,2]+=.035-np.sin(t*np.pi)*.27
        else: z[:,:,2]-=.016
        dental.append(z[:,i0:i1])
    ab=np.abs(xx[i0:i1])
    v=261.5-ab*8.25
    lo=np.interp(v,[45,65,82,91,100,109,115,123,138,148,156,164,173,189,204,220,230,245,260,270],[64,80,83,83,83,83,74,74,75,78,79,74,72,66,64,56,54,48,45,44])
    hi=np.interp(v,[45,65,82,91,100,109,115,123,138,148,156,164,173,189,204,220,230,245,260,270],[87,91,98,100,100,99,103,104,106,104,102,103,107,107,94,100,100,98,91,85])
    # Stay inside the original alpha cut along the two rear molars.
    lo+=11*np.exp(-((v-113.)/5.5)**2)+3*np.exp(-((v-146)/9)**2)
    uvT=np.stack([(hi-1)*(1-t)+(lo+1.65)*t,v+0*t],axis=-1)/[290,388]
    put(7,dental,uvT)
    def acc(a,dtype='VEC3',ct=5126,bounds=False,targ=None):
        idx=len(g.views)
        view={'buffer':0}
        if targ is not None:view['target']=targ
        g.views.append(a.astype({5121:'u1',5123:'<u2',5126:'<f4'}[ct]).tobytes());g.j['bufferViews'].append(view)
        obj={'bufferView':idx,'type':dtype,'componentType':ct,'count':len(a)}
        if bounds:obj.update(min=a.astype('f4').min(axis=0).tolist(),max=a.astype('f4').max(axis=0).tolist())
        g.j['accessors'].append(obj)
        return len(g.j['accessors'])-1
    for mat,pieces in mats.items():
        P,Q,R=[np.vstack([a[k] for a,b,c in pieces])*.001 for k in range(3)]
        uv=np.vstack([b for a,b,c in pieces])
        offset=np.cumsum([0]+[len(a[0]) for a,b,c in pieces])
        f=np.vstack([c+offset[i] for i,(a,b,c) in enumerate(pieces)])
        M=np.stack([.012*(P[:,0]*1000-3),np.full(len(P),-.15),np.ones(len(P))],axis=-1)
        M/=np.linalg.norm(M,axis=1)[:,None]
        J,W=[np.tile(g.acc(patch['attributes'][k])[0],(len(P),1)) for k in ('JOINTS_0','WEIGHTS_0')]
        obj={'material':mat,'attributes':{'POSITION':acc(P,bounds=True,targ=34962),'NORMAL':acc(M,targ=34962),'TEXCOORD_0':acc(uv,'VEC2',targ=34962),'JOINTS_0':acc(J,'VEC4',5121,targ=34962),'WEIGHTS_0':acc(W,'VEC4',targ=34962)},'indices':acc(f.ravel(),'SCALAR',5123,targ=34963),'targets':[{'POSITION':acc(Q-P,bounds=True)},{'POSITION':acc(R-P,bounds=True)}]}
        if mat==7:
            # Additional shade in the oral corners and at the upper-lip contact.
            strength=(.995-.51*np.exp(-t*12)-.18*np.exp(-(1-t)*13))*(1-.68*(ab/25.5)**3)
            rgb=np.minimum(1,strength[:,:,None]*np.array([1.,1.,1.045])).reshape(-1,3)
            obj['attributes']['COLOR_0']=acc(rgb,targ=34962)
        else:
            # Ambient occlusion increases towards the corners and under the upper row.
            rgb=np.ones((len(P),3))
            glow=(.50+.48*t)*(.96-.50*np.abs(s[inside])**1.4)
            rgb[-glow.size:] = glow.reshape(-1,1)*np.array([1.,.86,.92])
            obj['attributes']['COLOR_0']=acc(rgb,targ=34962)
        parts.insert(-1,obj)
    return g
if __name__=='__main__':
 import sys
 speech(Glb(sys.argv[1])).save(sys.argv[2])
