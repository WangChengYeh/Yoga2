"""Comb the blue hair across the nape of the #3047 model. No texture edits."""
import sys
from hashlib import sha256
from scipy.interpolate import CubicSpline
from model import Model, portrait, world, normals, np, Path
from finish import smooth

def flow(p):
    """One projection for all overlapping layers. Stay inside the painted hair."""
    x,y,_=p.T
    cap=np.interp(y,[120,255,300,344,395,434,480,524,568,605,640,685,740],
                  [70,154,153,161,169,198,223,224,244,267,282,284,279])
    # Ease into the silhouette instead of reading the feather outlines
    # above the ear or the sleeve on either side of the waist.
    width=.8+.085*smooth((y-361)/150)
    u=np.abs(x)*width
    edge=cap*.84
    u=np.minimum(u,edge)+(cap-edge)*np.tanh(np.maximum(u-edge,0)/(cap-edge))
    # Roll around the temples onto the side of the locks, where projecting
    # along just one axis stretches the dark outlines across the fibres.
    side=smooth((np.abs(x)-110)/66)*smooth((p[:,2]+226)/106)
    side*=smooth((y-256)/86)*(1-smooth((y-464)/118))
    u+=(91-.24*(p[:,2]+83)-u)*side
    # At the bottom the painted bow cuts up between the tips.
    end=np.interp(u,[0,55,96,139,156,192,240,285],[663,642,636,634,676,686,685,680])
    v=y-smooth((y-473)/208)*(681-end)-smooth((y-592)/144)*44*smooth((u-118)/59)
    v=np.minimum(v,end)
    return np.column_stack((627-np.sign(x)*u,v))/1254

def mantle(m):
    """Rebuild the nine coarse rings as a smooth periodic surface."""
    a=m.arr['back']
    start,end=5965,6271
    n=34
    controls=portrait(a['POSITION'][start:end]).reshape(-1,n,3)
    # Keep the nape outside the skull until the two surfaces are tangent.
    # At the waist give the hair a curved outline over the satin knot.
    controls[1,:,2]-=8
    controls[2,:,2]-=9
    controls[3,:,2]+=3
    controls[-1,:,1]+=14*np.cos(np.arange(n)*2*np.pi/n)**2
    controls[-1,:,2]+=8
    across=CubicSpline(np.arange(n+1),np.vstack([controls.transpose(1,0,2),controls.transpose(1,0,2)[:1]]),bc_type='periodic')
    rows,cols=41,68
    along=CubicSpline(np.arange(9),across(np.arange(cols)*n/cols),axis=1)
    p=along(np.linspace(0,8,rows)).transpose(1,0,2).reshape(-1,3)
    # Scallop the tips, keeping the centre under the knot.
    p[:,1]+=smooth((p[:,1]-580)/115)*6*np.cos(p[:,0]/17)
    # Reuse the existing indices first, without shifting any other component.
    more=len(p)-(end-start)
    new=m.append('back',**{k:np.zeros((more,v.shape[1])) for k,v in a.items() if k!='faces'})
    ids=np.r_[start:end,new:new+more]
    grid=ids.reshape(rows,cols)
    right=np.roll(grid,-1,axis=1)
    def triangles(*parts):
        return np.stack(parts,axis=-1).reshape(-1,3)
    f=a['faces']
    inside=(f>=start)&(f<end)
    assert np.array_equal(inside.all(1),inside.any(1))
    a['faces']=np.vstack([f[~inside.any(1)],triangles(grid[:-1],grid[1:],right[1:]),
                          triangles(grid[:-1],right[1:],right[:-1]),
                          triangles(grid[0,0].repeat(cols-2),grid[0,1:-1],grid[0,2:]),
                          triangles(grid[-1,0].repeat(cols-2),grid[-1,2:],grid[-1,1:-1])])
    a['POSITION'][ids]=world(p)
    normals(a,start,end)
    normals(a,new,new+more)
    return ids

def comb(m):
    a=m.arr['back']
    # Share the cap's projection at the join. Leave the hairband and the
    # bangs at their authored coordinates.
    p=portrait(a['POSITION'][:5965])
    blend=(smooth((p[:,1]-237)/65)*smooth((48-p[:,2])/90))[:,None]
    uv=a['TEXCOORD_0'][:5965]
    uv[:]=uv*(1-blend)+flow(p)*blend
    locks=np.r_[mantle(m),6271:7083,7579:8391]
    a['TEXCOORD_0'][locks]=flow(portrait(a['POSITION'][locks]))
    # Use the length of each wave as its UV axis. The sides turn away
    # from the back, so a planar projection folds the texture there.
    for start in (6271,6491,6711,7579,7799,8019):
        curve=portrait(a['POSITION'][start:start+220]).reshape(22,10,3)
        x,y,z=curve.mean(1).T
        mean=curve.mean(1,keepdims=True)
        v=np.interp(y,[300,365,430,490,545,602,660,730],[281,340,390,440,498,558,602,626])
        u=np.interp(v,[281,340,390,440,498,558,602,626],[120,121,123,118,103,148,179,183])
        delta=.62*(np.abs(curve[:,:,0])-abs(mean[:,:,0]))-.38*(curve[:,:,2]-mean[:,:,2])
        uv=np.stack([627-np.sign(x[:,None])*(u[:,None]+delta),np.broadcast_to(v[:,None],(22,10))],axis=-1)
        a['TEXCOORD_0'][start:start+220]=uv.reshape(-1,2)/1254
    # The two front curls have a different texture atlas. Trace each blue
    # streak between the cuffs and the apron rather than across the sleeve.
    front=m.arr['front']
    for start in (18625,21069):
        tube=portrait(front['POSITION'][start:start+220]).reshape(22,10,3)
        x,y,z=tube.mean(1).T
        delta=np.abs(tube[:,:,0])-np.abs(x[:,None])
        u=np.linspace(177,268,22)[:,None]+delta*.47+(tube[:,:,2]-z[:,None])*.21
        v=np.linspace(594,712,22)[:,None]+(tube[:,:,1]-y[:,None])*.18
        uv=np.stack([627+np.sign(x[:,None])*u,v],axis=-1)
        front['TEXCOORD_0'][start:start+220]=uv.reshape(-1,2)/1254
    # The slim ribbon curls the viewer sees edge-on need their own lengthwise UVs.
    for start in [6931,8239]:
        curve=portrait(a['POSITION'][start:start+152])
        x,y,z=curve.T
        u=65+.16*(y-330)+.35*(z+87)
        a['TEXCOORD_0'][start:start+152]=np.column_stack((627-np.sign(x)*u,311+.80*(y-330)))/1254
    for name,ids in [('back',locks),('front',np.r_[18625:18845,21069:21289])]:
        a=m.arr[name]
        y=portrait(a['POSITION'][ids])[:,1]
        # Turn with the crown at the roots and settle over the upper back.
        # Keep a neck influence in the bend instead of a two-bone hinge.
        t=smooth((y-270)/261)
        neck=1.18*t*(1-t)
        a['JOINTS_0'][ids]=[5,4,3,0]
        a['WEIGHTS_0'][ids]=np.column_stack((1-t-neck/2,neck,t-neck/2,np.zeros_like(t)))

def whale(m):
    # Loft the existing 22 rings down from the centre of the sash. The tail
    # follows the back of the bell, then curls up towards the right fluke.
    # x, y, z, half-width across, half-depth. Preserve the standing envelope.
    spine=np.array([
        (0,687,-187,17,12),(0,705,-194,24,17),(0,732,-202,31,20),
        (0,769,-210,38,22),(12,806,-220,46,25),(31,846,-225,54,24),
        (59,885,-228,60,21),(91,918,-230,59,19),(123,947,-231,54,18),
        (155,966,-231,48,18),(184,973,-230,43,17),(210,970,-228,38,16),
        (235,956,-225,34,17),(256,936,-220,30,17),(275,909,-212,26,18),
        (288,880,-207,23,18),(298,851,-201,19,17),(303,826,-195,17,15),
        (305,810,-191,17,14),(305,807,-192,14,11),(305,803,-191,10,7),
        (305,799,-190,6,4)
    ],float)
    def tube(name,start,n,controls):
        center=controls[:,:3]
        tangent=np.gradient(center,axis=0)
        cross=np.column_stack((tangent[:,1],-tangent[:,0]))
        cross/=np.linalg.norm(cross,axis=1,keepdims=True)
        t=np.arange(n)*2*np.pi/n
        p=np.repeat(center[:,None,:],n,axis=1)
        p[:,:,:2]+=cross[:,None,:]*controls[:,None,3:4]*np.cos(t)[None,:,None]
        p[:,:,2]+=controls[:,4:5]*np.sin(t)
        a=m.arr[name]
        a['POSITION'][start:]=world(p.reshape(-1,3))
        normals(a,start,len(a['POSITION']))
    tube('blue',0,14,spine)
    # Pale stripe along the underside of the bend, embedded in the blue tube.
    belly=spine[5:18].copy()
    v=np.gradient(belly[:,:2],axis=0)
    v=v[:,::-1]*[-1,1]
    v/=np.linalg.norm(v,axis=1,keepdims=True)
    belly[:,:2]+=v*belly[:,3:4]*.82
    taper=np.sin(np.linspace(0,np.pi,len(belly)))**.5
    belly[:,:2]-=v*(1-taper[:,None])*belly[:,3:4]*.21
    belly[:,2]+=3
    belly[:,3]*=.20+.14*taper
    belly[:,4]*=.55+.23*taper
    tube('rim',2411,11,belly)
    # Carry both fins with the bend, keeping the join covered from both sides.
    a=m.arr['front']
    p=portrait(a['POSITION'][33667:])
    x,y,z=p.T.copy()
    p[:,0]=304+(x-303)*.96
    p[:,1]=y-30
    p[:,2]=-191+(z+231)*2.04+.22*(866-y)+1.61*(x-303)
    a['POSITION'][33667:]=world(p)
    normals(a,33667,34005)

def bind_tail(m):
    # An independent pivot at the bow. Export in the rest pose, with its
    # inverse bind in the same frame as the Hips joint.
    skin=m.g['skins'][0]
    joints=skin['joints']
    hip=m.g['nodes'][joints[0]]
    assert hip['name']=='Hips'
    offset=world(np.array([0,693,-187]))-hip['translation']
    hip['children'].append(len(m.g['nodes']))
    joints.append(len(m.g['nodes']))
    m.g['nodes'].append({'name':'WhaleTail','translation':offset.tolist()})
    accessor=skin['inverseBindMatrices']
    binds=m.read(accessor)
    inv=binds[0].copy()
    inv[12:15]-=offset
    m.write(accessor,np.vstack([binds,inv]))
    for name,start in [('blue',0),('rim',2411),('front',33667)]:
        a=m.arr[name]
        a['JOINTS_0'][start:]=[len(joints)-1,0,0,0]
        a['WEIGHTS_0'][start:]=[1,0,0,0]

def tint_tail(m):
    # Satin shading on the curved back and a soft highlight along the ridge.
    a=m.arr['blue']
    t=np.arange(14)*2*np.pi/14
    shade=.58+.36*np.abs(np.sin(t))**2+.23*np.cos(t)
    base=np.column_stack([shade*.95,shade,shade*1.08])
    glow=np.exp(-((np.arange(22)-7)/6)**2)
    tint=base[None,:,:]+glow[:,None,None]*np.maximum(0,-np.sin(t-.32))[None,:,None]**12*[.35,.25,.14]
    a['COLOR_0']=np.clip(tint,.22,1).astype('<f4').reshape(-1,3)
    m.g['bufferViews'].append({'buffer':0,'target':34962})
    m.buf.append(b'')
    m.prims['blue']['attributes']['COLOR_0']=len(m.g['accessors'])
    m.g['accessors'].append({'bufferView':len(m.buf)-1,'componentType':5126,'count':len(a['COLOR_0']),'type':'VEC3'})

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='ad05464a59a04fcd2bbe089495da28650a478f82f92e11fca9da22eb59d5212a'
    m=Model(src)
    comb(m)
    whale(m)
    bind_tail(m)
    tint_tail(m)
    m.save(dst)
