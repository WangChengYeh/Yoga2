"""Run the real pinned pose model on the repository's picture of Luna.

Only model outputs are generated; the original JPEG is never modified.
The native CPU adapter validates weights/integration, not browser rendering.
"""
import argparse
import hashlib
import json
from pathlib import Path
import time

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision

parser = argparse.ArgumentParser()
parser.add_argument('--image', required=True)
parser.add_argument('--output', required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
source = Path(args.image)
out = Path(args.output)
out.mkdir(parents=True, exist_ok=True)
models = {
    'pose_landmarker_lite.task': '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
}
for name, expected in models.items():
    data = (root / 'public/models' / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Model checksum mismatch: {name}')
original = mp.Image.create_from_file(str(source))
scale = min(1, 512 / max(original.width, original.height))
width, height = max(1, round(original.width * scale)), max(1, round(original.height * scale))
# A small camera-sized frame (long side 512), orientation and aspect kept.
# On a Mac the file is read with a fourth channel, and the model then finds nobody.
rgb = cv2.resize(original.numpy_view()[..., :3], (width, height), interpolation=cv2.INTER_LINEAR)
image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
base = lambda name: mp.tasks.BaseOptions(model_asset_path=str(root / 'public/models' / name))
started = time.perf_counter()
with vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
    base_options=base('pose_landmarker_lite.task'), running_mode=vision.RunningMode.VIDEO,
    num_poses=2, min_pose_detection_confidence=.6,
    min_pose_presence_confidence=.6, min_tracking_confidence=.6,
)) as detector:
    result = detector.detect_for_video(image, 0)
    poses = [[{k: float(getattr(point, k)) for k in ('x', 'y', 'z', 'visibility', 'presence')}
              for point in pose] for pose in result.pose_landmarks]
metadata = {
    'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    'runtime': f'mediapipe-python-{mp.__version__}',
    'models': models, 'width': width, 'height': height,
    'landmarks': poses,
    'metrics': {'elapsedSeconds': time.perf_counter() - started},
}
(out / 'result.json').write_text(json.dumps(metadata, indent=2) + '\n')
print(json.dumps({'frame': [width, height], 'poses': len(poses)}))
