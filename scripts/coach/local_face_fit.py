"""Bounded regional camera-plane correction with stationary non-target anchors."""
from pathlib import Path
import numpy as np
from scipy.spatial.distance import cdist
from scipy.spatial.transform import Rotation
from dense_face_fit import read_points,PARTS
from face_mesh_qa import nine,facemesh
from photo_coach import GLB,smooth,welded_normals
from photo_refine import primitive,positions

REGIONS={
    "eyes": ("LEFT_EYE","RIGHT_EYE"),
    "lower": ("FACE_OVAL","LIPS"),
    "mouth": ("LIPS",),
    "nose": ("NOSE",),
}
def indices(points,region):
    ids=np.unique(np.concatenate([np.asarray(facemesh.POINTS[k]) for k in REGIONS[region]]))
    if region=="lower":
        # Only lower outline, plus mouth; upper head remains stationary.
        threshold=np.mean(points[[61,291],1])-.15*np.linalg.norm(nine(points)[1]-nine(points)[0])
        ids=ids[points[ids,1]>threshold]
    return ids

def field(points,region,weight=.5,sigma=.10):
    points=np.asarray(points,float)
    if points.shape!=(3,468,2) or not np.isfinite(points).all() or region not in REGIONS or not 0<=weight<=1 or not .06<=sigma<=.16:raise ValueError("Invalid regional observations")
    source,color,clay=points
    eye=float(np.linalg.norm(nine(source)[1]-nine(source)[0]))
    if eye<10:raise ValueError("Face too small")
    target=indices(source,region)
    if len(target)<8:raise ValueError("Insufficient region landmarks")
    anchors=np.unique(np.concatenate([np.asarray(v) for v in facemesh.POINTS.values()]))
    fixed=np.setdiff1d(anchors,target)
    # Use matched landmarks and protect non-target regions explicitly.
    allids=np.r_[target,fixed]
    center=(weight*color[allids]+(1-weight)*clay[allids])/eye
    residual=np.zeros_like(center);residual[:len(target)]=source[target]/eye-center[:len(target)]
    # Compact support distance to target points. No extrapolation far from region.
    k=lambda a,b:np.exp(-cdist(a,b,"sqeuclidean")/(2*sigma*sigma))
    coeff=np.linalg.solve(k(center,center)+np.diag(np.r_[np.full(len(target),.10),np.full(len(fixed),.025)]),residual)
    def evaluate(screen):
        q=np.asarray(screen)/eye
        distance=cdist(q,center[:len(target)]).min(1)
        return (k(q,center)@coeff*eye)*smooth((.22-distance)/.12)[:,None]
    return evaluate

def candidate(model,anchor,sheet,cfg,output,region,strength,weight=.5,sigma=.10):
    if region not in REGIONS or not 0<strength<=1 or not 0<=weight<=1 or not .06<=sigma<=.16:raise ValueError("Invalid regional correction")
    out=Path(output)
    if out.exists() or out.resolve() in (Path(model).resolve(),Path(anchor).resolve()):raise ValueError("Use new output")
    g=GLB(model,require_base=False);base=GLB(anchor,require_base=False)
    evaluate=field(read_points(sheet),region,weight,sigma)
    rot=Rotation.from_quat(cfg["quaternion"]).inv();scale=cfg["scale"]
    peak=total=0.
    for part in PARTS:
        pr=primitive(g,part);old=positions(g,part);q=rot.apply(old-np.asarray(cfg["position"]))
        xy=q[:,:2]*[scale,-scale]+[cfg["width"]/2,cfg["height"]/2]
        d=evaluate(xy)*strength
        world=rot.inv().apply(np.c_[d[:,0]/scale,-d[:,1]/scale,np.zeros(len(d))])
        x,y,z=old.T
        world*= (smooth((z-.065)/.06)*smooth((y-1.55)/.045)*smooth((1.87-y)/.06))[:,None]
        norms=np.linalg.norm(world,axis=1)
        world*=np.minimum(1,.004/np.maximum(norms,1e-12))[:,None]
        new=(old+world).astype("<f4")
        peak=max(peak,float(np.max(np.linalg.norm(new-old,axis=1))*1000))
        total=max(total,float(np.max(np.linalg.norm(new-positions(base,part),axis=1))*1000))
        tri=g.read_acc(pr["indices"]).reshape(-1,3)
        a,b=old[tri],new[tri];n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
        norm=np.linalg.norm(n,axis=1);valid=norm>1e-9;ratio=np.linalg.norm(m[valid],axis=1)/norm[valid]
        if total>12.001 or np.any(np.sum(n[valid]*m[valid],axis=1)<=0) or np.any((ratio<.25)|(ratio>4)):
            return {"candidate_written":False,"reason":"Geometry limits","peak_mm":peak,"total_mm":total}
        normals=g.read_acc(pr["attributes"]["NORMAL"])
        normals+=welded_normals(new,old,tri)-welded_normals(old,old,tri);normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-9)
        g.write_acc(pr["attributes"]["POSITION"],new);g.write_acc(pr["attributes"]["NORMAL"],normals.astype("<f4"))
    g.save(out)
    return {"candidate_written":True,"region":region,"peak_mm":peak,"total_mm":total}

# Conservative search from narrow to broader support. All parameters are generic.
TRIALS={"eyes":((.25,.15,.09),(.25,.25,.08),(.45,.65,.09)),
        "lower":((.12,.4,.10),(.22,.4,.10),(.45,.5,.12)),
        "mouth":((.15,.4,.08),(.24,.4,.08),(.35,.15,.09)),
        "nose":((.35,.65,.10),(.15,.2,.08))}
def score(q,region):
    groups={"eyes":("left_eye","right_eye"),"lower":("oval","lips"),"mouth":("lips",),"nose":("nose",)}[region]
    if q.get("status")!="MEASURED":return float("inf")
    return sum(q[n]["groups"][g]["rmse"] for n in ("color","clay") for g in groups)/(2*len(groups))
