"""Local vertical displacement in mm from matched C9 front depth contours."""
import sys
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from compare_views import chin, read as image, sha
from luna_mouth import parts, points
from weld_seam import Glb, read, write_dense
from luna_willow.compact import save_compact

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def curve(view):
    edge=chin(image(str(view/'depth-0.png')))
    x=(edge[:,0]-450)/3
    y=1550-(edge[:,1]-600)/3
    baseline, k, h = (1383.9,.014,.0000012) if view.name=='smile' else (1390.4,.012,.00000125)
    target=baseline+k*(x-.9)**2+h*(x-.9)**4
    if view.name=="rest": target+=1.07*np.exp(-.5*((abs(x-.9)-31.4)/6.2)**2)
    change=gaussian_filter1d((target-y)*smooth(56,43,abs(x-.9)),3)
    return x,y,change

def shift(p,profile):
    x,y,z=p.T*1000
    u,edge,amount=profile
    d=y-np.interp(x,u,edge)
    return np.interp(x,u,amount)*smooth(12,33,z)*smooth(19,5,abs(d))*smooth(1436,1418,y)*smooth(1370,1381,y)/1000

def build(src,views,out):
    assert sha(src)=='9039e9c601471effcdd63e89fc55fca29616bd72aaa4ea357df955377981592d'
    g=Glb(src)
    opened,closed=[curve(views/n) for n in ('smile','rest')]
    for name,q in list(parts(g))[:2]:
        pos=q['attributes']['POSITION']
        p=points(g,q,(0,0))
        initial=p.copy()
        r=points(g,q)
        a=shift(p,opened)
        b=shift(r,closed)
        x,y,z=p.T*1000
        extra=CubicSpline(np.arange(-54,55,3),np.loadtxt(Path(__file__).with_name('shift.txt')))(x)
        fade=smooth(55,49,abs(x))*smooth(12,33,z)*smooth(19,5,abs(y-np.interp(x,*opened[:2])))*smooth(1436,1418,y)*smooth(1370,1381,y)
        p[:,1]+=.53*a+.47*b+extra*fade/1000
        x,y,z=p.astype('f').astype(float).T*1000
        mask=smooth(14,35,z)*smooth(1429,1407,y)*smooth(1370,1381,y)*smooth(55,35,abs(x))
        p[:,0]=(x+x*.015*mask)/1000
        p[:,1]=(y+.154*mask)/1000
        protect=smooth(1398,1409,y)*smooth(40,28,abs(x))*smooth(45,62,z)
        p+=(initial-p)*protect[:,None]
        write_dense(g,pos,p.astype('f'))
    save_compact(g,out)

if __name__=='__main__':
    build(*map(Path,sys.argv[1:]))
