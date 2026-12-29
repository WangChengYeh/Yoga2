"""Add a ten-texel apron outside the UV islands at the waistband."""

from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt
import jpeglib
from weld_seam import prim, read


def pad(g):
    q = prim(g, "Body")
    view = g.j["images"][0]["bufferView"]
    src = g.image(0)
    rgb = np.array(src)
    uv = read(g, q["attributes"]["TEXCOORD_0"]) * src.size
    height = read(g, q["attributes"]["POSITION"])[:, 1]
    faces = read(g, q["indices"]).reshape(-1, 3)
    coverage = Image.new("L", src.size)
    paint = ImageDraw.Draw(coverage)
    for tri in faces:
        paint.polygon(list(map(tuple, uv[tri])), fill=1)
    occupied = np.asarray(coverage) > 0
    area = Image.new("L", src.size)
    paint = ImageDraw.Draw(area)
    for tri in faces[(height[faces].min(1) < 0.99) & (height[faces].max(1) > 0.935)]:
        paint.polygon(list(map(tuple, uv[tri])), fill=1)
    band = np.asarray(area) > 0
    out = rgb.copy()
    # Only reach unoccupied texels whose nearest chart belongs to the shorts.
    for y in range(0, len(rgb), 256):
        a = max(0, y - 12)
        b = y + 268
        if not band[a:b].any():
            continue
        d, (v, u) = distance_transform_edt(~occupied[a:b], return_indices=True)
        mask = (d > 0) & (d <= 10) & band[a:b][v, u] & (rgb[a:b][v, u, 0] < 120)
        out[a:b][mask] = rgb[a:b][v[mask], u[mask]]
    # Preserve the original coefficients of every unedited block as in #2371.
    with TemporaryDirectory() as tmp:
        old, painted, result = [
            Path(tmp) / s for s in ("old.jpg", "painted.jpg", "result.jpg")
        ]
        old.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(old))
        Image.fromarray(out).save(painted, qtables=src.quantization, subsampling=0)
        new = jpeglib.read_dct(str(painted))
        changed = (
            (out != rgb).any(2).reshape(len(rgb) // 8, 8, len(rgb) // 8, 8).any((1, 3))
        )
        assert changed.any()
        for name in ("Y", "Cb", "Cr"):
            getattr(jpeg, name)[changed] = getattr(new, name)[changed]
        jpeg.write_dct(str(result), flags=["+OPTIMIZE_CODING"])
        g.views[view] = result.read_bytes()
        print("Waistband JPEG blocks:", changed.sum())
