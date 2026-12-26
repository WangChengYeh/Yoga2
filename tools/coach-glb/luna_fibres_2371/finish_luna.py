"""Luna #2371. Comb the crown, ease calf bow and antialias the hems. Units in mm."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

import jpeglib
import numpy as np
from PIL import Image
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.fft import dctn
from scipy.ndimage import map_coordinates, gaussian_filter

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_cheek_2230"))
from finish import Glb, _surface, read, ramp, save_compact, hair_edge, transport
from shorts import _CHARTS


def fibres(x, y, z):
    # Follow the scalp from the part to the knot. A section around the
    # head gives a common comb coordinate across adjacent UV islands.
    axis = 1520 + 0.17 * z - 0.0018 * z * z
    s = x - 2 + 0.045 * (z + 24)
    r = y - axis
    t = 96 * np.arctan2(s, r)
    # Spread from the high central part, then sweep back over the ear.
    t *= 1 - 0.0020 * (z + 8)
    t += 2.8 * np.sin(0.032 * t) * np.cos(0.059 * z) + 0.91 * np.sin(0.053 * t - 0.057 * z)
    t += (
        0.8 * np.sin(0.08 * t + 0.034 * z)
        + 0.44 * np.sin(0.23 * t - 0.05 * z)
        + 0.3 * np.cos(0.43 * t + 0.029 * z)
    )
    # Clumps, finer ribbons, then individual flyaways. Separate length and
    # width scales keep the highlights from reading as parallel stripes.
    rng = np.random.default_rng(2371)
    out = np.zeros_like(x)
    for width, length, amp, skew in (
        (1.25, 22, 3.1, 0.026),
        (0.54, 22, 6.5, 0.041),
        (0.27, 18, 12, -0.017),
        (0.174, 13, 8, 0.029),
    ):
        a = rng.standard_normal((int(550 / width), 24))
        lane = (t + skew * z + 275) / width
        out += amp * map_coordinates(a, [lane, z / length + 10], order=1, mode="nearest")
    return np.clip(out, -20, 27)


def groom(g, head):
    p = 1000 * read(g, head["attributes"]["POSITION"]).astype(float)
    x, y, z = p.T
    lum = np.array(g.image(1).convert("L"))
    sample = _surface(g, p, (y > 1495) & (z > -104))
    cols, rows = sample[:, :2].astype(int).T
    sample = sample[lum[rows, cols] < 105]
    u, v = sample[:, :2].astype(int).T
    x, y, z = sample[:, 2:].T
    shade = lum[v, u].astype(float)
    crown = ramp(1566, 1620, y) * ramp(85, 49, abs(x - 2)) * ramp(-93, -51, z)
    side = ramp(1501, 1525, y) * ramp(42, 75, abs(x - 2)) * ramp(-102, -71, z)
    weight = np.maximum(crown, side) * ramp(81, 52, z) * ramp(85, 50, shade) * ramp(7, 21, shade)
    weight *= np.maximum(ramp(1575, 1621, y), ramp(1, -18, z - hair_edge(y)))
    take = weight > 0.01
    x, y, z, u, v, shade, weight = [q[take] for q in (x, y, z, u, v, shade, weight)]
    # Attenuate the old crisscross detail while preserving the broad light.
    soft = gaussian_filter(np.minimum(lum, 80).astype("f"), 6.2)
    temple = ramp(1600, 1550, y)
    grain = (1.03 + 0.28 * temple) * fibres(x, y, z)
    delta = weight * ((0.69 - 0.40 * temple) * (soft[v, u] - shade) + grain)
    tone = np.zeros_like(lum, dtype=np.float32)
    tone[v, u] = np.clip(delta, 10 - shade, 89 - shade)

    def blocks(m):
        return m.reshape(512, 8, 512, 8).transpose(0, 2, 1, 3)

    tiles = blocks(tone)
    valid = blocks(lum).max((2, 3)) < 97
    j, k = np.nonzero(valid & (abs(tiles).max((2, 3)) > 1))
    view = g.j["images"][1]["bufferView"]
    with TemporaryDirectory() as td:
        orig = Path(td) / "head.jpg"
        dst = Path(td) / "new.jpg"
        orig.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(orig))
        coeff = dctn(tiles[j, k].astype(float), axes=(1, 2), norm="ortho")
        detail = np.rint(coeff / jpeg.qt[0]).astype(np.int16)
        jpeg.Y[j, k] += detail
        jpeg.write_dct(str(dst), flags=["+OPTIMIZE_CODING"])
        print(
            "blocks changed",
            np.any(detail, axis=(1, 2)).sum(),
            "bytes added",
            dst.stat().st_size - len(g.views[view]),
        )
        g.views[view] = dst.read_bytes()
    out = np.array(g.image(1).convert("L"))
    for name, zone in [("crown", y > 1610), ("temple", (y < 1560) & (y > 1520))]:
        good = (weight > 0.8) & zone
        samples = [
            np.mean(abs(m[v[good], u[good]].astype(float) - m[v[good] - 1, u[good]])) for m in (lum, out)
        ]
        print(name, good.sum(), samples)


def calf(p):
    x, y, z = p.T
    # Same lateral shift for every point on a ring. No change to section
    # width, ankle position, patella, bone lengths or weights.
    f = CubicSpline(
        [120, 150, 185, 240, 290, 330, 355, 385, 415, 445],
        [0, 0.45, 1.65, 3.35, 4.8, 5.85, 5.95, 4.33, 1.48, 0],
        bc_type="clamped",
    )
    dx = -np.sign(x - 0.85) * f(np.clip(y, 120, 445))
    dx[(y <= 120) | (y >= 445)] = 0.0  # Keep spline roundoff off the upper body.
    return np.column_stack((dx, np.zeros_like(dx), np.zeros_like(dx)))


def cuffs(g):
    # These eight charts were identified for the original painted shorts.
    rgb = np.array(g.image(0))
    img = rgb.copy()
    for u0, u1, v0, v1 in _CHARTS:
        patch = rgb[v0:v1, u0:u1].astype(float)
        red = patch[:, :, 0]
        h = len(red) - (median_filter(red, size=(5, 1)) > 132)[::-1].argmax(0)
        col = np.arange(len(h))
        assert h.min() >= 7 and h.max() + 7 < len(patch)
        skin = gaussian_filter1d(patch[h - 7, col], 1.35, axis=0)
        cloth = gaussian_filter1d(patch[h + 6, col], 1.35, axis=0)
        row = np.arange(len(red))[:, None] + 0.5
        # Recover fractional edge positions by integrating the original
        # coverage band, rather than rounding its centre to a texel.
        alpha = np.clip((red - cloth[:, 0]) / np.maximum(40, skin[:, 0] - cloth[:, 0]), 0, 1)
        narrow = abs(row - h) < 4
        radius = h + (alpha * narrow).sum(0) - 4
        edge = gaussian_filter1d(radius, 4.3)
        dist = (edge - row) / np.hypot(1, np.gradient(edge))
        coverage = ramp(-1.36, 1.36, dist)[..., None]
        color = coverage * skin + (1 - coverage) * cloth
        fade = ramp(5.5, 3.0, abs(dist))[..., None]
        img[v0:v1, u0:u1] = np.rint(patch + fade * (color - patch)).astype("u1")
    view = g.j["images"][0]["bufferView"]
    with TemporaryDirectory() as tmp:
        old, paint, result = [Path(tmp) / s for s in ("old.jpg", "paint.jpg", "result.jpg")]
        old.write_bytes(g.views[view])
        jpeg = jpeglib.read_dct(str(old))
        Image.fromarray(img).save(paint, qtables=Image.open(old).quantization, subsampling=0)
        new = jpeglib.read_dct(str(paint))
        changed = (img != rgb).any(2).reshape(len(img) // 8, 8, len(img) // 8, 8).any((1, 3))
        for plane in ("Y", "Cb", "Cr"):
            original = getattr(jpeg, plane)
            assert original.shape[:2] == changed.shape
            original[changed] = getattr(new, plane)[changed]
        jpeg.write_dct(str(result), flags=["+OPTIMIZE_CODING"])
        print(
            "changed body blocks", changed.sum(), result.stat().st_size - old.stat().st_size, flush=True
        )
        g.views[view] = result.read_bytes()
    encoded = np.array(g.image(0))
    for m in (rgb, encoded):
        errors = []
        for u0, u1, v0, v1 in _CHARTS:
            a = m[v0:v1, u0:u1, 0].astype(float)
            h = len(a) - (a > 132)[::-1].argmax(0)
            i = np.arange(len(h))
            edge = h + (a[h - 1, i] - 132) / np.maximum(1, a[h - 1, i] - a[h, i])
            errors.extend(abs(np.diff(edge, 2)))
        print("edge second difference mean/P90", np.mean(errors), np.percentile(errors, 90))


def main(src, dst):
    assert (
        sha256(src.read_bytes()).hexdigest()
        == "abbd40b48b6a9d7273dbaadc81d684c332f39de10bea554c0b62528ed98b7fe4"
    )
    g = Glb(src)
    parts = g.j["meshes"][0]["primitives"]
    patch = parts.pop()
    assert g.j["materials"][patch["material"]]["name"] == "LipPatch"
    groom(g, parts[1])
    transport(g, parts[0], calf, False)
    cuffs(g)
    parts.append(patch)
    save_compact(g, dst)
    print(sha256(dst.read_bytes()).hexdigest(), dst.stat().st_size)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
