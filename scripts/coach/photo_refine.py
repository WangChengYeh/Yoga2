"""Bounded, deterministic refinement of an existing photo coach; no AI executable code."""
import numpy as np
from photo_coach import GLB, smooth, welded_normals
from fit_photo_coach import model_landmarks, project

# All magnitudes are normalized [-1,1]. Positive means increase the named quantity.
PARAMS = ("jaw_width", "mouth_width", "lip_opening", "mouth_height",
          "nose_width", "nose_depth", "chin_depth", "chin_height", "eye_opening")
PARTS = ((5,0),(5,1),(5,4),(2,0))
LANDMARK_PARTS=((3,0),(3,0),(5,0),(5,0),(5,1),(5,1),(5,1),(5,1),(5,0))
MIN_IMPROVEMENT=.0005

def validate_edits(edits):
    if not isinstance(edits,dict) or not edits or any(k not in PARAMS for k in edits):
        raise ValueError("Refinement requires known parameters")
    for v in edits.values():
        if isinstance(v,bool) or not isinstance(v,(int,float)) or not np.isfinite(v) or abs(v)>1:
            raise ValueError("Refinement magnitudes must be finite and in [-1,1]")
    return {k:float(v) for k,v in edits.items() if abs(v)>1e-6}

def deform(points, edits):
    p=points.astype(float).copy(); x,y,z=p.T.copy();a=abs(x)
    front=smooth((z-.095)/.045)
    def g(cx,cy,sx,sy):
        return np.exp(-((a-cx)/sx)**2-((y-cy)/sy)**2)*front
    def v(key):return edits.get(key,0.)
    p[:,0]+=v("jaw_width")*.075*x*g(0,1.615,.065,.043)
    p[:,0]+=v("mouth_width")*.10*x*g(0,1.646,.046,.026)
    p[:,1]+=v("lip_opening")*.003*np.tanh((y-1.644)/.007)*g(0,1.644,.032,.023)
    p[:,1]+=v("mouth_height")*.004*g(0,1.645,.045,.03)
    p[:,0]+=v("nose_width")*.12*x*g(.012,1.673,.021,.022)
    p[:,2]+=v("nose_depth")*.004*g(0,1.678,.026,.026)
    p[:,2]+=v("chin_depth")*.004*g(0,1.609,.04,.019)
    p[:,1]+=v("chin_height")*.004*g(0,1.603,.043,.023)
    p[:,1]+=v("eye_opening")*.18*(y-1.716)*g(.0305,1.716,.018,.015)
    return p.astype("<f4")

def primitive(g,part):
    return g.j["meshes"][part[0]]["primitives"][part[1]]

def positions(g,part):
    return g.read_acc(primitive(g,part)["attributes"]["POSITION"])

def landmark_ids(model):
    g=GLB(model,require_base=False); pts=model_landmarks(model)
    return [(part,int(np.argmin(np.linalg.norm(positions(g,part)-q,axis=1)))) for part,q in zip(LANDMARK_PARTS,pts)]

def landmark_points(g,keys):
    return np.asarray([positions(g,part)[i] for part,i in keys])

def errors(pts,target,cam):
    return np.linalg.norm(project(pts,cam)-target,axis=1)/np.linalg.norm(target[1]-target[0])

def candidate(model, anchor, ids, target, cam, edits, output):
    """Evaluate signed proposals with the same camera and vertex IDs in all rounds.
    Write only the best safe candidate, never mutate the retained source model.
    """
    edits=validate_edits(edits)
    source=GLB(model,require_base=False);initial=GLB(anchor,require_base=False)
    base=errors(landmark_points(source,ids),target,cam)
    rmse=lambda e:float(np.sqrt(np.mean(e**2)))
    baseline=rmse(base);best=None
    trials=[]
    for scale in (1.,.75,.5,.25):
        delta={k:v*scale for k,v in edits.items()}
        g=GLB(model,require_base=False);peak=0.;total=0.;reason=None
        for part in PARTS:
            pr=primitive(g,part);old=positions(g,part);new=deform(old,delta)
            peak=max(peak,float(np.max(np.linalg.norm(new-old,axis=1))*1000))
            total=max(total,float(np.max(np.linalg.norm(new-positions(initial,part),axis=1))*1000))
            if peak>8 or total>12:reason="displacement_limit";break
            tri=g.read_acc(pr["indices"]).reshape(-1,3)
            a=old[tri];b=new[tri]
            n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
            norms=np.linalg.norm(n,axis=1);valid=norms>1e-9
            ratio=np.linalg.norm(m[valid],axis=1)/norms[valid]
            if np.any(np.sum(n[valid]*m[valid],axis=1)<=0) or np.any((ratio<.25)|(ratio>4)):
                reason="triangle_flip_or_distortion";break
            norm=g.read_acc(pr["attributes"]["NORMAL"])
            norm+=welded_normals(new,old,tri)-welded_normals(old,old,tri)
            norm/=np.maximum(np.linalg.norm(norm,axis=1)[:,None],1e-9)
            g.write_acc(pr["attributes"]["POSITION"],new)
            g.write_acc(pr["attributes"]["NORMAL"],norm.astype("<f4"))
        if reason:
            trials.append({"scale":scale,"rejected":reason});continue
        e=errors(landmark_points(g,ids),target,cam);score=rmse(e)
        trials.append({"scale":scale,"rmse":score,"max_point_regression":float(np.max(e-base))})
        # Require meaningful improvement and veto a large regression in any individual landmark.
        if score>baseline-MIN_IMPROVEMENT or np.max(e-base)>.025:continue
        if best is None or score<best[0]:best=(score,g,delta,peak,total,e)
    result={"before_rmse":baseline,"trials":trials,"candidate_written":False}
    if best:
        score,g,delta,peak,total,e=best
        g.save(output)
        result.update(candidate_written=True,after_rmse=score,applied_edits=delta,max_displacement_mm=peak,
                      cumulative_displacement_mm=total,point_errors=e.tolist(),baseline_point_errors=base.tolist())
    return result
