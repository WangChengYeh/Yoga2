#!/usr/bin/env python3
"""Extract 3D skeletal dance motions from a local video file into Yoga2's dance coordinates.

Outputs:
  1. <out-prefix>_poses.json    — Per-frame chest-local arm vectors ([out, up, forward] for upper & fore),
                                  pelvis/chest/head angles, foot separation, vertical bounce, and 8 farthest-point
                                  signature poses formatted directly for src/coach/roam/dance/arms.js & moves.js.
  2. <out-prefix>_skeleton.jpg  — 2x4 visual contact sheet of the 8 signature poses with MediaPipe 3D skeleton overlay.

Usage:
  python3 scripts/extract-dance-pose.py --video path/to/dance.mp4 --start 10 --end 45 --out out/my_dance
  python3 scripts/extract-dance-pose.py --video path/to/group.mp4 --crop-x 0.36,0.68 --out out/center
"""
import argparse
import json
import math
import os
import sys

import cv2
import mediapipe as mp
import numpy as np


def unit(v):
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-6 else np.zeros(3, dtype=np.float64)


def round3(arr):
    return [round(float(x), 3) for x in arr]


def extract_frame_pose(world_landmarks):
    """Convert MediaPipe 3D world landmarks into Yoga2's chest-local dance pose convention.

    MediaPipe world coords: +X = viewer right (dancer's left when facing camera), +Y = down, +Z = away from camera.
    Yoga2 arm convention (src/coach/roam/dance/arms.js):
      [out, up, forward] where +out is away from torso for each arm, +up is skyward, +forward is in front of chest.
    """
    pts = np.array([[lm.x, -lm.y, -lm.z] for lm in world_landmarks], dtype=np.float64)
    vis = np.array([lm.visibility for lm in world_landmarks], dtype=np.float64)

    ls, rs = pts[11], pts[12]
    le, re = pts[13], pts[14]
    lw, rw = pts[15], pts[16]
    lh, rh = pts[23], pts[24]
    la, ra = pts[27], pts[28]
    nose = pts[0]

    hip_c = 0.5 * (lh + rh)
    sh_c = 0.5 * (ls + rs)
    sh_w = max(float(np.linalg.norm(ls - rs)), 0.15)
    leg_l = max(float(0.5 * (np.linalg.norm(lh - la) + np.linalg.norm(rh - ra))), 0.4)

    # Chest-local orthonormal basis: +X = dancer's left, +Y = torso up, +Z = chest forward
    x_chest = unit(ls - rs)
    y_chest = unit(sh_c - hip_c)
    z_chest = unit(np.cross(x_chest, y_chest))
    x_chest = unit(np.cross(y_chest, z_chest))

    def arm_vec(v, side):
        u = unit(v)
        out = float(np.dot(u, x_chest)) * (1.0 if side == "L" else -1.0)
        up = float(np.dot(u, y_chest))
        fwd = float(np.dot(u, z_chest))
        return round3([out, up, fwd])

    hip_x = unit(lh - rh)
    chest_turn_deg = math.degrees(math.atan2(float(np.dot(np.cross(hip_x, x_chest), y_chest)),
                                             float(np.dot(hip_x, x_chest))))
    chest_fwd_deg = math.degrees(math.atan2(float(z_chest[1]), max(1e-6, float(y_chest[1]))))
    chest_side_deg = math.degrees(math.atan2(float(sh_c[0] - hip_c[0]), max(1e-6, float(sh_c[1] - hip_c[1]))))
    hip_side_deg = math.degrees(math.atan2(float(lh[1] - rh[1]), max(1e-6, float(np.linalg.norm(lh[:2] - rh[:2])))))
    head_side_deg = math.degrees(math.atan2(float(nose[0] - sh_c[0]), max(1e-6, float(nose[1] - sh_c[1]))))

    # Foot positions relative to pelvis (in leg lengths)
    l_foot_x = float((la[0] - hip_c[0]) / leg_l)
    r_foot_x = float((ra[0] - hip_c[0]) / leg_l)
    l_foot_z = float((la[2] - hip_c[2]) / leg_l)
    r_foot_z = float((ra[2] - hip_c[2]) / leg_l)
    level_y = float((hip_c[1] - min(la[1], ra[1])) / leg_l)

    return {
        "vis_min": round(float(np.min(vis[[11, 12, 13, 14, 15, 16, 23, 24, 27, 28]])), 3),
        "arms": {
            "L": {"upper": arm_vec(le - ls, "L"), "fore": arm_vec(lw - le, "L")},
            "R": {"upper": arm_vec(re - rs, "R"), "fore": arm_vec(rw - re, "R")},
        },
        "torso": {
            "chest_turn": round(chest_turn_deg, 1),
            "chest_fwd": round(chest_fwd_deg, 1),
            "chest_side": round(chest_side_deg, 1),
            "hip_side": round(hip_side_deg, 1),
            "head_side": round(head_side_deg, 1),
        },
        "feet": {
            "L": [round(l_foot_x, 3), round(l_foot_z, 3)],
            "R": [round(r_foot_x, 3), round(r_foot_z, 3)],
            "stance_w": round(float(abs(la[0] - ra[0]) / sh_w), 2),
        },
        "level_y": round(level_y, 3),
    }


def select_signature_indices(frames, k=8):
    """Farthest-point sampling in arm-pose space to find the k most distinct signature poses."""
    if len(frames) <= k:
        return list(range(len(frames)))
    feats = np.array([
        f["arms"]["L"]["upper"] + f["arms"]["L"]["fore"] +
        f["arms"]["R"]["upper"] + f["arms"]["R"]["fore"] +
        [f["torso"]["chest_side"] / 30.0, f["level_y"]]
        for f in frames
    ], dtype=np.float64)
    mean_f = feats.mean(axis=0)
    chosen = [int(np.argmax(np.linalg.norm(feats - mean_f, axis=1)))]
    for _ in range(k - 1):
        dists = np.min([np.linalg.norm(feats - feats[i], axis=1) for i in chosen], axis=0)
        chosen.append(int(np.argmax(dists)))
    return sorted(chosen)


def main():
    p = argparse.ArgumentParser(description="Extract 3D dance skeletons from a local video file into Yoga2 coordinates.")
    p.add_argument("--video", required=True, help="Path to local video file (e.g. MP4)")
    p.add_argument("--out", required=True, help="Output prefix (creates <out>_poses.json and <out>_skeleton.jpg)")
    p.add_argument("--start", type=float, default=0.0, help="Start time in seconds")
    p.add_argument("--end", type=float, default=0.0, help="End time in seconds (0 = full video)")
    p.add_argument("--fps", type=float, default=8.0, help="Sampling rate in frames per second (default: 8)")
    p.add_argument("--crop-x", default="", help="Optional horizontal crop x0,x1 in [0,1] (e.g. 0.36,0.68 for center dancer)")
    p.add_argument("--signatures", type=int, default=8, help="Number of farthest-point signature poses (default: 8)")
    args = p.parse_args()

    out_dir = os.path.dirname(os.path.abspath(args.out))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)

    crop_x = None
    if args.crop_x:
        x0, x1 = [float(v) for v in args.crop_x.split(",")]
        crop_x = (max(0.0, min(1.0, x0)), max(0.0, min(1.0, x1)))

    cap = cv2.VideoCapture(args.video)
    if not cap.isOpened():
        sys.exit(f"Could not open video: {args.video}")
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total_frames / src_fps if total_frames else 0.0
    end_t = args.end if args.end > 0 else duration
    step = max(1, int(round(src_fps / args.fps)))

    mp_pose = mp.solutions.pose
    mp_draw = mp.solutions.drawing_utils
    frames = []
    drawn_cache = {}

    with mp_pose.Pose(static_image_mode=False, model_complexity=2, smooth_landmarks=True,
                      min_detection_confidence=0.5, min_tracking_confidence=0.5) as pose:
        idx = int(args.start * src_fps)
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        while True:
            t = idx / src_fps
            if end_t > 0 and t > end_t:
                break
            ok, frame = cap.read()
            if not ok:
                break
            if (idx - int(args.start * src_fps)) % step == 0:
                if crop_x:
                    w = frame.shape[1]
                    frame = frame[:, int(w * crop_x[0]):int(w * crop_x[1])].copy()
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                res = pose.process(rgb)
                if res.pose_world_landmarks:
                    rec = extract_frame_pose(res.pose_world_landmarks.landmark)
                    rec["t"] = round(t, 3)
                    frames.append(rec)
                    small = cv2.resize(frame, (240, int(240 * frame.shape[0] / max(1, frame.shape[1]))))
                    if res.pose_landmarks:
                        mp_draw.draw_landmarks(small, res.pose_landmarks, mp_pose.POSE_CONNECTIONS)
                    cv2.putText(small, f"t={t:.2f}s", (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
                    drawn_cache[len(frames) - 1] = small
            idx += 1
    cap.release()

    if not frames:
        sys.exit("No poses detected in video.")

    good = [i for i, f in enumerate(frames) if f["vis_min"] >= 0.45] or list(range(len(frames)))
    sub = [frames[i] for i in good]
    sig_local = select_signature_indices(sub, k=args.signatures)
    sig_indices = [good[i] for i in sig_local]
    signatures = [frames[i] for i in sig_indices]

    json_path = f"{args.out}_poses.json"
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump({
            "source": os.path.abspath(args.video),
            "fps": args.fps,
            "crop_x": crop_x,
            "frame_count": len(frames),
            "signatures": signatures,
            "frames": frames,
        }, fh, ensure_ascii=False, indent=2)

    tiles = [drawn_cache[i] for i in sig_indices if i in drawn_cache]
    if tiles:
        h = max(im.shape[0] for im in tiles)
        w = max(im.shape[1] for im in tiles)
        cols = min(4, len(tiles))
        rows = math.ceil(len(tiles) / cols)
        sheet = np.full((rows * h, cols * w, 3), 24, dtype=np.uint8)
        for k, im in enumerate(tiles):
            r, c = divmod(k, cols)
            sheet[r * h:r * h + im.shape[0], c * w:c * w + im.shape[1]] = im
        cv2.imwrite(f"{args.out}_skeleton.jpg", sheet, [cv2.IMWRITE_JPEG_QUALITY, 90])

    print(f"Extracted {len(frames)} frames ({len(signatures)} signature poses) -> {json_path}")


if __name__ == "__main__":
    main()
