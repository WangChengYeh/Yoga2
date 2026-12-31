"""Reconstruct only the fabric borders in bind space. Units mm."""

from pathlib import Path
import sys, tempfile, hashlib
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
import jpeglib
from PIL import Image
from glb_edit import Glb, prim, texels
from luna_willow.compact import save_compact


def rewrite(g, im, ii):
    # Keep the original quantized coefficients outside touched 8x8 blocks.
    key = g.j["images"][ii]["bufferView"]
    with tempfile.TemporaryDirectory() as d:
        a, b = map(lambda f: str(Path(d) / f), ["body.jpg", "edge.jpg"])
        Path(a).write_bytes(g.views[key])
        raw = jpeglib.read_dct(a)
        mask = np.any(im != np.asarray(g.image(ii)), axis=2)
        blocks = mask.reshape(len(im) // 8, 8, -1, 8).any((1, 3))
        Image.fromarray(im).save(b, qtables=g.image(ii).quantization, subsampling=0)
        edit = jpeglib.read_dct(b)
        assert np.array_equal(raw.qt, edit.qt)
        for name in ("Y", "Cb", "Cr"):
            getattr(raw, name)[blocks] = getattr(edit, name)[blocks]
        raw.write_dct(b)
        g.views[key] = Path(b).read_bytes()


def paint(q, c):
    x, y, z = q.T
    skin = (c[:, 2] - c[:, 0] < -8) & (c.mean(1) > 120)
    out = c.copy()

    def line(zone, along, across, sign, lo, hi, width, loop=False):
        sel = np.flatnonzero(zone)
        a, b = along[sel], across[sel]
        s = skin[sel]
        # Midpoints of adjacent fabric and skin texels bridge UV seams.
        ds, near = cKDTree(q[sel[s]]).query(q[sel[~s]], distance_upper_bound=0.66)
        edge = np.flatnonzero(~s)[ds < 0.65]
        other = np.flatnonzero(s)[near[ds < 0.65]]
        u, v = a[edge], (b[edge] + b[other]) / 2
        grid = np.arange(lo, hi, 0.5)
        bins = np.floor((u - lo) * 2).astype(int)
        values = np.array(
            [
                np.median(v[bins == i]) if (bins == i).any() else np.nan
                for i in range(len(grid))
            ]
        )
        valid = np.isfinite(values)
        curve = np.interp(grid, grid[valid], values[valid])
        curve = gaussian_filter1d(curve, width * 2, mode="wrap" if loop else "nearest")
        t = (b - np.interp(a, grid + 0.25, curve)) * sign
        blend = (
            np.ones_like(a) if loop else np.clip(np.minimum(a - lo, hi - a) / 6, 0, 1)
        )
        blend *= np.clip((6 - np.abs(t)) / 2, 0, 1)
        hit = blend > 0

        def nearby(is_skin):
            good = (t > (5 if loop else 2)) & s if is_skin else (t < -2.5) & ~s
            ids = sel[good]
            near = cKDTree(q[ids]).query(q[sel[hit]], k=12)[1]
            return np.median(c[ids[near]], axis=1)

        f = np.clip(0.5 + t[hit, None], 0, 1)
        out[sel[hit]] += blend[hit, None] * (
            nearby(True) * f + nearby(False) * (1 - f) - c[sel[hit]]
        )

    angle = np.arctan2(x, z) * 100
    line((y > 950) & (y < 1010), angle, y, 1, -np.pi * 100, np.pi * 100, 6, True)
    line((y > 1040) & (y < 1110), angle, y, -1, -np.pi * 100, np.pi * 100, 6, True)
    for side in (-1, 1):
        line(
            (x * side > 70) & (x * side < 160) & (y > 1205) & (y < 1305) & (z > 0),
            y,
            x * side,
            1,
            1209,
            1301,
            4,
        )
    return np.clip(np.rint(out), 0, 255).astype("uint8")


def build(src, dst):
    if (
        src.resolve() == dst.resolve()
        or hashlib.sha256(src.read_bytes()).hexdigest()
        != "49339a924f25195a9009ca4efb9385a44ccd572d62a3157d1c2b0bc31426a489"
    ):
        raise ValueError("Supply an unmodified J3b GLB and a separate output file")
    g = Glb(src)
    p = prim(g, "Body")
    ii = g.j["textures"][
        g.j["materials"][p["material"]]["pbrMetallicRoughness"]["baseColorTexture"][
            "index"
        ]
    ]["source"]
    im = np.array(g.image(ii))
    idx, q = texels(g, p, im.shape[:2][::-1])
    q *= 1000
    covered = np.zeros(im.shape[0] * im.shape[1], bool)
    covered[idx] = True
    r = (abs(q[:, 0]) < 210) & (q[:, 1] > 930) & (q[:, 1] < 1330)
    idx, q = idx[r], q[r]
    flat = im.reshape(-1, 3)
    flat[idx] = paint(q, flat[idx].astype(float))
    # Extend the trim across uncovered atlas texels used by bilinear sampling.
    changed = idx[
        np.any(flat[idx] != np.asarray(g.image(ii)).reshape(-1, 3)[idx], axis=1)
    ]
    for step in (1, 2):
        new = np.unique(
            (changed[:, None] + np.array([-3960, 3960, -1, 1]) * step).ravel()
        )
        new = new[(new >= 0) & (new < len(flat))]
        new = new[~covered[new]]
        xy = lambda a: np.column_stack(np.divmod(a, im.shape[1]))
        dist, k = cKDTree(xy(changed)).query(xy(new))
        flat[new] = flat[changed[k]]
        covered[new] = True
    rewrite(g, im, ii)
    save_compact(g, dst)


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
