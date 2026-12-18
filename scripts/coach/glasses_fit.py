"""Fit the known Yoga2 thin-rim mesh to visible photo edges, not facial identity.

Only the existing accessory is edited. The fixed camera and held-out rim
samples prevent fitting unrelated shadows without any evidence.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.optimize import differential_evolution
from photo_coach import GLB,normal_for
from face_appearance_fit import panels,screen

BOUNDS=np.array([[.80,1.05],[.85,1.13],[-.005,.002],[-.002,.002],[-.12,.12]])
IDENTITY=np.array([1.,1.,0.,0.,0.])
RIMS=(0,552)

def frame(glb):
    nodes=[n for n in glb.j['nodes'] if n.get('name')=='Glasses-head-skinned']
    if len(nodes)!=1 or 'mesh' not in nodes[0]:raise ValueError("Known glasses mesh not present")
    p=glb.j['meshes'][nodes[0]['mesh']]['primitives'][0]
    v=glb.read_acc(p['attributes']['POSITION'])
    if v.shape!=(1240,3):raise ValueError("Unknown glasses topology")
    return p,v

def transform(v,params):
    params=np.asarray(params,float)
    if params.shape!=(5,) or not np.isfinite(params).all():raise ValueError("Invalid glasses transform")
    sx,sy,dy,spread,taper=params
    if np.any(params<BOUNDS[:,0]-1e-8) or np.any(params>BOUNDS[:,1]+1e-8):raise ValueError("Glasses transform outside bounds")
    out=v.copy()
    for side,start in zip((-1,1),RIMS):
        center=v[start:start+512].reshape(64,8,3).mean(1)
        x,y=center[:,0],center[:,1]
        # Only lower rim width changes with taper. Tube cross-sections unchanged.
        dx=(x-side*.032)*(sx*(1+taper*np.maximum(0,(1.711-y)/.023))-1)+side*spread
        ddy=(y-1.711)*(sy-1)+dy
        dz=-.020*((np.abs(x+dx)/.065)**2-(np.abs(x)/.065)**2)
        shift=np.stack((dx,ddy,dz),1)
        out[start:start+512]+=np.repeat(shift,8,axis=0)
        # Reconnect each temple smoothly, keep the rear ear attachment fixed.
        outer=32 if side<0 else 0
        out[start+512:start+552]+=np.repeat(np.linspace(1,0,5)[:,None]*shift[outer],8,axis=0)
    # Bridge between inner rim sides; preserve center/front depth.
    bx=v[1104:,0].reshape(17,8).mean(1)
    side=np.sign(bx);dx=side*(spread+.0269*(1-sx))*np.minimum(abs(bx)/.009,1)
    ddy=np.full_like(bx,dy+.012*(sy-1))
    out[1104:]+=np.repeat(np.column_stack((dx,ddy,np.zeros_like(dx))),8,axis=0)
    return out

def ridge(image):
    a=np.asarray(image.convert('L'),float)/255
    # source crop is upsampled; use scale robust local dark ridge response.
    fine=gaussian_filter(a,1.4);wide=gaussian_filter(a,5.)
    return np.maximum(0,wide-fine)

def samples(v,cfg):
    return np.stack([screen(v[s:s+512].reshape(64,8,3).mean(1),cfg) for s in RIMS])

def response(q,field):
    # tolerance to blurred/subpixel rim center; not a face similarity score
    return map_coordinates(field,[q[...,1],q[...,0]],order=1,mode='constant',cval=0)

def metrics(q,field):
    vals=response(q,field)
    # alternating angular sectors, exclude far outer corners where hair occludes
    th=np.arange(64)*2*np.pi/64
    mask=np.stack([np.cos(th)>-.82,np.cos(th)<.82])
    train=mask & ((np.arange(64)//4)%2==0)
    test=mask & ~train
    return {"train":float(vals[train].mean()),"heldout":float(vals[test].mean()),
            "per_lens":[float(vals[i][mask[i]].mean()) for i in range(2)]}

def fit(model,sheet,cfg):
    g=GLB(model,require_base=False);_,v=frame(g)
    source,_=panels(sheet);field=ridge(source)
    before=metrics(samples(v,cfg),field)
    def objective(p):
        m=metrics(samples(transform(v,p),cfg),field)
        penalty=.002*np.mean(((p-IDENTITY)/(BOUNDS[:,1]-BOUNDS[:,0]))**2)
        return -m['train']+penalty
    opt=differential_evolution(objective,BOUNDS.tolist(),seed=11,popsize=10,maxiter=50,tol=.0005,polish=True)
    after=metrics(samples(transform(v,opt.x),cfg),field)
    return opt.x,before,after

def visibility(model,sheet,cfg):
    _,v=frame(GLB(model,require_base=False));_,render=panels(sheet)
    return metrics(samples(v,cfg),ridge(render))

def candidate(model,sheet,cfg,output,strength=1.,plan=None):
    output=Path(output)
    if not 0<strength<=1 or output.exists() or output.resolve()==Path(model).resolve():raise ValueError("Invalid glasses candidate output/strength")
    params,before,_=fit(model,sheet,cfg) if plan is None else plan
    params=IDENTITY+(params-IDENTITY)*strength
    g=GLB(model,require_base=False);p,v=frame(g);new=transform(v,params)
    source,_=panels(sheet);after=metrics(samples(new,cfg),ridge(source))
    if after['heldout']<before['heldout']+.002 or min(after['per_lens'])<.008 or any(a<b-.001 for a,b in zip(after['per_lens'],before['per_lens'])):
        return {"candidate_written":False,"reason":"Insufficient held-out frame edge evidence","before":before,"after":after}
    tri=g.read_acc(p['indices']).reshape(-1,3)
    a,b=v[tri],new[tri]
    n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
    valid=np.linalg.norm(n,axis=1)>1e-10
    if np.any(np.sum(n[valid]*m[valid],axis=1)<=0):return {"candidate_written":False,"reason":"Frame triangle inversion"}
    g.write_acc(p['attributes']['POSITION'],new);g.write_acc(p['attributes']['NORMAL'],normal_for(new,tri,g.read_acc(p['attributes']['NORMAL'])))
    g.save(output)
    return {"candidate_written":True,"params":params.tolist(),"before":before,"after":after}
