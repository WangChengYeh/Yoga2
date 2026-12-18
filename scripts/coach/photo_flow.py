"""One-photo AI-assisted personal coach, local artifacts and explicit review gates."""
import argparse
import json
import os
import shlex
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, ImageDraw
from photo_coach import build, generate_reference, render_review, GLB, save_clay, fit_adjustment, welded_normals
from fit_photo_coach import fit, project, NAMES, ORIGIN
from scipy.spatial.transform import Rotation
from face_mesh_qa import source_landmarks, compare_aligned, improves, non_regression, geometry_score
import face_appearance_fit as appearance
import glasses_fit
import local_face_fit
import hair_seam
from dense_face_fit import safe_candidate, objective, admissible, TRIALS, LATER_TRIALS
from photo_refine import candidate, landmark_ids, landmark_points, validate_edits, PARAMS

PROMPT = """Analyze the main adult subject in the input image. Return JSON only:
{"usable": true, "glasses": true, "keep_hair": false, "landmarks": { ... }, "warnings": []}.
landmarks are normalized [x,y] in the original EXIF-corrected input image, with image-left/right
meaning left/right as seen in the image. Include these nine keys: """ + ", ".join(NAMES) + """.
Eyes use pupil centers, nose_base is center under nose, lips are outer upper/lower centers.
If the main subject is ambiguous or any landmark is not visible, mark usable false.
Do not invent hidden anatomy. Warnings must describe visibility, lighting, and inferred regions.
keep_hair true if hair style is not visible or not short black hair."""

REVIEW_PROMPT = """Compare the uploaded source photo with the actual GLB five-view render and fitted-camera comparison.
Return JSON only: {"observations": ["visible feature differences"], "uncertain": ["unseen geometry"], "recommendations": ["specific improvements"]}.
Describe observable morphology, glasses, hair, mouth and rendering artifacts; don't assign an identity,
similarity score, PASS or FAIL. The view and lighting differ; unseen body and side shapes are estimates."""

def ai_json(stage, images, prompt):
    """An explicitly configured AI command, or OpenAI vision if already configured.
    Command arguments: stage, request JSON, response JSON. Image paths are local.
    """
    command = os.environ.get("PHOTO_COACH_AI_COMMAND")
    if command:
        with tempfile.TemporaryDirectory(prefix="photo-flow-ai-") as folder:
            req, out = Path(folder)/"request.json", Path(folder)/"response.json"
            req.write_text(json.dumps({"prompt":prompt,"images":[str(Path(p).resolve()) for p in images]}))
            subprocess.run([*shlex.split(command),stage,str(req),str(out)],check=True,timeout=300)
            return json.loads(out.read_text())
    if not os.environ.get("OPENAI_API_KEY"):
        raise ValueError("Configure PHOTO_COACH_AI_COMMAND or OPENAI_API_KEY for AI-assisted analysis")
    import base64
    from openai import OpenAI
    content=[{"type":"input_text","text":prompt}]
    for p in images:
        import io
        with Image.open(p) as im:
            im=ImageOps.exif_transpose(im).convert("RGB");im.thumbnail((2048,2048))
            b=io.BytesIO();im.save(b,format="JPEG",quality=92)
        content.append({"type":"input_image","image_url":"data:image/jpeg;base64,"+base64.b64encode(b.getvalue()).decode()})
    model=os.environ.get("PHOTO_COACH_VISION_MODEL","gpt-4.1-mini")
    response=OpenAI(timeout=120,max_retries=0).responses.create(model=model,input=[{"role":"user","content":content}],text={"format":{"type":"json_object"}})
    return json.loads(response.output_text)

def validate_analysis(data, size):
    if not isinstance(data,dict) or data.get("usable") is not True:
        raise ValueError("AI could not reliably locate one visible face")
    if type(data.get("glasses")) is not bool or type(data.get("keep_hair")) is not bool:
        raise ValueError("AI analysis requires boolean glasses and keep_hair")
    try: q=np.asarray([data["landmarks"][k] for k in NAMES],float)
    except (TypeError,KeyError,ValueError) as error: raise ValueError("Missing/invalid landmarks") from error
    if q.shape!=(9,2) or not np.isfinite(q).all() or np.any((q<0)|(q>1)):
        raise ValueError("Landmarks must be finite normalized [x,y]")
    q=q*np.asarray(size)
    d=np.linalg.norm(q[1]-q[0])
    if d<20 or q[0,0]>=q[1,0] or not q[:2,1].mean()<q[2,1]<q[4:6,1].mean()<q[8,1]:
        raise ValueError("Face too small or inconsistent landmark order")
    return q

def guarded_fit(model,target):
    """Single fixed camera for before/after fit. Only accept bounded, non-flipping edits."""
    g=GLB(model,require_base=False)
    ids=landmark_ids(model);points=landmark_points(g,ids);result=fit(points,target)
    cam=np.array(result["camera"]); proposed=np.array(result["shape"])
    eye_dist=float(np.linalg.norm(target[1]-target[0]))
    def metric(q):
        return float(np.sqrt(np.mean(np.sum((project(q,cam)-target)**2,axis=1)))/eye_dist)
    baseline=metric(points)
    best=None
    for scale in (1.,.75,.5,.25):
        delta=proposed*scale
        projected=points.copy()
        editable=[i for i,(part,_) in enumerate(ids) if tuple(part) in ((5,0),(5,1),(5,4),(2,0))]
        projected[editable]=fit_adjustment(points[editable],delta).astype("<f4")
        error=metric(projected)
        if error>=baseline or error>baseline*.995:continue
        changes=[]; max_mm=0.; valid=True
        for mid,i in [(5,0),(5,1),(5,4),(2,0)]:
            pr=g.j["meshes"][mid]["primitives"][i]
            old=g.read_acc(pr["attributes"]["POSITION"]);new=fit_adjustment(old,delta).astype("<f4")
            tri=g.read_acc(pr["indices"]).reshape(-1,3)
            a=old[tri];b=new[tri]
            n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
            nondeg=np.linalg.norm(n,axis=1)>1e-9
            flips=np.any(np.sum(n[nondeg]*m[nondeg],axis=1)<=0)
            local=float(np.max(np.linalg.norm(new-old,axis=1))*1000);max_mm=max(max_mm,local)
            if flips or max_mm>8:valid=False;break
            normal=g.read_acc(pr["attributes"]["NORMAL"])
            normal+=welded_normals(new,old,tri)-welded_normals(old,old,tri)
            normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-9)
            changes.append((pr,new,normal.astype("<f4")))
        if valid and (best is None or error<best[0]):best=(error,max_mm,changes,delta)
    if best:
        error,max_mm,changes,delta=best
        for pr,new,normal in changes:
            g.write_acc(pr["attributes"]["POSITION"],new);g.write_acc(pr["attributes"]["NORMAL"],normal)
        g.save(model)
        return {"accepted":True,"before_normalized_rmse":baseline,"after_normalized_rmse":error,"max_displacement_mm":max_mm,"shape":delta.tolist(),"camera":cam.tolist(),"landmark_ids":ids}
    return {"accepted":False,"before_normalized_rmse":baseline,"after_normalized_rmse":baseline,"camera":cam.tolist(),"landmark_ids":ids,"reason":"No safe improvement"}

def alignment_geometry(photo, target, camera):
    """Shared exact camera/crop for rendering and screen-space deformation."""
    yaw,pitch,roll,log_scale,tx,ty=camera
    rot=Rotation.from_euler("yxz",[-yaw,pitch,roll],degrees=True)
    eye=float(np.linalg.norm(target[1]-target[0]))
    with Image.open(photo) as im:
        cx=float(target[:,0].mean()); top=float(target[:2,1].mean()-1.15*eye)
        box=(max(0,int(cx-1.55*eye)),max(0,int(top)),min(im.width,int(cx+1.55*eye)),min(im.height,int(target[8,1]+.25*eye)))
        crop=im.crop(box).convert("RGB")
    w,h=crop.size
    if min(w,h)<32:raise ValueError("Invalid alignment crop")
    # Scale the observed crop for readable review; retain matching camera magnification.
    zoom=min(4.,850/max(w,h));width,height=max(1,round(w*zoom)),max(1,round(h*zoom))
    scale=np.exp(log_scale);center=np.array([(box[0]+w/2-tx)/scale,(ty-box[1]-h/2)/scale,2.])
    cfg={"width":width,"height":height,"scale":scale*zoom,"position":(ORIGIN+rot.inv().apply(center)).tolist(),"quaternion":rot.inv().as_quat().tolist()}
    return crop, cfg

def aligned_comparison(photo, model, clay, target, camera, output):
    crop,cfg=alignment_geometry(photo,target,camera)
    width,height=cfg["width"],cfg["height"]
    with tempfile.TemporaryDirectory(prefix="photo-flow-alignment-") as tmp:
        tmp=Path(tmp);config=tmp/"camera.json";config.write_text(json.dumps(cfg))
        subprocess.run(["node",str(Path(__file__).with_name("render_photo_alignment.mjs")),str(Path(model).resolve()),str(Path(clay).resolve()),str(config),str(tmp)],check=True,timeout=150)
        sheet=Image.new("RGB",(width*3,height+32),"white");d=ImageDraw.Draw(sheet)
        for i,(label,im) in enumerate([("SOURCE (crop)",crop.resize((width,height),Image.Resampling.LANCZOS)),("GLB / COLOR",Image.open(tmp/"color.png")),("GLB / CLAY",Image.open(tmp/"clay.png"))]):
            if im.size!=(width,height):raise ValueError("Alignment image size mismatch")
            sheet.paste(im,(i*width,32));d.text((i*width+8,10),label,fill="black")
        sheet.save(output,quality=94)
    return str(output)

REFINE_PROMPT = """Propose bounded corrections to the existing GLB using the original and its actual renders.
Return JSON only: {"edits": {"parameter": 0.0}, "reason": "observable differences"}.
Use only these parameters: """ + ", ".join(PARAMS) + """.
Magnitude from -1 to +1; positive increases the named feature (height moves upward, depth forward).
Use an empty edits object when no reliable change is visible. Only suggest changes to visible anatomy;
do not invent hidden anatomy or try to identify the person. No code, no similarity score."""

COMPARE_PROMPT = """The inputs are: original photo, previous aligned sheet, candidate aligned sheet,
previous five-view render, candidate five-view render. Compare observable shape and naturalness, including side profile.
Return JSON only: {"preference": "candidate" | "previous" | "uncertain", "reason": "visible evidence"}.
Prefer candidate only for a clear visual improvement without new defects. This is not identity verification;
do not claim a similarity percentage or final acceptance."""

def model_round_paths(model):
    return [model,model.with_name(model.stem+"-clay.glb")]+[model.with_name(model.stem+s) for s in ("-confirm.jpg","-pose-check.jpg","-clay-confirm.jpg","-clay-pose-check.jpg","-face-landmarks.jpg","-aligned.jpg")]

def dense_rounds(photo, output, clay, target, camera, report, max_rounds):
    """Try bounded MediaPipe residual fields, then verify actual GLB renders.
    Intermediate trials retain alignment overlays; every selected best gets
    full color/clay five-view and pose QA. Human appearance review is mandatory.
    """
    best=output;best_clay=clay
    sheet=Path(report["aligned_comparison"]);confirm=Path(report["reviews"][0]["confirm"])
    previous=report["face_mesh"]
    report.update(best_model=str(best),best_clay=str(best_clay),best_aligned=str(sheet),
                  best_confirm=str(confirm),best_face_mesh=previous,dense_rounds=[],
                  dense_status="DISABLED" if not max_rounds else "ROUND_LIMIT")
    if not max_rounds:return
    _,cfg=alignment_geometry(photo,target,camera)
    for number in range(1,max_rounds+1):
        candidates=[]
        for trial,(strength,sigma,cw,mg) in enumerate(TRIALS if number==1 else LATER_TRIALS,1):
            model=output.with_name(output.stem+f"-dense-{number:02d}-{trial}.glb")
            paths=model_round_paths(model)
            if any(p.exists() for p in paths):raise ValueError("Dense outputs already exist")
            record={"round":number,"trial":trial,"model":str(model),"accepted":False,
                    "strength":strength,"sigma":sigma,"color_weight":cw,"mouth_gain":mg}
            report["dense_rounds"].append(record)
            record["geometry"]=safe_candidate(best,output,sheet,cfg,model,strength,sigma=sigma,color_weight=cw,mouth_gain=mg)
            if not record["geometry"]["candidate_written"]:
                record["reason"]="Unsafe geometry";continue
            new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
            aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
            record.update(clay=str(new_clay),aligned=str(aligned))
            record["face_mesh"]=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
            if admissible(previous,record["face_mesh"]):
                record["objective"]=objective(record["face_mesh"]);candidates.append(record)
            else:record["reason"]="Measured regression or no meaningful improvement"
        for record in sorted(candidates,key=lambda r:r["objective"]):
            reviews=[render_review(Path(record[k])) for k in ("model","clay")]
            record["reviews"]=reviews
            if any(r["status"]!="PASS" for r in reviews):
                record["reason"]="Render/pose regression";continue
            opinion=ai_json("compare",[photo,sheet,Path(record["aligned"]),confirm,Path(reviews[0]["confirm"])],COMPARE_PROMPT)
            if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
                raise ValueError("Invalid dense visual comparison")
            record["visual_comparison"]=opinion
            if opinion["preference"]!="candidate":
                record["reason"]="Visual improvement not established";continue
            best=Path(record["model"]);best_clay=Path(record["clay"]);sheet=Path(record["aligned"])
            previous=record["face_mesh"];confirm=Path(reviews[0]["confirm"]);record["accepted"]=True
            report.update(best_model=str(best),best_clay=str(best_clay),best_aligned=str(sheet),
                          best_confirm=str(confirm),best_face_mesh=previous)
            break
        else:
            report["dense_status"]="NO_SAFE_IMPROVEMENT";break

def refine_rounds(photo, output, clay, target, camera, report, max_rounds):
    """Retain every rendered candidate; only advance the best pointer after both gates."""
    best=Path(report.get("best_model",output));best_aligned=Path(report.get("best_aligned",report["aligned_comparison"]));best_confirm=Path(report.get("best_confirm",report["reviews"][0]["confirm"]))
    report["best_model"]=str(best);report["best_clay"]=report.get("best_clay",str(clay));report["best_aligned"]=str(best_aligned);report["best_confirm"]=str(best_confirm)
    report["best_face_mesh"]=report.get("best_face_mesh",report.get("face_mesh"));report["rounds"]=[];report["refinement_status"]="DISABLED" if max_rounds==0 else "ROUND_LIMIT"
    if not max_rounds:return
    ids=report.get("fit",{}).get("landmark_ids") or landmark_ids(output)
    for number in range(1,max_rounds+1):
        record={"round":number,"previous_model":str(best),"accepted":False}
        report["rounds"].append(record)
        try:
            proposal=ai_json("refine",[photo,best_aligned,best_confirm],REFINE_PROMPT+"\nMediaPipe measured differences: "+json.dumps(report["best_face_mesh"]))
            if not isinstance(proposal,dict) or not isinstance(proposal.get("edits"),dict) or not isinstance(proposal.get("reason"),str):
                raise ValueError("Invalid AI refinement proposal")
            record["proposal"]=proposal
            if not proposal["edits"]:
                report["refinement_status"]="NO_PROPOSAL";break
            edits=validate_edits(proposal["edits"])
            model=output.with_name(output.stem+f"-round-{number:02d}.glb")
            paths=model_round_paths(model)
            if any(p.exists() for p in paths):raise ValueError("Refinement outputs already exist")
            fit_result=candidate(best,output,ids,target,camera,edits,model)
            record["geometry"]=fit_result
            if not fit_result["candidate_written"]:
                record["reason"]="No safe geometric improvement";report["refinement_status"]="GEOMETRY_REJECTED";break
            new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
            record["model"]=str(model);record["clay"]=str(new_clay)
            reviews=[render_review(p) for p in (model,new_clay)];record["reviews"]=reviews
            if any(r["status"]!="PASS" for r in reviews):
                record["reason"]="Render/pose regression";report["refinement_status"]="TECHNICAL_REJECTED";break
            aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
            confirm=Path(reviews[0]["confirm"]);record["aligned"]=str(aligned)
            record["face_mesh"]=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
            if not improves(report["best_face_mesh"],record["face_mesh"]):
                record["reason"]="MediaPipe contour/landmark improvement not established";report["refinement_status"]="FACE_MESH_REJECTED";break
            opinion=ai_json("compare",[photo,best_aligned,aligned,best_confirm,confirm],COMPARE_PROMPT)
            if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
                raise ValueError("Invalid AI comparison")
            record["visual_comparison"]=opinion
            if opinion["preference"]!="candidate":
                record["reason"]="Visual improvement not established";report["refinement_status"]="VISUAL_REJECTED";break
            record["accepted"]=True;best=model;best_aligned=aligned;best_confirm=confirm
            report.update(best_model=str(best),best_clay=str(new_clay),best_aligned=str(aligned),best_confirm=str(confirm),best_face_mesh=record["face_mesh"])
        except Exception as exc:
            record["error"]=type(exc).__name__;report["refinement_status"]="ERROR";break

def appearance_rounds(photo, output, target, camera, report, max_rounds):
    """Local appearance optimization, with the same fixed-camera and pose gates."""
    report["appearance_rounds"]=[]
    report["appearance_status"]="DISABLED" if not max_rounds else "REVIEW_REQUIRED"
    if not max_rounds:return
    _,cfg=alignment_geometry(photo,target,camera)
    for stage,measure_fn in (("mouth",appearance.measure),("eye",appearance.eye_measure)):
        best=Path(report["best_model"]);sheet=Path(report["best_aligned"]);confirm=Path(report["best_confirm"])
        previous=report["best_face_mesh"]
        try:before=measure_fn(sheet)
        except (ValueError,RuntimeError) as exc:
            report["appearance_rounds"].append({"stage":stage,"status":"UNMEASURED","reason":str(exc)})
            continue
        candidates=[]
        for trial,strength in enumerate((1.,.7),1):
            model=output.with_name(output.stem+f"-appearance-{stage}-{trial}.glb");paths=model_round_paths(model)
            if any(p.exists() for p in paths):raise ValueError("Appearance outputs already exist")
            rec={"stage":stage,"trial":trial,"before":before,"accepted":False,"model":str(model)}
            report["appearance_rounds"].append(rec)
            try:
                if stage=="mouth":
                    rec["edit"]=appearance.candidate(best,sheet,cfg,model,strength=1.,tooth_gain=strength)
                else:
                    rec["edit"]=appearance.eye_candidate(best,output,sheet,model,strength)
                    if not rec["edit"]["candidate_written"]:
                        rec["reason"]=rec["edit"]["reason"];continue
                new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
                aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
                rec.update(clay=str(new_clay),aligned=str(aligned))
                face=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
                rec["face_mesh"]=face;after=measure_fn(aligned);rec["after"]=after
            except (ValueError,RuntimeError) as exc:
                rec["reason"]=str(exc);continue
            if not non_regression(previous,face):
                rec["reason"]="Face geometry regression";continue
            if stage=="mouth":
                if after["error_ab"]>before["error_ab"]-.5 or after["error_l"]>before["error_l"]+1 or after["error_inner_l75"]>before["error_inner_l75"]+1:
                    rec["reason"]="No safe mouth appearance improvement";continue
                rec["score"]=after["error_ab"]+.5*after["error_inner_l75"]
            else:
                if after["rmse"]>before["rmse"]-.002:
                    rec["reason"]="No safe eye opening improvement";continue
                rec["score"]=after["rmse"]
            candidates.append(rec)
        for rec in sorted(candidates,key=lambda q:q["score"]):
            reviews=[render_review(Path(rec[k])) for k in ("model","clay")];rec["reviews"]=reviews
            if any(r["status"]!="PASS" for r in reviews):
                rec["reason"]="Render/pose regression";continue
            opinion=ai_json("compare",[photo,sheet,Path(rec["aligned"]),confirm,Path(reviews[0]["confirm"])],COMPARE_PROMPT)
            if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
                raise ValueError("Invalid appearance visual comparison")
            rec["visual_comparison"]=opinion
            if opinion["preference"]!="candidate":
                rec["reason"]="Visual improvement not established";continue
            rec["accepted"]=True
            report.update(best_model=rec["model"],best_clay=rec["clay"],best_aligned=rec["aligned"],
                          best_confirm=reviews[0]["confirm"],best_face_mesh=rec["face_mesh"])
            break
    report["appearance_status"]="COMPLETED" if any(r.get("accepted") for r in report["appearance_rounds"]) else "NO_SAFE_IMPROVEMENT"


def glasses_rounds(photo, output, target, camera, report, max_rounds):
    """Bounded accessory-only fit, using held-out photo edges and actual renders."""
    report["glasses_rounds"]=[]
    report["glasses_status"]="DISABLED" if not max_rounds else "NOT_APPLICABLE"
    if not max_rounds or not report.get("analysis",{}).get("glasses"):return
    best=Path(report["best_model"]);sheet=Path(report["best_aligned"]);confirm=Path(report["best_confirm"])
    _,cfg=alignment_geometry(photo,target,camera)
    try:
        plan=glasses_fit.fit(best,sheet,cfg)
        visible=glasses_fit.visibility(best,sheet,cfg)
    except (ValueError,RuntimeError) as exc:
        report["glasses_status"]="UNMEASURED";report["glasses_reason"]=str(exc);return
    report["glasses_status"]="NO_SAFE_IMPROVEMENT"
    for trial,strength in enumerate((1.,.95,.9,.85),1):
        model=output.with_name(output.stem+f"-glasses-{trial}.glb");paths=model_round_paths(model)
        if any(p.exists() for p in paths):raise ValueError("Glasses outputs already exist")
        rec={"trial":trial,"strength":strength,"model":str(model),"accepted":False}
        report["glasses_rounds"].append(rec)
        try:
            rec["edit"]=glasses_fit.candidate(best,sheet,cfg,model,strength,plan=plan)
            if not rec["edit"]["candidate_written"]:rec["reason"]=rec["edit"]["reason"];continue
            new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
            aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
            rec.update(clay=str(new_clay),aligned=str(aligned))
            rec["face_mesh"]=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
            if not non_regression(report["best_face_mesh"],rec["face_mesh"]):
                rec["reason"]="Face landmark regression";continue
            rec["visibility"]=glasses_fit.visibility(model,aligned,cfg)
            if any(a<.8*b for a,b in zip(rec["visibility"]["per_lens"],visible["per_lens"])):
                rec["reason"]="Rendered rim visibility regression";continue
        except (ValueError,RuntimeError) as exc:
            rec["reason"]=str(exc);continue
        reviews=[render_review(Path(rec[k])) for k in ("model","clay")];rec["reviews"]=reviews
        if any(x["status"]!="PASS" for x in reviews):rec["reason"]="Render/pose regression";continue
        opinion=ai_json("compare",[photo,sheet,aligned,confirm,Path(reviews[0]["confirm"])],COMPARE_PROMPT)
        if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
            raise ValueError("Invalid glasses visual comparison")
        rec["visual_comparison"]=opinion
        if opinion["preference"]!="candidate":rec["reason"]="Visual improvement not established";continue
        rec["accepted"]=True
        report.update(best_model=str(model),best_clay=str(new_clay),best_aligned=str(aligned),best_confirm=reviews[0]["confirm"],best_face_mesh=rec["face_mesh"],glasses_status="COMPLETED")
        break


def regional_rounds(photo, output, target, camera, report, max_rounds):
    """Search local regions after accessory fit; preserve prior global gates."""
    report["regional_rounds"]=[]
    report["regional_status"]="DISABLED" if not max_rounds else "NO_SAFE_IMPROVEMENT"
    if not max_rounds:return
    _,cfg=alignment_geometry(photo,target,camera)
    for region,trials in local_face_fit.TRIALS.items():
        best=Path(report["best_model"]);sheet=Path(report["best_aligned"]);confirm=Path(report["best_confirm"])
        prev=report["best_face_mesh"];baseline=local_face_fit.score(prev,region)
        try:eye_before=appearance.eye_measure(sheet)["rmse"] if region=="eyes" else None
        except (ValueError,RuntimeError) as exc:
            report["regional_rounds"].append({"region":region,"reason":str(exc)});continue
        for trial,(strength,weight,sigma) in enumerate(trials,1):
            model=output.with_name(output.stem+f"-regional-{region}-{trial}.glb");paths=model_round_paths(model)
            if any(p.exists() for p in paths):raise ValueError("Regional outputs already exist")
            rec={"region":region,"trial":trial,"accepted":False,"model":str(model),"baseline_score":baseline}
            report["regional_rounds"].append(rec)
            try:
                rec["edit"]=local_face_fit.candidate(best,output,sheet,cfg,model,region,strength,weight,sigma)
                if not rec["edit"]["candidate_written"]:rec["reason"]=rec["edit"]["reason"];continue
                new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
                aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
                rec.update(clay=str(new_clay),aligned=str(aligned))
                q=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
                rec["face_mesh"]=q;rec["score"]=local_face_fit.score(q,region)
                if not non_regression(prev,q) or rec["score"]>=baseline-.0005:
                    rec["reason"]="Regional or global landmark regression";continue
                if region=="nose" and (geometry_score(q)["score"] is None or geometry_score(prev)["score"] is None or geometry_score(q)["score"]<geometry_score(prev)["score"]):
                    rec["reason"]="Overall geometry score regression";continue
                if region=="eyes":
                    rec["eye_before"]=eye_before;rec["eye_after"]=appearance.eye_measure(aligned)["rmse"]
                    if rec["eye_after"]>=eye_before-.002:rec["reason"]="Eye opening not improved";continue
            except (ValueError,RuntimeError) as exc:
                rec["reason"]=str(exc);continue
            reviews=[render_review(Path(rec[k])) for k in ("model","clay")];rec["reviews"]=reviews
            if any(r["status"]!="PASS" for r in reviews):rec["reason"]="Render/pose regression";continue
            opinion=ai_json("compare",[photo,sheet,aligned,confirm,Path(reviews[0]["confirm"])],COMPARE_PROMPT)
            if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
                raise ValueError("Invalid regional visual comparison")
            rec["visual_comparison"]=opinion
            if opinion["preference"]!="candidate":rec["reason"]="Visual improvement not established";continue
            rec["accepted"]=True
            report.update(best_model=str(model),best_clay=str(new_clay),best_aligned=str(aligned),best_confirm=reviews[0]["confirm"],best_face_mesh=q,regional_status="COMPLETED")
            break

def hair_seam_round(photo,output,target,camera,report,max_rounds):
    report["hair_seam_status"]="DISABLED" if not max_rounds else "NOT_APPLICABLE"
    if not max_rounds:return
    best=Path(report["best_model"]);sheet=Path(report["best_aligned"]);confirm=Path(report["best_confirm"])
    model=output.with_name(output.stem+"-hair-seam.glb");paths=model_round_paths(model)
    if any(p.exists() for p in paths):raise ValueError("Hair seam outputs already exist")
    rec={"model":str(model),"accepted":False};report["hair_seam"]=rec
    try:
        rec["edit"]=hair_seam.candidate(best,model)
        if not rec["edit"]["candidate_written"]:rec["reason"]=rec["edit"]["reason"];return
        new_clay=paths[1];save_clay(GLB(model,require_base=False),new_clay)
        aligned=Path(aligned_comparison(photo,model,new_clay,target,camera,paths[-1]))
        rec.update(clay=str(new_clay),aligned=str(aligned))
        q=compare_aligned(aligned,model.with_name(model.stem+"-face-landmarks.jpg"))
        rec["face_mesh"]=q
        if not non_regression(report["best_face_mesh"],q):rec["reason"]="Face landmark regression";return
    except (ValueError,RuntimeError) as exc:
        rec["reason"]=str(exc);return
    reviews=[render_review(Path(rec[k])) for k in ("model","clay")];rec["reviews"]=reviews
    if any(r["status"]!="PASS" for r in reviews):rec["reason"]="Render/pose regression";return
    opinion=ai_json("compare",[photo,sheet,aligned,confirm,Path(reviews[0]["confirm"])],COMPARE_PROMPT)
    if not isinstance(opinion,dict) or opinion.get("preference") not in ("candidate","previous","uncertain") or not isinstance(opinion.get("reason"),str):
        raise ValueError("Invalid hair seam visual comparison")
    rec["visual_comparison"]=opinion
    if opinion["preference"]!="candidate":rec["reason"]="Visual improvement not established";return
    rec["accepted"]=True
    report.update(best_model=str(model),best_clay=str(new_clay),best_aligned=str(aligned),best_confirm=reviews[0]["confirm"],best_face_mesh=q,hair_seam_status="COMPLETED")

def run(photo, output, base, *, reference=None, max_rounds=3):
    if type(max_rounds) is not int or not 0<=max_rounds<=5:raise ValueError("max_rounds must be 0..5")
    photo=Path(photo).resolve();output=Path(output).resolve()
    if output.suffix.lower()!=".glb":raise ValueError("Output must be .glb")
    stem=output.stem
    clay=output.with_name(stem+"-clay.glb")
    ref=Path(reference).resolve() if reference else output.with_name(stem+"-reference.png")
    report_path=output.with_name(stem+"-flow.json")
    paths=[output,clay,report_path]+[output.with_name(stem+s) for s in ("-confirm.jpg","-pose-check.jpg","-clay-confirm.jpg","-clay-pose-check.jpg","-face-landmarks.jpg","-aligned.jpg")]
    if not reference:paths.append(ref)
    for number in range(1,max_rounds+1):
        paths.extend(model_round_paths(output.with_name(stem+f"-round-{number:02d}.glb")))
        for trial in range(1,len(TRIALS)+1):
            paths.extend(model_round_paths(output.with_name(stem+f"-dense-{number:02d}-{trial}.glb")))
    if max_rounds:
        for stage in ("mouth","eye"):
            for trial in (1,2):paths.extend(model_round_paths(output.with_name(stem+f"-appearance-{stage}-{trial}.glb")))
        for trial in (1,2,3,4):paths.extend(model_round_paths(output.with_name(stem+f"-glasses-{trial}.glb")))
        for region,trials in local_face_fit.TRIALS.items():
            for trial in range(1,len(trials)+1):paths.extend(model_round_paths(output.with_name(stem+f"-regional-{region}-{trial}.glb")))
        paths.extend(model_round_paths(output.with_name(stem+"-hair-seam.glb")))
    inputs={photo,Path(base).resolve()}|({ref} if reference else set())
    if len(set(paths))!=len(paths) or inputs.intersection(paths):raise ValueError("Outputs must not overwrite inputs")
    output.parent.mkdir(parents=True,exist_ok=True)
    if any(p.exists() for p in paths):raise ValueError("Use a new output filename; previous rounds are retained")
    report={"technical_status":"FAIL","identity_status":"UNVERIFIED_REVIEW_REQUIRED","stage":"analysis"}
    try:
        with tempfile.TemporaryDirectory(prefix="photo-flow-source-") as tmp:
            normalized=Path(tmp)/"source.jpg"
            with Image.open(photo) as im:
                im=ImageOps.exif_transpose(im).convert("RGB");im.thumbnail((2048,2048));size=im.size;im.save(normalized,quality=95)
            analysis=ai_json("analysis",[normalized],PROMPT)
            target=source_landmarks(normalized,validate_analysis(analysis,size))
            report["analysis"]=analysis;report["stage"]="reference"
            report["reference_provider"]="caller_supplied_estimate" if reference else generate_reference(normalized,ref)
            report["stage"]="build"
            report["build"]=build(base,ref,output,glasses=analysis["glasses"],keep_hair=analysis["keep_hair"])
            report["stage"]="fit"
            report["fit"]=guarded_fit(output,target)
            save_clay(GLB(output,require_base=False),clay)
            report["stage"]="render"
            report["reviews"]=[render_review(p) for p in (output,clay)]
            report["technical_status"]="PASS" if all(r["status"]=="PASS" for r in report["reviews"]) else "FAIL"
            if report["technical_status"]=="PASS":
                report["stage"]="alignment"
                report["aligned_comparison"]=aligned_comparison(normalized,output,clay,target,report["fit"]["camera"],output.with_name(stem+"-aligned.jpg"))
                report["face_mesh"]=compare_aligned(report["aligned_comparison"],output.with_name(stem+"-face-landmarks.jpg"))
                report["stage"]="visual_review"
                if report["face_mesh"]["status"]!="MEASURED":
                    report["stage"]="face_mesh_unmeasured"
                    return report
                report["stage"]="dense_refinement"
                dense_rounds(normalized,output,clay,target,report["fit"]["camera"],report,max_rounds)
                report["stage"]="visual_review"
                try:
                    best_clay_confirm=Path(report["best_clay"]).with_name(Path(report["best_clay"]).stem+"-confirm.jpg")
                    observations=ai_json("review",[normalized,Path(report["best_confirm"]),best_clay_confirm,Path(report["best_aligned"])],REVIEW_PROMPT)
                    if not isinstance(observations,dict) or any(not isinstance(observations.get(k),list) or any(not isinstance(v,str) for v in observations[k]) for k in ("observations","uncertain","recommendations")):
                        raise ValueError("Invalid AI review")
                    report["ai_review"]={k:observations[k] for k in ("observations","uncertain","recommendations")}
                    report["stage"]="refinement"
                    refine_rounds(normalized,output,clay,target,report["fit"]["camera"],report,max_rounds)
                    report["stage"]="appearance_refinement"
                    appearance_rounds(normalized,output,target,report["fit"]["camera"],report,max_rounds)
                    report["stage"]="glasses_refinement"
                    glasses_rounds(normalized,output,target,report["fit"]["camera"],report,max_rounds)
                    report["stage"]="regional_refinement"
                    regional_rounds(normalized,output,target,report["fit"]["camera"],report,max_rounds)
                    report["stage"]="hair_seam"
                    hair_seam_round(normalized,output,target,report["fit"]["camera"],report,max_rounds)
                    report["stage"]="human_review"
                except Exception as error:
                    report["ai_review_error"]=type(error).__name__
    except Exception as error:
        report["error"]=str(error)
    finally:
        report["geometry_score"]=geometry_score(report.get("best_face_mesh",report.get("face_mesh",{})))
        report_path.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--photo",required=True,type=Path);p.add_argument("--output",required=True,type=Path)
    p.add_argument("--base",type=Path,default=Path(__file__).resolve().parents[2]/"public/coaches/man.glb")
    p.add_argument("--reference",type=Path,help="Optional cached AI reference for reproducing a run")
    p.add_argument("--max-rounds",type=int,default=3,help="Bounded automatic refinement rounds (0..5; default 3)")
    a=p.parse_args()
    try:r=run(a.photo,a.output,a.base,reference=a.reference,max_rounds=a.max_rounds)
    except (OSError,ValueError) as e:p.error(str(e))
    print(json.dumps(r,indent=2,ensure_ascii=False))
    return 0 if r["technical_status"]=="PASS" and r["stage"]=="human_review" and r.get("refinement_status")!="ERROR" else 1

if __name__=="__main__":raise SystemExit(main())
