"""Rebalance the silhouette around Hips, skin the fingers and comb the shoulder locks back."""
import sys
from hashlib import sha256
from model import Model,portrait,world,unit,normals,np,Path,K

def smooth(x):
    t=np.clip(x,0,1)
    return t*t*(3-2*t)

def tail(m):
    # The painted whale eye was sampled by a corner of the fluke.
    a=m.arr['front']
    x,y,z=portrait(a['POSITION'][33667:]).T
    a['TEXCOORD_0'][33667:]=np.column_stack([627+395+.19*(x-351),858+.23*(y-850)])/1254
    # The app centres the standing silhouette. Swing the asymmetrical tail
    # in behind the skirt so the bow and the hair determine its centre.
    for n,start in [('front',33667),('blue',0),('rim',2411)]:
        a=m.arr[n]
        v=a['POSITION'][start:]
        p=portrait(v)
        x,y,z=p.T.copy()
        turn=smooth((x-100)/228)
        p[:,0]=x-turn*(48+(x-351)*.50)
        p[:,1]=y-38*turn+12*smooth((y-910)/60)
        p[:,2]=z+np.maximum(-z-209,0)*.65+turn*8
        v[:]=world(p)
        normals(a,start,len(a['POSITION']))

def comb(m):
    # The tips of the ear fins used to point down and back through the
    # space above the shoulders. Flare the fins and their edging forward.
    for n,start,end in [('front',20173,20589),('front',22617,23033),('rim',0,1120)]:
        a=m.arr[n]
        v=a['POSITION'][start:end]
        p=portrait(v)
        x,y,z=p.T.copy()
        bend=smooth((y-308)/70)
        p[:,2]+=bend*(.83*(abs(x)-180)+19)
        p[:,0]=x-np.sign(x)*np.maximum(abs(x)-207,0)*(1-.75)
        p[:,1]-=bend*9
        v[:]=world(p)
        normals(a,start,end)
    # Follow the fin roots with the two bow loops and their knots.
    for n,start,end in [('front',20589,21069),('front',23033,23513),('sky',0,186)]:
        v=m.arr[n]['POSITION'][start:end]
        mask=np.abs(v[:,0])>150/K
        v[mask,0]-=np.sign(v[mask,0])*13/K
        v[mask,2]+=19/K
    for n,start,end in [('back',5965,7083),('back',7579,8391),('front',18625,18845),('front',21069,21289)]:
        a=m.arr[n]
        v=a['POSITION'][start:end]
        p=portrait(v)
        x,y,z=p.T.copy()
        sweep=smooth((y-350)/180)
        p[:,0]*=1-.12*sweep*(1-smooth((y-510)/170))
        p[:,2]-=sweep*(26+16*smooth((abs(x)-125)/110))
        p[:,2]+=np.maximum(0,-p[:,2]-189)*.51
        p[:,1]-=smooth((y-444)/340)*39
        v[:]=world(p)
        # Fall from the crown onto the upper back before reaching the arms.
        w=smooth((y-333)/135)
        a['JOINTS_0'][start:end]=[5,3,0,0]
        a['WEIGHTS_0'][start:end]=np.column_stack([1-w,w,np.zeros((len(w),2))])
        normals(a,start,end)

def lining(m):
    # Shorten the return inside the bell, clear of the thighs in cobra.
    for n,start,end in [('back',10561,10993),('front',30532,31885)]:
        a=m.arr[n]
        v=a['POSITION'][start:end]
        p=portrait(v)
        x,y,z=p.T.copy()
        p[:,1]-=88*smooth((.89-np.hypot(x/292,z/236))/.53)
        v[:]=world(p)
        normals(a,start,end)

def fingers(m):
    skin=m.g['skins'][0]
    joints=skin['joints']
    nodes=m.g['nodes']
    matrices=list(m.read(skin['inverseBindMatrices']))
    a=m.arr['skin']
    def child(parent,name,delta):
        base=nodes[joints[parent]]
        base.setdefault('children',[]).append(len(nodes))
        joints.append(len(nodes))
        nodes.append(dict(name=name,translation=delta.tolist()))
        inv=matrices[parent].reshape(4,4).T.copy()
        inv[:3,3]-=delta
        matrices.append(inv.T.ravel())
        return len(joints)-1
    for side,hand,first in [('Left',9,144),('Right',17,603)]:
        prefix=side+'Hand'
        def joint(name):
            return next(i for i,j in enumerate(joints) if nodes[j]['name']==prefix+name)
        pinky=joint('Pinky1')
        delta=np.array(nodes[joints[pinky]]['translation'])
        delta[0]+=(18 if side=='Left' else -18)/K
        child(hand,prefix+'Ring1',delta)
        for k,name in enumerate(['Pinky','Ring','Middle','Index','Thumb']):
            start=first+49*k
            idx=slice(start,start+49)
            p=portrait(a['POSITION'][idx])
            root=joint(name+'1')
            if name=='Thumb':
                direction=np.array([.45 if side=='Left' else -.45,.893,0])
                at=(abs(p[:,0])-416)*.893+(p[:,2]-102)*.45
            else:
                direction=np.array([0,1,0])
                at=abs(p[:,0])-444
            length=at.max()
            second=child(root,prefix+name+'2',direction*(.4*length/K))
            third=child(second,prefix+name+'3',direction*(.33*length/K))
            w1=smooth((at+14)/17)
            w2=smooth((at/length-.20)/.39)
            w3=smooth((at/length-.59)/.31)
            a['JOINTS_0'][idx]=[hand,root,second,third]
            a['WEIGHTS_0'][idx]=np.column_stack([1-w1,w1-w2,w2-w3,w3])
    m.write(skin['inverseBindMatrices'],np.array(matrices,dtype='<f4'))

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='6c5a16ce0e7774cfb623155ad9cce4328547fec0de9f5f1853e06eccee494faf'
    m=Model(src)
    tail(m)
    comb(m)
    lining(m)
    fingers(m)
    m.save(dst)
