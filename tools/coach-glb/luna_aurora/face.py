from pathlib import Path
import subprocess
from weld_seam import *
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.sparse import coo_matrix
here=Path(__file__).resolve().parent

def ramp(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def bell(a):return np.exp(-a*a)
def norm(p):return np.linalg.norm(p,axis=-1,keepdims=True)
def unit(p):return p/np.maximum(norm(p),1e-10)
def field(P):
    x,y,z=P.T;u=np.abs(x-3);s=np.sign(x-3)
    # soften angular contour of the chin; fill the cheek-to-jaw transition
    f=ramp(10,58,z)
    chin=ramp(1368,1389,y)*ramp(1420,1393,y)*ramp(35,67,z)
    X=.95*s*chin*bell((u-25)/16)*ramp(0,15,u)
    Y=2.75*chin*bell(u/32)
    Z=-.65*chin*bell(u/27)
    # Lift apples, keep side planes coherent across UV islands.
    cheek=bell((u-46)/22)*bell((y-1474)/18)*ramp(1444,1462,y)*f
    Z+=.75*cheek
    Y+=1.1*cheek
    X+=.35*cheek*s*ramp(0,12,u)
    X+=1.45*s*bell((y-1443)/23)*ramp(42,61,u)*ramp(4,44,z)
    # Eye openings, eyebrows, nose and nostril base.
    eye=ramp(1,15,u)*ramp(71,53,u)*ramp(27,11,abs(y-1503))*ramp(33,64,z)
    Y+=(-.9-.028*(u-33)-.029*(y-1503))*eye
    Y+=.45*f*bell((u-36)/32)*bell((y-1527)/9)
    X+=s*.45*eye
    nose=bell(u/17)*bell((y-1466)/20)*ramp(1444,1455,y)*ramp(69,86,z)
    Y+=1.24*nose
    X-=.062*(x-3)*nose
    Z+=nose*(.4*bell((y-1463)/7)-.86*bell((y-1477)/7))
    Z+=.68*bell(u/11)*bell((y-1499)/12)*f
    return P+np.stack([X,Y,Z],axis=1)
def sculpt(g):
    ps=g.j['meshes'][0]['primitives']
    for i in [0,1,2,3,6,7,8,9,10,11,12,13,14]:
        a=ps[i]['attributes'];P=read(g,a['POSITION']).astype(float)*1e3
        N=read(g,a['NORMAL']).astype(float)
        ix=(P[:,1]>1367)&(P[:,1]<1576)&(P[:,2]>3)
        p=P[ix];q=field(p)
        J=np.stack([(field(p+d*.001)-q)*1e3 for d in np.eye(3)],axis=1)
        N[ix]=unit(np.linalg.solve(J,N[ix,:,None])[:,:,0])
        P[ix]=q
        write_dense(g,a['NORMAL'],N.astype('f4'));write_dense(g,a['POSITION'],(P*.001).astype('f4'))
    b=g.j['images'][7]['bufferView']
    g.views[b]=subprocess.run(['node',str(here/'lens.cjs')],input=g.views[b],stdout=subprocess.PIPE,check=True).stdout
    assert weld(g)[0]==229

def color(g,p,value):
    value=np.clip(value,0,1)
    if 'COLOR_0' in p['attributes']:
        ai=p['attributes']['COLOR_0']
        write_dense(g,ai,(g.acc(ai)*value).astype('f4'))
        return
    # Normalized RGBA8, aligned for direct upload. glTF applies it in linear light.
    arr=np.c_[np.rint(255*value),np.full(len(value),255)].astype('u1')
    ai=len(g.j['accessors']);bi=len(g.views)
    g.j['bufferViews'].append(dict(buffer=0,target=34962));g.views.append(arr.tobytes())
    g.j['accessors'].append(dict(bufferView=bi,componentType=5121,count=len(arr),normalized=True,type='VEC4'))
    p['attributes']['COLOR_0']=ai

def finish(g):
    ps=g.j['meshes'][0]['primitives']
    for i in [0,1,15,len(ps)-1,16]:
        p=ps[i];a=p['attributes']
        P=read(g,a['POSITION']).astype(float)+read(g,p['targets'][1]['POSITION'])
        x,y,z=(P*1e3).T;u=np.abs(x-3)
        front=ramp(32,66,z)
        c=np.ones_like(P)
        def wash(weight,R,G,B):
            c[:]*=1-weight[:,None]*np.array([R,G,B])
        if i in (1,15,len(ps)-1):
            # Warmer cheeks and soft wrap from forehead through the temples.
            cheeks=bell((u-46)/25)*bell((y-1473)/16)*front*ramp(1448,1462,y)
            wash(cheeks,.003,.052,.033)
            wash(bell((u-37)/23)*bell((y-1492)/6)*front,.018,.056,.037)
            wash(bell((u-37)/22)*bell((y-1514)/5)*front,.043,.089,.083)
            if i==1:
                frame=ramp(43,78,u)*ramp(-19,41,z)*ramp(1402,1454,y)*ramp(1585,1546,y)
                wash(frame,.092,.128,.124)
                # Directional gradation: forehead fringe, temple shadow, subtle underchin contact.
                border=1555-.49*u+.13*(x-3)
                wash(ramp(border-16,border+19,y)*ramp(1604,1574,y)*ramp(41,70,z),.13,.17,.162)
                wash(bell((u-69)/13)*bell((y-1524)/20)*front,.05,.073,.065)
                wash(bell(u/11)*bell((y-1460)/6)*front,.019,.052,.047)
                wash(bell((u-22)/8)*bell((y-1464)/10)*front,.035,.053,.047)
                wine=bell((y-1431)/9)*ramp(35,26,u)*front
                wash(wine,.018,.15,.12)
            else:
                uv=read(g,a['TEXCOORD_0'])*4096
                q=np.abs(uv[:,0]-444.5)/296
                center=114-52*q*q
                vv=uv[:,1]-center
                band=ramp(1.14,.84,q)*ramp(78-39*q*q,27-14*q*q,np.abs(vv))
                wash(band,.047,.311,.237)
                wash(bell((vv+18)/18)*ramp(1,.82,q),.023,.068,.064)
        if i==0 or i==1:
            # The same falloff on both sides of the 229-point jaw weld.
            shade=bell((y-1388)/32)*bell((z+8)/42)*ramp(78,54,u)
            wash(shade,.081,.114,.126)
            wash(ramp(1315,1361,y)*ramp(1451,1406,y)*ramp(26,54,u)*bell((z+28)/46),.05,.079,.079)
        if i==16:
            spread=ramp(11,27,u)
            wash(spread,.01,.013,.012)
        color(g,p,c)
