"""Re-sculpt the vermilion, lip seam, cavity and surrounding skin in the three rig-space head poses."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from weld_seam import read,write_dense,write_sparse

def S(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def B(x):
    return np.exp(-x*x)
def warp(P,c,o):
    x,y,z=P.T
    t=x-2.95
    u=abs(t)
    f=S(40,74,z)*S(1400,1422,y)*S(1453,1440,y)*S(55,34,u)
    # Shorten the mouth, allow it to widen on a real smile.
    dx=-(.084+.052*c+.036*S(6,27,u))*t*S(51,29,u)
    dy=-(1.3*c+.46*(1-c))*S(8,28,u)*B((u-29)/19)
    dy-=.55*B((u-15.5)/5.6)*B((y-1433)/4.4)
    dy+=.36*B((u-5.4)/3.5)*B((y-1433)/4.3)
    # A slight dip at the philtral groove.
    dip=.85*B((u-6.5)/4.7)-.53*B(u/3.6)
    dy+=dip*B((y-1437.7)/3.45)
    dy+=.18*np.tanh(t/9)*B((u-23)/9)
    dz=.72*B((u-25)/12)
    return P+f[:,None]*np.column_stack((dx,dy,dz))

def form(g):
    ps=g.j['meshes'][0]['primitives']
    for i in [0,1,4,5,6,7,8,9,15,20]:
        p=ps[i]
        ix=[p['attributes']['POSITION']]+[t['POSITION'] for t in p['targets']]
        a,op,cl=[read(g,k).astype(float)*1000 for k in ix]
        base=[]
        for src,c,o in [(a,0,0),(a+op,0,1),(a+cl,1,0)]:
            R=warp(src,c,o)
            x,y,z=R.T
            u=abs(x-2.95)
            # Recess the backing sheets behind the lip and oral cavity.
            yi=1431.8+2.3*(u/24)**2
            m=S(12,4,yi-y)*S(6,2,y-yi)*S(31,22,u)*S(48,73,z)
            if i in [4,5,6,20,1,0]:
                R[:,2]-=m*(1.7 if c else 3.7)
            if i in [4,5,6]:
                R[:,2]-=5.5
                R[:,0]=2.95+(R[:,0]-2.95)*.89
            if i in [7,8,9]:R[:,2]-=1.25
            if i==15:
                panel=R[:3030].reshape(30,101,3)
                x=np.linspace(-37.5,37.5,101)
                u=abs(x)
                lift=np.clip(1-(x/29.8)**2,0,1)**1.3
                shade=S(35,24,u)
                up=np.linspace(0,1,11)[:,None]
                dn=np.linspace(0,1,19)[:,None]
                hi,lo=panel[10],panel[11]
                seam=1431.8+.65*B((u-7.2)/5.9)+.29*S(5,10,u)+.18*np.tanh(x/8)+(1.76+1.02*(1-c))*S(10,29,u)+1.34*S(20,32,u)
                seam+= (1.03-.08*B(u/3.6)-.41*B((u-7)/5))*(1-c)*lift
                gap=(7.57*(1-c)+3.08*o)*np.clip(1-(x/29.8)**2,0,1)**1.21
                panel[:11,:,1]+=shade*up*(seam-hi[:,1])
                panel[11:,:,1]+=shade*(1-S(.11,.89,dn))*(seam-gap-lo[:,1])
                # Upper tubercle and paired lateral volumes roll back towards a recessed inner rim.
                W=S(30,12,u)
                z0=panel[0,:,2]
                lip=91.28+.42*c-.0051*x*x - .75*(1-c) - .16*o
                lip+=.23*B(u/4)
                outer=(z0[None,:]*(1-up)+lip*up)
                upper=outer+W*(1.04*B((up-.57)/.404)-.55*up**7+.32*B((u-7)/5)*B((up-.55)/.29))
                panel[:11,:,2]+=(upper-panel[:11,:,2])*(W*S(-.09,.38,up))
                depth=panel[10,:,2]-(1-c)*lift*(2.24+.55*o)
                bulge=depth+(1.06+.47*(1-c)) * np.sin(np.pi*S(-.02,.44,dn)) - .36*S(0,.30,dn)
                bulge+=.72*(1-c)*S(.02,.16,dn)
                panel[11:,:,2]+=(bulge-panel[11:,:,2])*(1-S(.19,.48,dn))*W
                # Keep a continuous envelope above the original moving lower-lip surface.
                panel[11:,:,2]+=(1-c)*(.76+.15*o)*B((dn-.44)/.123)*B(u/14)
                panel[:11,:,2]+=.31*B((up-.285)/.23)*S(27,14,u)
                if c: panel[11]=hi
                # Hide the opening at the corners even with the jaw open.
                else:panel[11]+=(hi-lo)*S(26,29.25,u)[:,None]
                for section in (panel[:11],panel[11:]):
                    section[:,:,2]+=S(36,29,u)*(gaussian_filter1d(section[:,:,2],1.28,axis=1)-section[:,:,2])
                if c: panel[11]=panel[10]
                # Replace the dark aperture, avoiding a flat black stripe below the incisors.
                t=np.linspace(0,1,12)[:,None,None]
                cavity=R[3030:].reshape(12,79,3)
                cavity[:]=hi[11:90]*(1-t)+lo[11:90]*t
                cavity[:,:,2]-=(1-c)*np.sin(t[:,:,0]*np.pi)**.66*2.7*S(29.6,20,u[11:90])
            base.append(R)
        a,b,d=base
        for j,V in zip(ix,[a,b-a,d-a]):
            put=write_sparse if 'sparse' in g.j['accessors'][j] else write_dense
            put(g,j,(V*.001).astype('f4'))
    p=ps[15]
    k=p['attributes']['COLOR_0']
    C=read(g,k)
    outer=C[:3030].reshape(30,101,-1)
    x=np.linspace(-37.5,37.5,101)
    u=abs(x)
    t=np.linspace(0,1,11)[:,None]
    lip=S(32,17,u)*S(.07,.64,t)
    outer[:11,:,:3]*=1-np.stack((lip*.028,lip*.088,lip*.056),axis=-1)
    rim=S(.76,1,t)*S(29,18,u)
    outer[:11,:,:3]*=1-np.stack((rim*.095,rim*.22,rim*.14),axis=-1)
    t=np.linspace(0,1,19)[:,None]
    under=B((t-.51)/.145)*S(26,7,u)
    outer[11:,:,:3]*=1-np.stack((under*.025,under*.055,under*.045),axis=-1)
    t=np.linspace(0,1,12)[:,None]
    panel=C[3030:].reshape(12,79,-1)
    glow=B((t-.86)/.19)*B(x[11:90]/15)
    panel[:,:,:3]+=(1-panel[:,:,:3])*glow[:,:,None]
    # Deepened tint at the inner rims, clearer upper lip edge and a muted outer gradient.
    t=np.linspace(0,1,19)[:,None]
    bloom=B(t/.285)*S(31,21,u)
    outer[11:,:,:3]*=1-np.stack((bloom*.027,bloom*.173,bloom*.141),axis=-1)
    rim=B(t/.085)*S(31,19,u)
    outer[11:,:,:3]*=1-np.stack((rim*.082,rim*.179,rim*.09),axis=-1)
    t=np.linspace(0,1,11)[:,None]
    B0=B((t-.75)/.475)*S(31,21,u)
    outer[:11,:,:3]*=1-np.stack((B0*.01,B0*.138,B0*.117),axis=-1)
    write_dense(g,k,C)
    return g
