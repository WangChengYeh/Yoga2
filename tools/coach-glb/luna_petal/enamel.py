"""Model eight enamel crowns in the existing TeethPhoto primitive.
The upper edge uses the exact animated lip envelope. Dental dimensions are mm.
"""
import numpy as np
from weld_seam import read

def smooth(a,b,x):
    q=np.clip((x-a)/(b-a),0,1)
    return q*q*(3-2*q)

def teeth(g, inset=1.84):
    ps=g.j["meshes"][0]["primitives"]
    context=ps[15];p=ps[16];att=p["attributes"]
    assert g.j["materials"][p["material"]]["name"]=="TeethPhoto"
    def pos(op,cl):
        return (read(g,context['attributes']['POSITION']).astype(float)+op*read(g,context["targets"][0]["POSITION"])+cl*read(g,context["targets"][1]["POSITION"]))[-948:].reshape(12,79,3)*1000.
    cavity=[pos(0,0),pos(1,0),pos(0,1)]
    center=cavity[0][0,39,0]
    edges=[-24.4,-19.66,-13.98,-7.96,-.08,8.01,14.12,19.65,24.38]
    # Crown-specific shape is independent from the height of the lower lip.
    layers=[];cols=[];st=[];norms=[];faces=[];offset=0
    for i,(x0,x1) in enumerate(zip(edges,edges[1:])):
        k=min(abs(i-3),abs(i-4))
        # Sample every original column, with finer resolution around each contact.
        knots=cavity[0][0,:,0]-center
        endpoints=np.r_[x0+np.array([0,.10,.24,.42,.72]),x1-np.array([.0,.10,.24,.42,.72])]
        grid=np.unique(np.r_[endpoints,knots[(knots>x0+.9)&(knots<x1-.9)],np.linspace(x0,x1,13)])
        grid=grid[np.r_[True,np.diff(grid)>.033]]
        grid[-1]=x1
        ysteps=np.array([0,.05,.125,.2,.3,.43,.55,.67,.78,.87,.925,.963,.985,1.])
        X,t=np.meshgrid(grid,ysteps)
        u=2*(X-x0)/(x1-x0)-1
        xf=np.abs(X)
        edge=np.minimum(X-x0,x1-X)
        r=.72+(.14 if k in (1,2) else 0.)
        corners=(.14+.78*np.maximum(0,1-edge/r)**1.75)*r
        corners+=.16*u*u+.063*np.sin(5*i)+np.sign(X)*u*[.05,.09,.12,.01][k]
        if k==0: corners+=.06*(xf/8)
        if k==2: corners+=.38*(np.sqrt(u*u+.06)-.23)
        tooth=[]
        for j,cav in enumerate(cavity):
            at=lambda z:np.stack([np.interp(center+X,cav[0,:,0],q) for q in z.T],axis=2)
            A=at(cav[0]); B=at(cav[-1])
            diff=A[:,:,1]-B[:,:,1]
            if j<2:
                # The central incisors are broad and each lateral incisor slightly shorter.
                # Slight convexity at the bite line. A fixed dental plane
                # prevents reflection of the Cupid's bow into the incisors.
                plane=cav[0,39,1]-6.25+.00565*xf**2+.000008*xf**4
                target=A[:,:,1]-plane-[0,.39,.10,.50][k]-corners
                alpha=target/np.maximum(.1,diff)
                limit=.91 if j==0 else .69
                beta=limit-.075*corners
                ratio=(alpha+beta-np.sqrt((alpha-beta)**2+.002))*.5
                frac=t*np.clip(ratio,.22,.95)
                D=A+(B-A)*frac[:,:,None]
                dome=smooth(0,.32,t)*smooth(1.12,.88,t)
                roll=.09+.18*dome+.12*np.sin(np.pi*t)
                # Angle the edges inward by a fraction of a millimetre. Shift
                # matching borders together so there are no black vertical slots.
                lateral=(-.39*np.sin(X/5.7)+.075*np.cos(X/3))*t
                D[:,:,0]+=lateral
                D[:,:,2]-=X*.018*lateral
                # Cavity depth varies by release. Follow it gently from inside
                # the upper edge, preserving room behind the crowns.
                depth=np.sin(np.pi*frac)
                D[:,:,2]+=-.041-inset*depth**.76*(.43+.57*smooth(26,19,xf))+.31*roll*(1-abs(u)**4)*dome
            else:
                D=A.copy(); D[:,:,2]-=.009
            tooth.append(D)
        layers.append(np.stack(tooth).reshape(3,-1,3))
        # Sample only clean enamel in the original dental photograph, then shade
        # root overlap, contact faces and thin incisal rims with linear vertex colours.
        uv=np.stack([74-9*(t-.5)+.55*np.cos(2*i),227+10*u+2.5*np.sin(2.7*i)],axis=2)/[290,388]
        st.append(uv.reshape(-1,2))
        tone=[.475,.703,.841,.948,.960,.828,.690,.481][i]
        falloff=(1-.48*np.exp(-(t/.26)**1.55))*(1-.145*smooth(.84,1,t))
        falloff*=1-.267*np.exp(-edge/.41)-.063*abs(u)**2
        falloff*=1-.83*smooth(15.8,24.85,xf)
        glint=.046*np.exp(-((t-.446)/.21)**2-((u+.28)/.39)**2)
        tone=falloff*tone+glint
        cols.append(np.stack([tone*.997,tone*.982,tone*1.0],axis=-1).reshape(-1,3).clip(.001,1))
        v=np.stack([X*.027+.33*(u**3),-.11+.13*np.cos(t*np.pi),np.ones_like(t)],axis=-1)
        norms.append((v/np.linalg.norm(v,axis=-1,keepdims=True)).reshape(-1,3))
        nr,nc=X.shape;idx=np.arange(X.size).reshape(X.shape)[:-1,:-1].ravel()+offset
        faces.append(np.r_[np.c_[idx,idx+nc,idx+1],np.c_[idx+1,idx+nc,idx+nc+1]])
        offset+=X.size
    P,O,C=np.concatenate(layers,axis=1)*.001
    def save(idx,vals):
        a=g.j['accessors'][idx];v=a['bufferView']
        assert a.get('byteOffset',0)==0 and not a.get('sparse')
        arr=np.ascontiguousarray(vals,dtype={5126:'<f4',5123:'<u2',5121:'u1'}[a['componentType']])
        g.views[v]=arr.tobytes()
        a['count']=len(arr)
        if 'min' in a:a.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
    for k,v in [('JOINTS_0',np.tile(read(g,att['JOINTS_0'])[0],(len(P),1))),('WEIGHTS_0',np.tile(read(g,att['WEIGHTS_0'])[0],(len(P),1))),('POSITION',P),('NORMAL',np.vstack(norms)),('TEXCOORD_0',np.vstack(st)),('COLOR_0',np.vstack(cols))]:
        save(att[k],v)
    save(p["targets"][0]["POSITION"],O-P)
    save(p["targets"][1]["POSITION"],C-P)
    save(p["indices"],np.vstack(faces).flatten())
    return g
