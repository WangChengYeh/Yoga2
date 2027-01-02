"""Re-loft only the long locks of #3061. Keep head, rig and garment buffers."""
from hashlib import sha256
import sys
from scipy.interpolate import CubicSpline
from model import Model, Path, np, portrait, world, normals, unit
from finish import smooth

def drape(m):
    a=m.arr['back']
    ids=np.r_[5965:6271,11009:13491]
    p=portrait(a['POSITION'][ids]).reshape(41,68,3)
    row=np.arange(41)[:,None]
    crest=.5-.5*np.cos(2*np.pi*np.arange(68)/68)
    middle=np.exp(-(p[:,:,0]/165)**2)
    p[:,:,2]+=smooth((row-6)/31)*(55+140*crest-62*middle)
    p[:,:,2]+=smooth((row-19)/21)*(95-94*middle)
    a['POSITION'][ids]=world(p.reshape(-1,3))
    normals(a,5965,6271)
    normals(a,11009,13491)
    # Centre, depth and radius along each wave, in portrait coordinates.
    paths=[
        [(151,435,-139,32),(178,537,-161,44),(190,636,-161,61),(178,733,-132,52),(194,829,-83,34),(246,918,19,1)],
        [(160,435,-164,32),(205,533,-185,46),(241,637,-183,65),(220,745,-150,56),(257,829,-83,33),(331,881,-47,1)],
        [(169,435,-184,34),(223,536,-191,54),(288,643,-188,61),(280,750,-187,55),(326,849,-136,30),(397,828,-106,1)],
        [(179,488,-124,36),(232,569,-106,43),(325,646,-118,51),(381.5,729,-125,48),(383.5,797,-87,30),(425,770,-14,1)],
        [(218,394,-65,9),(225,507,-107,15),(275,603,-132,28),(306,683,-118,27),(291,761,-92,20),(321,807,-67,1)]]
    for sign in (1,-1):
        base=6271 if sign==1 else 7579
        for i,start in enumerate([base,base+220,base+440,18625 if sign==1 else 21069,base+660]):
            a=m.arr['front' if i==3 else 'back']
            rows,n=(19,8) if i==4 else (22,10)
            s=slice(start,start+rows*n)
            orig=portrait(a['POSITION'][s]).reshape(rows,n,3)
            u=np.arange(rows)
            root=[3,3,3,2,2][i]
            t=(u-root)/(rows-1-root)
            axis=CubicSpline(np.arange(6)/5,paths[i])(t)
            axis[:,0]*=sign
            tangent=unit(np.gradient(axis[:,:3],axis=0))
            width=unit(np.cross(tangent,[0,0,1]))
            thick=unit(np.cross(width,tangent))
            angle=np.arange(n)*2*np.pi/n
            wave=width[:,None,:]*np.cos(angle)[None,:,None]+.61*thick[:,None,:]*np.sin(angle)[None,:,None]
            swept=axis[:,None,:3]+axis[:,None,3:]*wave
            blend=smooth((u-root+1)/4)[:,None,None]
            a['POSITION'][s]=world((orig+(swept-orig)*blend).reshape(-1,3))
            normals(a,start,s.stop)
            uv=a['TEXCOORD_0'][s].reshape(rows,n,2)
            v=np.clip(t,0,1)
            if i==3:
                x=256+15*v
                y=598+80*v
            else:
                x=155+18*v+1.2*i
                y=529+111*v**1.5
            ribbon=np.stack([627+(sign if i==3 else -sign)*(x[:,None]+(4 if i==3 else 8)*np.cos(angle)),np.broadcast_to(y[:,None],(rows,n))],axis=2)
            uv[:]=ribbon/1254

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='568cfe58e5d2654eef9e6d8f158ca5b23ed9ac5f1798d24740b747621ab8727d'
    m=Model(src)
    drape(m)
    m.save(dst)
