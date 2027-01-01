"""Join the two material boundaries at the outer fold. Rig each pleat from its own stitch."""
import sys
from hashlib import sha256
from model import Model,portrait,world,unit,normals,np,Path

def divide(m,name,edges):
    a=m.arr[name]
    ia,ib=np.array(edges).T
    values={k:(v[ia]+v[ib])/2 for k,v in a.items() if k not in ('faces','JOINTS_0','WEIGHTS_0')}
    values['NORMAL']=unit(values['NORMAL'])
    # The four skin slots can have different orders on neighbouring points.
    weights=np.zeros((len(edges),4))
    for ids in [ia,ib]:
        for j in range(4):
            bone=a['JOINTS_0'][ids,j]
            weights[np.arange(len(edges)),np.select([bone==30,bone==31],[1,2],0)]+=a['WEIGHTS_0'][ids,j]*.5
    values['WEIGHTS_0']=weights
    values['JOINTS_0']=np.tile([0,30,31,0],(len(edges),1))
    start=m.append(name,**values)
    for new,(i,j) in enumerate(edges,start):
        f=a['faces']
        ids=np.where((f==i).any(1)&(f==j).any(1))[0]
        assert len(ids)==2
        extra=[]
        for k in ids:
            x,y,z=f[k]
            while {x,y}!={i,j}:
                x,y,z=y,z,x
            f[k]=[x,new,z]
            extra.append([new,y,z])
        a['faces']=np.vstack((f,extra))
    return list(range(start,start+len(edges)))

def sew(m):
    # Front and back share the two side points. Subdivide sixteen wide edges
    # of the back, with the same split on both faces meeting each edge.
    front=list(range(30283,30325))+list(range(30325,30366))
    back=list(range(10480,10507))
    anchors=[('front',i) for i in front]+[('back',i) for i in back[1:-1]]
    pairs=[(i,i+1) for i in back[:-1] if abs(i+.5-10493)<=8]
    anchors.extend(('back',i) for i in divide(m,'back',pairs))
    def angle(key):
        name,i=key
        x,_,z=m.arr[name]['POSITION'][i]
        return np.arctan2(x,z)%(2*np.pi)
    anchors.sort(key=angle)
    assert len(anchors)==124
    a=m.arr['white']
    for key in ['POSITION','WEIGHTS_0','JOINTS_0']:
        a[key][3120:3864]=np.tile([m.arr[n][key][i] for n,i in anchors],(6,1))
    p=portrait(a['POSITION'][3120:3244])
    # All six rows lie on the same ray, including in the app's 24-panel rig.
    # Round over the lower edge, then return on the inside of the lace.
    r=np.linalg.norm(p[:,[0,2]],axis=1)
    flounce=np.cos(np.arange(124)*2*np.pi*30/124)
    for row,(dr,dy,strength) in enumerate([(5,9,.5),(11,26,1),(3,28,1),(-6,16,.6),(-8,7,.25)],1):
        q=p.copy()
        q[:,[0,2]]*=((r+dr+strength*flounce*4)/r)[:,None]
        q[:,1]+=dy+strength*flounce*5
        a['POSITION'][3120+row*124:3244+row*124]=world(q)
    normals(a,3120,3864)

def dress(m):
    # Route the side UVs through uninterrupted pleats. Keep the whale,
    # apron front and the centre of the back bow on the source artwork.
    for name,begin,end in [('front',25361,31885),('back',8887,10993)]:
        a=m.arr[name]
        p=portrait(a['POSITION'])
        x,y,z=p[begin:end].T
        side=np.abs(np.arctan2(x,z))*180/np.pi
        uv=a['TEXCOORD_0'][begin:end]
        front=name=='front'
        # Match the two textures in the blue pleat below each tie.
        use=(side>58 if front else side<142)
        s=np.sign(x)*(1 if front else -1)
        coord=abs(side-90)
        u=188-4*np.cos(coord*.4)-.07*(y-850)
        v=849+(y-846)*.11
        blend=np.clip(1-coord/21,0,1)
        u=u*(1-blend)+(185 if front else 197)*blend
        v=v*(1-blend)+847*blend
        uv[use]=np.column_stack([627+s*u,v])[use]/1254
        top=(y<682)&use
        uv[top]=np.column_stack([627+s*48,653+(y-675)*.37])[top]/1254
    # Keep the bodice side panels off the edge of the painted bib.
    a=m.arr['front']
    x,y,z=portrait(a['POSITION'][24313:25015]).T
    uv=a['TEXCOORD_0'][24313:25015]
    side=(abs(x)>74)&(z<63)&(y<650)
    uv[side]=np.column_stack((627+np.sign(x)*219,546+(y-555)*.18))[side]/1254
    # The sleeve used to sample a bow/skin border at both ends.
    f=m.arr['front']
    for k in [31885,32776]:
        uv=f['TEXCOORD_0'][k:k+644]
        x,y,z=portrait(f['POSITION'][k:k+644]).T
        uv[:,0]=(627+np.sign(x)*(192+np.clip((abs(x)-165)*.69,0,122)))/1254
        uv[:,1]=(546+(y-546)*.56)/1254
    # Keep the sash on the white part of the painted belt.
    uv=f['TEXCOORD_0'][25015:25295]
    uv[:,1]=np.clip(uv[:,1],651/1254,672/1254)

def ties(m):
    """Gathered apron ties over the side seams. Follow the bell's actual radius."""
    from scipy.interpolate import LinearNDInterpolator
    cloth=np.concatenate([portrait(m.arr[n]['POSITION'][lo:hi]) for n,lo,hi in
                          [('front',25361,31885),('back',8887,10993)]])
    x,y,z=cloth[(cloth[:,1]<840)].T
    radius=LinearNDInterpolator(np.column_stack((np.arctan2(x,z),y)),np.hypot(x,z))
    a=m.arr['white']
    colors=[np.ones_like(a['POSITION'])]
    for sign in [-1,1]:
        rows,cols=10,81
        angle=np.linspace(44,155,cols)
        t=np.deg2rad(angle)*sign
        pleat=np.cos(np.linspace(0,20*np.pi,cols))
        bottom=np.interp(angle,[44,53,70,90,110,130,155],[791,768,744,737,738,748,772])
        v=np.array([0,.12,.32,.53,.65,.70,.74,.84,.98,1])[:,None]
        h=676+v*(bottom-676)
        gather=np.clip((v-.7)*4,0,1)
        h+=gather*pleat*3
        h[0]=675.2
        phi=np.broadcast_to(t,h.shape)
        r=radius(phi,h)+6+3*np.sin(v*np.pi)+gather*(4+3*pleat)
        r[-1]-=6
        r[0]+=4
        h[0]=672
        assert np.all(np.isfinite(r))
        coords=np.stack([r*np.sin(phi),h,r*np.cos(phi)],axis=-1).reshape(-1,3)
        amount=np.clip((h.ravel()-705)/200,0,.7)
        count=len(coords)
        start=m.append('white',POSITION=world(coords),NORMAL=np.zeros_like(coords),
            TEXCOORD_0=np.zeros((count,2)),JOINTS_0=np.tile([0,30 if sign>0 else 31,0,0],(count,1)),
            WEIGHTS_0=np.column_stack((1-amount,amount,np.zeros((count,2)))))
        i=(start+np.arange(count).reshape(rows,cols)[:-1,:-1]).ravel()
        faces=np.vstack([np.column_stack((i,i+cols,i+1)),np.column_stack((i+1,i+cols,i+cols+1))])
        a['faces']=np.vstack([a['faces'],faces if sign>0 else faces[:,::-1]])
        normals(a,start,start+count)
        shadows=np.array([.7,.9,1,.98,.91,.58,.89,.92,.96,.7])[:,None]+gather*(pleat-1)*.14
        colors.append(np.minimum(1,shadows.reshape(-1,1)*[1,.97,1.06]))
    # Tint the valleys of the ruffle without painting over the whale.
    c=colors[0][3120:3864].reshape(6,124,3)
    light=.82+.18*np.cos(np.arange(124)*2*np.pi*30/124)
    c[:]=np.minimum(1,light[:,None]*[1,.97,1.12])
    c[0]*=.82
    m.g['bufferViews'].append({'buffer':0,'target':34962})
    m.buf.append(b'')
    m.prims['white']['attributes']['COLOR_0']=len(m.g['accessors'])
    a['COLOR_0']=np.vstack(colors).astype('<f4')
    m.g['accessors'].append({'bufferView':len(m.buf)-1,'componentType':5126,'count':len(a['COLOR_0']),'type':'VEC3'})

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='fdbcef4e5c496151bc80823e0bf8d6c57f5b36a744bee14ca2cad2174c72b8ba'
    m=Model(src)
    dress(m)
    sew(m)
    ties(m)
    m.save(dst)
