"""Fit the maid sheet (1280 x 960) in the original model's portrait units."""
import sys
from hashlib import sha256
from scipy.interpolate import CubicSpline
from model import Model, portrait, world, normals, np, Path, unit
from finish import smooth

def hair(p):
    x,y,z=p.T.copy()
    # Back view: crown 201, tips 610, sole 755. Part around the knot.
    f=smooth((y-428)/292)
    middle=np.exp(-(x/146)**2)
    p[:,0]*=1+.125*np.sin(f*np.pi)+.166*f
    p[:,1]+=185*f-171*middle*f+14*f*np.sin(x/26)**2
    # The outer curls sweep back then return under the foam-blue ends.
    p[:,2]-=smooth((y-417)/185)*(14+173*smooth((-z-82)/126)+19*np.sin((y-462)/45))
    p[:,2]+=53*middle*f

def shape(m):
    for name,a in m.arr.items():
        p=portrait(a['POSITION'])
        if name=='back':
            ids=np.r_[5965:7083,7579:8391,11009:len(p)]
        elif name=='front':
            ids=np.r_[18625:18845,21069:21289]
        else: ids=[]
        if len(ids):
            locks=portrait(a['POSITION'][ids])
            hair(locks)
            if name=='back':
                # Distribute the bend across the full mantle, keeping the
                # original neck tangent instead of a kink just below the cap.
                sel=(ids<6271)|(ids>=11009)
                base=p[ids[sel]].reshape(41,68,3)
                row=np.arange(41)[:,None]
                w=smooth((row-6)/31)
                x,y,z=base.transpose(2,0,1)
                center=np.exp(-(x/152)**2)
                crest=0.5-0.5*np.cos(2*np.pi*np.arange(68)/68)
                cape=base.copy()
                cape[:,:,2]-=w*(55+140*crest-62*center)
                cape[:,:,1]+=w*(204-242*center+11*np.cos(x/22))
                cape[:,:,0]*=1+.22*w
                locks[sel]=cape.reshape(-1,3)
                for j,start in enumerate((6271,6491,6711,7579,7799,8019)):
                    mask=(ids>=start)&(ids<start+220)
                    ring=portrait(a['POSITION'][start:start+220]).reshape(22,10,3)

                    i=j%3
                    sign=1 if j<3 else -1
                    u=np.arange(22)
                    # A rounded lock: swell below the shoulder and narrow to a hook.
                    key=np.array([[0,129,317,63,20],[3,151,435,139,35],
                         [6,167,533,135,45],[9,205,626,190,51],
                         [12,218,707,218,57],[15,183,786,204,51],
                         [18,212,879,170,32],[20,263,890,186,14],[21,281,850,200,1]])
                    xx,yy,zz,r=CubicSpline(key[:,0],key[:,1:])(u).T
                    f=smooth((u-3)/9)
                    axis=np.column_stack([sign*(xx+i*(11+34*f)),yy-i*12*f,-zz-i*(24+53*f)])
                    tangent=unit(np.gradient(axis,axis=0))
                    across=unit(np.cross(tangent,[0,0,1]))
                    depth=unit(np.cross(across,tangent))
                    # Use the original angular seam for continuous UVs.

                    angle=np.arange(10)[None,:]*np.pi/5
                    tube=axis[:,None,:]+r[:,None,None]*(across[:,None,:]*np.cos(angle)[:,:,None]+depth[:,None,:]*np.sin(angle)[:,:,None])
                    uv=a['TEXCOORD_0'][start:start+220].reshape(22,10,2)
                    # Trace the blue streaks farther down the same painted atlas.
                    width=np.interp(u,[0,5,10,14,18,21],[113,117,141,179,216,232])+i*15
                    tex=np.stack((627-sign*(width[:,None]+.5*sign*(tube[:,:,0]-axis[:,0,None])),
                        np.broadcast_to(np.interp(u,[0,6,12,16,21],[280,455,537,607,680])[:,None],(22,10))),axis=2)
                    uv+=(tex/1254-uv)*smooth((u-3)/7)[:,None,None]
                    locks[mask]=(ring+(tube-ring)*smooth((u-3)/5)[:,None,None]).reshape(-1,3)
            # Twist the fine outside curls out toward the rear profile.
            if name=='back':
                mask=((ids>=6931)&(ids<7083))|((ids>=8239)&(ids<8391))
                locks[mask,2]-=smooth((locks[mask,1]-476)/200)*147
            else:
                factor=smooth((locks[:,1]-470)/320)
                locks[:,2]+=factor*66
                locks[:,1]-=factor*47
            p[ids]=locks
        a['POSITION'][:]=world(p)
        normals(a,0,len(p))

def whale(m):
    # Sash, lower arc and upturn. Cross sections normal to the 3D tangent.
    knots=np.array([[0,0,683,-146,23,19],[3,0,805,-221,48,40],
        [6,26,937,-294,69,60],[9,88,1028,-344,74,64],
        [11,150,1047,-408,65,56],[14,217,1010,-453,47,38],
        [17,249,949,-468,33,31],[19,249,935,-466,21,18],[21,248,926,-462,6,5]])
    spine=CubicSpline(knots[:,0],knots[:,1:])(np.arange(22))
    c=spine[:,:3]
    tangent=unit(np.gradient(c,axis=0))
    across=unit(np.cross(tangent,[.68,0,1]))
    depth=unit(np.cross(across,tangent))
    def tube(name,start,n,rows,offset,r,s):
        t=np.arange(n)*2*np.pi/n
        p=offset[:,None,:]+(across[rows]*r[:,None])[:,None,:]*np.cos(t)[None,:,None]
        p+=(depth[rows]*s[:,None])[:,None,:]*np.sin(t)[None,:,None]
        a=m.arr[name]
        a['POSITION'][start:]=world(p.reshape(-1,3))
        normals(a,start,len(a['POSITION']))
    tube('blue',0,14,slice(None),c,spine[:,3],spine[:,4])
    rows=slice(5,18)
    tube('rim',2411,11,rows,c[rows]-across[rows]*spine[rows,3:4]*.81,spine[rows,3]*.23,spine[rows,4]*.52)
    a=m.arr['front']
    p=portrait(a['POSITION'][33667:])
    for i,sign in enumerate((-1,1)):
        fin=p[i*169:(i+1)*169].reshape(13,13,3)
        u=np.linspace(0,1,13)
        axis=np.column_stack([248+sign*(np.sin(u*1.55)*46+u**4*12),966-112*u-42*u*u,-461+sign*(np.sin(u*1.55)*58+u**4*14)])
        v=unit(np.gradient(axis,axis=0))
        side=unit(np.cross(v,[-1,0,1]))
        normal=unit(np.cross(side,v))
        radius=np.array([20,28,38,46,51,51,49,45,39,32,23,13,2])
        angle=np.arange(13)*np.pi*2/13
        fin[:]=axis[:,None,:]+radius[:,None,None]*(np.cos(angle)[None,:,None]*side[:,None,:]+.49*np.sin(angle)[None,:,None]*normal[:,None,:])

    a['POSITION'][33667:]=world(p)
    normals(a,33667,len(a['POSITION']))

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='5bb4f87b6882d1b21d16bc17e2a12b48116140df12a0188bf0de60860168a012'
    m=Model(src)
    shape(m)
    whale(m)
    m.g['nodes'][m.g['skins'][0]['joints'][0]].setdefault('extras',{})['centerOnHips']=True
    m.save(dst)
