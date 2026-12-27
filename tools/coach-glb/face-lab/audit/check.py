# /// script
# requires-python = ">=3.14"
# dependencies = ["mediapipe==1.5.0","opencv-contrib-python","numpy","scipy","facial-geometry-math==1.0.1","pillow"]
# ///
from pathlib import Path
import sys, hashlib, json
import numpy as np
import cv2
from scipy.ndimage import gaussian_filter1d
from PIL import Image, ImageDraw, ImageFont

D = Path(__file__).resolve().parent
sys.path[:0] = [str(D.parent), str(Path.cwd() / "tools/coach-glb")]
from compare_face import V, mp, detect, read
import face_depth as fd

glb = Path("public/models/luna-v2.glb")
sha = hashlib.sha256(glb.read_bytes()).hexdigest()
assert (
    sha
    == json.loads((D / "glb.json").read_text())["sha256"]
    == json.loads((D.parent / "glb.json").read_text())["sha256"]
)
cfg = V.FaceLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(
        model_asset_path="public/models/face_landmarker.task"
    ),
    output_facial_transformation_matrixes=True,
    min_face_detection_confidence=0.4,
)


def thirds(h, b, n, c):
    v = np.diff([h, b, n, c])
    assert min(v) > 0
    return np.round(100 * v / v.sum(), 2).tolist()


def audit(im, old, m):
    p = detect(m, im)["pts"]
    x, y = p.T
    upper = y[[107, 336, 105, 334]].mean()
    mid = y[[107, 336, 55, 285]].mean()
    n, c = y[2], y[152]
    # Sample the central 10% of outer eye distance. Interpolate hair/skin contrast.
    w = x[263] - x[33]
    cx = round(x[10])
    r = round(w * 0.05)
    v = gaussian_filter1d(im[:, cx - r : cx + r + 1].mean(axis=(1, 2)), w * 0.012)
    lo, hi = round(upper - 0.82 * w), round(upper - 0.18 * w)
    low, high = np.percentile(v[lo:hi], [10, 90])
    assert high - low > 55
    roots = [
        lo + int(np.argmax(v[lo:hi] > low + f * (high - low)))
        for f in [0.25, 0.5, 0.75]
    ]
    return dict(
        hair_band=roots,
        old_hair=old,
        old_brow=upper,
        brow=mid,
        nose=n,
        chin=c,
        original=thirds(old, upper, n, c),
        brow_only=thirds(old, mid, n, c),
        hair_only=thirds(roots[1], upper, n, c),
        both=thirds(roots[1], mid, n, c),
        sensitivity=[thirds(i, mid, n, c) for i in roots],
        equal_upper_middle_hair=2 * mid - n,
    )


imgs = [
    read(D / "original.png"),
    read(D / "clear.png"),
    np.array_split(read(D.parent / "luna-five.png"), 5, axis=1)[2],
]
with V.FaceLandmarker.create_from_options(cfg) as m:
    res = {
        key: audit(im, h, m)
        for key, im, h in zip(["intact", "clear", "ai"], imgs, [530, 530, 220])
    }
# Detect the surface turning toward the eye socket, not a skeletal landmark.
z = fd.depth(*fd.luna(str(glb)))
ys = 3000 * (1.75 - fd.Y)
ridge = []
for offset in [-25, -20, -15, 15, 20, 25]:
    line = gaussian_filter1d(z[:, np.argmin(abs(fd.X * 1000 - offset))], 5)
    ix = np.flatnonzero((ys > 663) & (ys < 715))
    ridge.append(float(ys[ix[np.argmin(np.gradient(np.gradient(line, ys), ys)[ix])]]))
res["surface_turn_y_px"] = ridge
res["glb"] = sha
print(json.dumps(res, indent=1))
(D / "audit.json").write_text(json.dumps(res, indent=2))
out = Image.new("RGB", (1560, 865), "#faf9f5")
draw = ImageDraw.Draw(out)
font = lambda n: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", n)
for i, (key, name) in enumerate(
    [
        ("intact", "GLB   /   original"),
        ("clear", "GLB   /   strands hidden"),
        ("ai", "AI   /   front panel"),
    ]
):
    a = res[key]
    im = Image.fromarray(imgs[i][:, :, ::-1])
    s = 530 / (a["chin"] - a["hair_band"][1])
    u = i * 520
    top = 176
    offset = top - a["hair_band"][1] * s
    im = im.transform(
        (500, 650),
        Image.Transform.AFFINE,
        (1 / s, 0, im.width / 2 - 250 / s, 0, 1 / s, (97 - offset) / s),
        Image.Resampling.BICUBIC,
    )
    out.paste(im, (u + 10, 97))
    draw.text((u + 25, 33), name, font=font(27), fill="#163946")
    for v in [a["old_brow"], a["old_hair"]]:
        y = offset + v * s
        for j in range(32, 484, 12):
            draw.line((u + j, y, u + j + 6, y), fill="#cd542b", width=3)
    levels = [a["hair_band"][1], a["brow"], a["nose"], a["chin"]]
    for v in levels:
        y = offset + v * s
        draw.line((u + 29, y, u + 491, y), fill="#006c70", width=2)
    for j, val in enumerate(a["both"]):
        y = offset + s * (levels[j] + levels[j + 1]) / 2
        draw.rounded_rectangle((u + 15, y - 15, u + 93, y + 15), 5, fill="#143743")
        draw.text((u + 54, y), f"{val:.1f}%", font=font(19), fill="white", anchor="mm")
draw.text(
    (29, 780),
    "Orange dashed    previous estimate                    Teal    hair colour transition, inner brow centre, nose base, chin",
    font=font(23),
    fill="#163946",
)
draw.text(
    (29, 819),
    "Each view is scaled to the same estimated face height. Hairline is approximate.",
    font=font(19),
    fill="#46616b",
)
out.save(D / "comparison.png")
