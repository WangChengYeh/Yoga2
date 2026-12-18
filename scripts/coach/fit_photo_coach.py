"""Fit a local photo's manually annotated landmarks to a generated photo coach.

This is a weak-perspective 2D fit, not a measurement of unseen 3D depth.
The output's five corrections can be passed to photo_coach.py --adjustment.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from photo_coach import GLB, fit_adjustment

NAMES = ("image_left_eye", "image_right_eye", "nose_tip", "nose_base",
         "image_left_mouth", "image_right_mouth", "upper_lip", "lower_lip", "chin")
WEIGHTS = np.array([1, 1, 1, .65, .9, .9, .7, .8, .8])
ORIGIN = np.array([0, 1.7185, .146632])

def model_landmarks(path):
    glb = GLB(path, require_base=False)
    try:
        body = glb.j["meshes"][5]["primitives"]
        p = glb.read_acc(body[0]["attributes"]["POSITION"])
        lip = glb.read_acc(body[1]["attributes"]["POSITION"])
        eye = glb.read_acc(glb.j["meshes"][3]["primitives"][0]["attributes"]["POSITION"])
    except (KeyError, IndexError, ValueError) as exc:
        raise ValueError("Model does not match the photo-coach topology") from exc
    if p.shape != (12096, 3) or lip.shape != (459, 3) or eye.shape != (1076, 3):
        raise ValueError("Model does not match the photo-coach topology")
    def closest(vertices, q):
        return vertices[np.argmin(np.linalg.norm(vertices - q, axis=1))]
    return np.array([
        closest(eye, [-.030751, 1.718505, .146632]),
        closest(eye, [.030751, 1.718505, .146632]),
        closest(p, [0, 1.678, .169]), closest(p, [0, 1.668, .151]),
        closest(lip, [-.032, 1.652, .142]), closest(lip, [.032, 1.652, .142]),
        closest(lip, [0, 1.653, .153]), closest(lip, [0, 1.635, .149]),
        closest(p, [0, 1.603, .135])
    ], float)

def project(points, camera):
    yaw, pitch, roll, log_scale, tx, ty = camera
    xyz = Rotation.from_euler("yxz", [-yaw, pitch, roll], degrees=True).apply(points - ORIGIN)
    return xyz[:, :2] * [np.exp(log_scale), -np.exp(log_scale)] + [tx, ty]

def fit(points, target):
    if points.shape != (len(NAMES), 3) or target.shape != (len(NAMES), 2) or not np.isfinite(points).all() or not np.isfinite(target).all():
        raise ValueError("Invalid model or photo landmarks")
    eye_distance = np.linalg.norm(target[1] - target[0])
    if eye_distance < 10:
        raise ValueError("Photo eye points too close; use pixel coordinates on a head crop")
    scale = eye_distance / .0615
    tx, ty = target[:2].mean(axis=0)
    init = [20, 0, 0, np.log(scale), tx, ty]
    low = [-65, -25, -20, np.log(scale * .5), tx-eye_distance, ty-eye_distance]
    high = [65, 25, 20, np.log(scale * 2), tx+eye_distance, ty+eye_distance]
    loss_scale = max(2., eye_distance * .06)
    def err(pts, cam):
        return ((project(pts, cam) - target) * WEIGHTS[:, None]).reshape(-1)
    base = least_squares(lambda c: err(points, c), init, bounds=(low, high), loss="soft_l1", f_scale=loss_scale)
    # Strong bounded regularization keeps guessed depth/shape from overfitting one picture.
    regular = np.array([50, 35, 1800, 1800, 35]) * eye_distance / 164
    def residual(x):
        return np.r_[err(fit_adjustment(points, x[6:]), x[:6]), x[6:] * regular]
    opt = least_squares(residual, np.r_[base.x, [0]*5],
                        bounds=(low+[-.15,-.20,-.008,-.008,-.15], high+[.30,.20,.008,.008,.15]),
                        loss="soft_l1", f_scale=loss_scale)
    before = project(points, base.x)
    after = project(fit_adjustment(points, opt.x[6:]), opt.x[:6])
    rmse = lambda a: float(np.sqrt(np.mean(np.sum((a-target)**2,axis=1))))
    # Never recommend a fit that worsens the unweighted training error.
    if rmse(after) > rmse(before):
        after = before
        opt.x[:6] = base.x
        opt.x[6:] = 0
    return {"landmarks": list(NAMES), "shape": opt.x[6:].tolist(), "camera": opt.x[:6].tolist(),
            "baseline_rmse_px": rmse(before), "fitted_rmse_px": rmse(after),
            "baseline_projection_px": before.tolist(), "fitted_projection_px": after.tolist(),
            "identity_status": "UNVERIFIED_REVIEW_REQUIRED", "metric": "same-view manually annotated training landmarks; not independent identity verification"}

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--landmarks", required=True, type=Path, help="local JSON mapping landmark names to [x,y] pixels")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        if args.output.resolve() in (args.model.resolve(), args.landmarks.resolve()):
            raise ValueError("Output must not overwrite input")
        source = json.loads(args.landmarks.read_text())
        target = np.array([source[name] for name in NAMES], float)
        result = fit(model_landmarks(args.model), target)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, indent=2) + "\n")
        print(json.dumps({k: result[k] for k in ("shape", "baseline_rmse_px", "fitted_rmse_px", "identity_status")}, indent=2))
    except (OSError, ValueError, KeyError) as exc:
        parser.error(str(exc))
    return 0

if __name__ == "__main__":
    sys.exit(main())
