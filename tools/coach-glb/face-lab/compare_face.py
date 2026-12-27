# /// script
# requires-python = ">=3.14"
# dependencies = ["mediapipe==1.5.0","opencv-contrib-python","numpy","scipy","facial-geometry-math==1.0.1","pillow"]
# ///
"""Compare an equal-column, left-facing to right-facing contact sheet with Luna."""

import argparse, hashlib, json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np
import mediapipe as mp
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation
import facial_geometry_math as geo

D = Path(__file__).resolve().parent
V = mp.tasks.vision


def detect(detector, image):
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    result = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
    if not result.facial_transformation_matrixes:
        return None
    mat = result.facial_transformation_matrixes[0]
    yaw, pitch, roll = Rotation.from_matrix(mat[:3, :3]).as_euler("YXZ", degrees=True)
    pts = (
        np.array([[p.x, p.y] for p in result.face_landmarks[0][:468]])
        * image.shape[1::-1]
    )
    return dict(yaw=float(yaw), pitch=float(pitch), roll=float(roll), pts=pts)


def pose(r):
    return None if r is None else {k: round(r[k], 2) for k in ("yaw", "pitch", "roll")}


def read(path):
    im = cv2.imread(str(path))
    if im is None:
        raise ValueError(f"Cannot read {path}")
    return im


def aligned(r):
    """Eye-centred, eye-line horizontal, one outer-canthus span as unit."""
    p = r["pts"]
    center = (p[33] + p[263]) / 2
    size = geo.distance_2d(p[33], p[263])
    if size < 30:
        raise ValueError("Eye span too small")
    angle = geo.compute_head_roll_rad(p[33], p[263])
    return (
        np.array(
            [geo.derotate_point_2d(pt, angle, (0, 0)) for pt in (p - center) / size]
        ),
        center,
        size,
        angle,
    )


def metrics(r, hair):
    a, center, size, angle = aligned(r)
    x, y = a.T
    eye = (x[263] - x[362] + x[133] - x[33]) / 2
    width = x[454] - x[234]
    if min(eye, width) < 1e-5:
        raise ValueError("Invalid eye or cheek landmarks")
    brow = y[[107, 336, 55, 285]].mean()
    jaw = [
        234,
        93,
        132,
        58,
        172,
        136,
        150,
        149,
        176,
        148,
        152,
        377,
        400,
        378,
        379,
        365,
        397,
        288,
        361,
        323,
        454,
    ]
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(a[jaw], axis=0), axis=1))]
    path = PchipInterpolator(t, a[jaw])(np.linspace(0, t[-1], 101))
    edges = np.diff(path, axis=0)
    angles = np.degrees(np.diff(np.unwrap(np.arctan2(edges[:, 1], edges[:, 0]))))
    result = {
        "five.width": width / eye,
        "five.gap": (x[362] - x[133]) / eye,
        "loomis.brow_to_nose_over_lower": (y[2] - brow) / (y[152] - y[2]),
        "loomis.axis_range_pct_width": np.ptp(x[[10, 168, 2, 152]]) / width * 100,
        "reilly.arc_over_width": np.linalg.norm(edges, axis=1).sum() / width,
        "reilly.turn_p90_deg": np.percentile(abs(angles), 90),
        "surface.nose_in_eyes": (x[327] - x[98]) / eye,
        "surface.mouth_in_eyes": (x[291] - x[61]) / eye,
    }
    for k, v in enumerate(np.diff(x[[234, 33, 133, 362, 263, 454]]) / eye, 1):
        result[f"five.segment{k}"] = v
    if hair is not None:
        top = (hair - center[1]) / size
        parts = np.diff([top, brow, y[2], y[152]])
        if not np.isfinite(parts).all() or min(parts) <= 0 or hair < 0:
            raise ValueError("Hairline must be above the eyebrows")
        thirds = geo.compute_facial_thirds_balance(*parts)
        for k in ["upper_pct", "middle_pct", "lower_pct"]:
            result["thirds." + k] = thirds[k]
        result["golden.height_over_width"] = (y[152] - top) / width
    return result


def compare(front, model, ai_hair, glb_hair):
    a = metrics(front, ai_hair)
    b = metrics(model, glb_hair)
    rows = {}
    refs = {
        "five.width": 5,
        "five.gap": 1,
        "golden.height_over_width": (1 + 5**0.5) / 2,
    }
    for key in sorted(
        a.keys()
        | b.keys()
        | {
            "golden.height_over_width",
            "thirds.upper_pct",
            "thirds.middle_pct",
            "thirds.lower_pct",
        }
    ):
        ref = (
            100 / 3
            if key.startswith("thirds.")
            else 1
            if key.startswith("five.segment")
            else refs.get(key)
        )
        delta = b[key] - a[key] if key in a and key in b else None
        confidence = (
            "unavailable"
            if delta is None
            else "medium"
            if key.startswith(("five.", "surface."))
            else "low"
        )
        rows[key] = dict(
            ai=a.get(key),
            glb=b.get(key),
            glb_minus_ai=delta,
            drawing_reference=ref,
            confidence=confidence,
        )
    return rows


def check(a, b, target):
    if a is None or b is None:
        return "undetected"
    if abs(target) == 90:
        return "profile_manual_review"
    if target and (a["yaw"] * target <= 0 or b["yaw"] * target <= 0):
        return "wrong_direction"
    if max(abs(a["roll"]), abs(b["roll"])) > 10:
        return "roll_review"
    if abs(a["pitch"] - b["pitch"]) > 5:
        return "pitch_review"
    if not target and max(abs(a["yaw"]), abs(b["yaw"])) > 5:
        return "front_review"
    if abs(a["yaw"] - b["yaw"]) > 3:
        return "yaw_review"
    return "aligned_estimate"


def compare_sheet(sheet, views, task, ai_hair=None, glb_hair=None):
    options = V.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(task)),
        output_facial_transformation_matrixes=True,
        min_face_detection_confidence=0.4,
    )
    rows = []
    result = {"views": rows, "front_metrics": None}
    with V.FaceLandmarker.create_from_options(options) as detector:
        for i, panel in enumerate(np.array_split(read(sheet), 5, axis=1)):
            target = (i - 2) * 45
            ref = read(views / f"spin-{(i - 2) % 8:03}.png")
            a, b = detect(detector, panel), detect(detector, ref)
            status = check(a, b, target)
            row = dict(
                target_deg=target,
                ai_estimate=pose(a),
                glb_estimate=pose(b),
                status=status,
            )
            rows.append(row)
            if status != "aligned_estimate":
                continue
            pa, pb = aligned(a)[0], aligned(b)[0]
            row["offset_pct_eye_span"] = {
                k: float(100 * np.linalg.norm(pa[j] - pb[j]))
                for k, j in [
                    ("nose_base", 2),
                    ("chin", 152),
                    ("upper_lip", 0),
                    ("brow_center", 9),
                ]
            }
            if target == 0:
                result["front_metrics"] = compare(a, b, ai_hair, glb_hair)
    result["accepted_views"] = sum(r["status"] == "aligned_estimate" for r in rows)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--sheet", type=Path, default=D / "luna-five.png")
    parser.add_argument("--glb", type=Path)
    parser.add_argument("--views", type=Path, default=D / "views")
    parser.add_argument("--render", action="store_true")
    parser.add_argument("--ai-hairline", type=float)
    parser.add_argument("--glb-hairline", type=float)
    parser.add_argument("--out", type=Path, default=D / "comparison.json")
    args = parser.parse_args()
    root = args.repo.resolve()
    glb = (args.glb or root / "public/models/luna-v2.glb").resolve()
    views = args.views.resolve()
    sha = hashlib.sha256(glb.read_bytes()).hexdigest()
    if args.render:
        subprocess.run(
            ["node", "tools/coach-glb/render_views.mjs", glb, views, "--spin", "8"],
            cwd=root,
            check=True,
        )
    if json.loads((views / "glb.json").read_text())["sha256"] != sha:
        raise ValueError("Render mismatch. Use --render with a fresh --views folder.")
    result = compare_sheet(
        args.sheet,
        views,
        root / "public/models/face_landmarker.task",
        args.ai_hairline,
        args.glb_hairline,
    )
    result.update(
        glb_sha256=sha,
        sheet_sha256=hashlib.sha256(args.sheet.read_bytes()).hexdigest(),
        hairline_y_px=[args.ai_hairline, args.glb_hairline],
        note="Pose estimates only. References are illustrative, not acceptance criteria. Confidence is qualitative.",
    )
    sys.path.insert(0, str(root / "tools/coach-glb"))
    import face_depth as fd

    z = fd.depth(*fd.luna(str(glb)))
    result["asaro_glb_only"] = {}
    for name, _, height in fd.CUTS:
        for label, sign in [("image_left", -1), ("image_right", 1)]:
            a, b, c = np.interp(
                sign * np.array([20, 35, 50]), 1000 * fd.X, fd.cut(z, height)
            )
            result["asaro_glb_only"][name + "_" + label] = round(
                float(np.degrees(np.arctan2(b - c, 15) - np.arctan2(a - b, 15))), 2
            )
    args.out.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    print(args.out, result["accepted_views"], "/ 5 views usable")
    for row in result["views"]:
        print(row["target_deg"], row["status"])


if __name__ == "__main__":
    main()
