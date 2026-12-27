"""Check the frozen Luna experiment. No aesthetic acceptance criteria."""

import csv
import hashlib
import json
import math
from pathlib import Path

lab = Path(__file__).resolve().parent
v5 = lab / "strict/glb/ai-fit/v2/v3/v4/v5"
v6 = v5 / "v6"


def require(condition, message):
    if not condition:
        raise ValueError(message)


for model, expected in [
    (
        v6 / "Luna-arc-v6.glb",
        "040c443bd75b6e1e5c704a481c33fe36729e6396a2c3085d0cf083d28cfff0bf",
    ),
    (
        v6 / "release-check/candidate.glb",
        "fb29930e789384ef159a0f85a80d5a1a6f1c35b3a94c1badddd4e38a73282ad9",
    ),
]:
    require(
        hashlib.sha256(model.read_bytes()).hexdigest() == expected,
        f"Unexpected model digest: {model}",
    )
stats = json.loads((v5 / "errors-mm.json").read_text())
with (v5 / "sections-mm.csv").open() as f:
    rows = list(csv.DictReader(f))
require(
    {(int(r["x_mm"]), float(r["height_from_1505_mm"])) for r in rows}
    == {(x, h / 2) for x in [-35, -30, -25, 25, 30, 35] for h in range(-20, 21)}
    and len(rows) == 246,
    "Missing or repeated samples",
)
for version, expected in [(4, 1.1522513), (5, 0.4151554)]:
    error = math.sqrt(
        sum((float(r[f"v{version}_mm"]) - float(r["reference_mm"])) ** 2 for r in rows)
        / len(rows)
    )
    require(
        abs(error - expected) < 1e-5
        and abs(error - stats[f"Luna V{version}"]["six_rmse"]) < 1e-8,
        f"V{version} depth mismatch",
    )
mouth = json.loads((v6 / "mouth.json").read_text())
ratios = [
    mouth[k]["gap_px"] / mouth[k]["width_px"] for k in ("idle", "mid", "big", "test")
]
require(
    all(0 <= a < b for a, b in zip(ratios, ratios[1:])),
    "Review mouth landmarks and renders",
)
for figure in [
    lab / "audit/comparison.png",
    v5 / "Luna-V4-V5-overlay.png",
    v6 / "chin-comparison.png",
    v6 / "mouth-comparison.png",
]:
    require(figure.stat().st_size > 0, str(figure))
print("Verified both GLBs, 246 samples per version, mouth opening order and reports.")
