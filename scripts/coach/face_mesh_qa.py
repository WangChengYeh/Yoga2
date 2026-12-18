"""Single-photo adapter for Avatar's unchanged facemesh.py.

The render and source must already share camera, crop and pixel coordinates.
No similarity re-alignment, inferred metric depth, or identity scoring.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import facemesh

GROUPS = {"oval": "FACE_OVAL", "left_eye": "LEFT_EYE", "right_eye": "RIGHT_EYE",
          "left_brow": "LEFT_EYEBROW", "right_brow": "RIGHT_EYEBROW",
          "nose": "NOSE", "lips": "LIPS"}

def detect(image):
    reason = facemesh.available()
    if reason:
        raise RuntimeError(reason)
    rgb = np.asarray(image.convert("RGB"))
    q = facemesh.find(np.ascontiguousarray(rgb[:, :, ::-1]))
    if q is None:
        raise ValueError("MediaPipe could not detect a visible face")
    q = np.asarray(q, float)
    if q.shape != (468, 3) or not np.isfinite(q).all():
        raise ValueError("Invalid MediaPipe landmarks")
    return q[:, :2] * np.array(image.size)

def nine(q):
    # The legacy finder exposes eyelid points but not iris centers.
    eyes = sorted([q[[33, 133, 159, 145]].mean(0),
                   q[[263, 362, 386, 374]].mean(0)], key=lambda x: x[0])
    corners = sorted([q[61], q[291]], key=lambda x: x[0])
    return np.array([*eyes, q[1], q[2], *corners, q[0], q[17], q[152]])

def source_landmarks(photo, hint):
    """AI is only the crop hint; the measured coordinates come from MediaPipe."""
    with Image.open(photo) as im:
        eye = np.linalg.norm(hint[1]-hint[0])
        cx, cy = hint.mean(0)
        x0, y0 = max(0, int(cx-2*eye)), max(0, int(cy-2*eye))
        x1, y1 = min(im.width, int(cx+2*eye)), min(im.height, int(cy+2*eye))
        crop = im.crop((x0, y0, x1, y1))
        if min(crop.size) < 32:
            raise ValueError("Face crop too small")
        q = detect(crop) + [x0, y0]
    result = nine(q)
    if np.linalg.norm(result[1]-result[0]) < 20:
        raise ValueError("MediaPipe face too small")
    if np.linalg.norm(result[:2].mean(0)-hint[:2].mean(0)) > .6*eye:
        raise ValueError("MediaPipe face differs from selected subject")
    return result

def metrics(source, render):
    eye = float(np.linalg.norm(nine(source)[1]-nine(source)[0]))
    if eye < 10:
        raise ValueError("Face too small for QA")
    delta = (render-source)/eye
    dist = np.linalg.norm(delta, axis=1)
    def stats(ids):
        d = dist[ids]
        return {"count":len(ids),"rmse":float(np.sqrt(np.mean(d*d))),
                "p90":float(np.percentile(d,90))}
    groups = {k:stats(facemesh.POINTS[v]) for k,v in GROUPS.items()}
    ids = facemesh.POINTS["FACE_OVAL"]
    groups["oval"]["width_delta"] = float((np.ptp(render[ids,0])-np.ptp(source[ids,0]))/eye)
    return {"all":stats(np.arange(468)), "groups":groups}

def compare_aligned(sheet, overlay):
    """Read the three equal-size panels produced by aligned_comparison."""
    sheet, overlay = Path(sheet), Path(overlay)
    with Image.open(sheet) as im:
        if im.width % 3 or im.height <= 32:
            raise ValueError("Invalid three-panel alignment")
        w, h = im.width//3, im.height
        panels = [im.crop((i*w,32,(i+1)*w,h)).convert("RGB") for i in range(3)]
    result = {"backend":facemesh.version(),"units":"source eye distance",
              "status":"UNMEASURED","overlay":str(overlay)}
    points = []
    for name, panel in zip(("source","color","clay"),panels):
        try:
            q=detect(panel)
        except (ValueError, RuntimeError) as exc:
            result[name]={"status":"UNMEASURED","reason":str(exc)}
            points.append(None)
        else:
            points.append(q)
            result[name]={"status":"MEASURED"}
    canvas=Image.new("RGB",(w*3,h),"white");draw=ImageDraw.Draw(canvas)
    for i,(name,panel,q) in enumerate(zip(("source","color","clay"),panels,points)):
        canvas.paste(panel,(i*w,32))
        draw.text((i*w+8,10),name.upper()+" / "+result[name]["status"],fill="black")
        if q is None:continue
        for group in GROUPS.values():
            color="#00ffff" if group=="FACE_OVAL" else "#ffe500"
            for a,b in facemesh.EDGES[group]:
                draw.line([tuple(q[a]+[i*w,32]),tuple(q[b]+[i*w,32])],fill=color,width=2)
    canvas.save(overlay,quality=95)
    if points[0] is not None:
        for i,name in enumerate(("color","clay"),1):
            if points[i] is not None:
                result[name].update(metrics(points[0],points[i]))
    if all(q is not None for q in points):
        result["status"]="MEASURED"
    result["geometry_score"] = geometry_score(result)
    return result

def geometry_score(report):
    """Provisional engineering fit score, not identity or human appearance rating.

    0% eye-normalized error = 100; 2% = 90; 20% or more = 0.
    Both render types matter, with 70% whole-face and 30% equal-weight regions.
    """
    missing={"status":"UNMEASURED","score":None,"target":90,"human_quality_score":None}
    if report.get("status")!="MEASURED":return missing
    try:
        def value(v):
            x=float(v)
            if not np.isfinite(x) or x<0:raise ValueError("Invalid error")
            return x
        all_errors=[value(report[n]["all"]["rmse"]) for n in ("color","clay")]
        regions={g:sum(value(report[n]["groups"][g]["rmse"]) for n in ("color","clay"))/2 for g in GROUPS}
    except (KeyError,TypeError,ValueError):return missing
    error=.7*np.mean(all_errors)+.3*np.mean(list(regions.values()))
    rating=lambda v:round(float(np.clip(100-500*v,0,100)),2)
    total=rating(error)
    return {"status":"MEASURED","score":total,"target":90,"geometry_target_met":total>=90,
            "whole_face":{n:rating(v) for n,v in zip(("color","clay"),all_errors)},
            "regions":{g:rating(v) for g,v in regions.items()},
            "method":"geometry-v1: 100 - 500 * weighted eye-normalized RMSE, clipped 0..100",
            "human_quality_score":None}

def non_regression(previous, candidate):
    """Require measurable render geometry without material regional regression."""
    if previous.get("status")!="MEASURED" or candidate.get("status")!="MEASURED":
        return False
    for name in ("color","clay"):
        a,b=previous[name],candidate[name]
        if b["all"]["rmse"] > a["all"]["rmse"]+.002:
            return False
        if b["groups"]["oval"]["p90"] > a["groups"]["oval"]["p90"]+.002:
            return False
        if any(b["groups"][g]["rmse"] > a["groups"][g]["rmse"]+.025 for g in GROUPS):
            return False
    return True

def improves(previous, candidate):
    """Also require meaningful oval or whole face improvement."""
    if not non_regression(previous,candidate):return False
    return any(candidate[n]["groups"]["oval"]["rmse"] < previous[n]["groups"]["oval"]["rmse"]-.0005
               or candidate[n]["all"]["rmse"] < previous[n]["all"]["rmse"]-.0005 for n in ("color","clay"))
