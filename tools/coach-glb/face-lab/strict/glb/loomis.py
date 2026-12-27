"""Regenerate jaw landmarks for the three historical front views."""

from pathlib import Path
import json
from compare_face import V, detect, mp, read

folder = Path(__file__).resolve().parent
config = V.FaceLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(
        model_asset_path="public/models/face_landmarker.task"
    ),
    output_facial_transformation_matrixes=True,
    min_face_detection_confidence=0.4,
)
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
with V.FaceLandmarker.create_from_options(config) as detector:
    lines = []
    for path in [
        folder.parent.parent / "front.png",
        folder / "front.png",
        folder / "Luna-AI.png",
    ]:
        lines.append(detect(detector, read(path))["pts"][jaw].tolist())
    (folder / "jaw.json").write_text(json.dumps(lines))
