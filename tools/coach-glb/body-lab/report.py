"""Assemble an offline report from the measured mesh and native Three.js renders."""

import argparse, base64, json
from arcs import load_arcs
from pathlib import Path
import numpy as np
from PIL import Image
from pageant_reference import reference_tables
from scipy.ndimage import binary_closing

ROOT = Path(__file__).resolve().parent


def embed(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()


def reference(path, levels, side):
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(int)
    bg = np.median(rgb[0], axis=0)
    mask = np.max(abs(rgb - bg), axis=2) > 24
    ys = np.flatnonzero(mask.any(1))
    scale = np.ptp(ys) / 1648.62
    widths = {}
    for name, y in levels.items():
        r = round(ys[-1] - y * scale)
        vals = []
        for row in mask[r - 2 : r + 3]:
            edges = np.flatnonzero(
                np.diff(np.r_[False, binary_closing(row, structure=np.ones(6)), False])
            ).reshape(-1, 2)
            spans = [(b - a) for a, b in edges if a < len(row) / 2 < b]
            if spans and (side or len(edges[edges[:, 1] - edges[:, 0] > 10]) >= 3):
                vals.append(spans[0] / scale)
        widths[name] = float(np.median(vals)) if len(vals) >= 3 else None
    return widths


def build(out, arc_images=None):
    data = json.loads((out / "body.json").read_text())
    if data["sha256"] != json.loads((out / "glb.json").read_text())["sha256"]:
        raise ValueError("Renders do not match this GLB")
    html = (ROOT / "template.html").read_text()
    if "bust" in data:
        for key, values in data["bust"].items():
            folder = out if key == "current" else out / "before"
            if not (folder / "bust-0.png").exists():
                continue
            if values["sha256"] != json.loads((folder / "glb.json").read_text())["sha256"]:
                raise ValueError("Chest renders do not match " + key)
            values["views"] = [embed(folder / f"bust-{a}.png") for a in (0,45,90)]
    data["arcs"] = load_arcs(arc_images)
    ai = {}
    for name in ["front", "side", "back"]:
        path = ROOT.parent / "luna_legs_2232" / ("ai-" + name + ".png")
        ai[name] = reference(path, data["levels"], name == "side")
        html = html.replace("@AI" + name + "@", embed(path)).replace(
            "@" + name + "@", embed(out / (name + ".png"))
        )
    (out / "projected.json").write_text(json.dumps(ai, ensure_ascii=False, indent=2))
    data["ai"] = ai
    data["references"] = reference_tables(data)
    html = html.replace("@depth@", embed(out / "depth.png")).replace(
        '"__LUNA_DATA__"', json.dumps(data, ensure_ascii=False)
    )
    (out / "index.html").write_text(html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument(
        "--arc-images", type=Path, help="Local TW02 photo and render directory"
    )
    args = parser.parse_args()
    build(args.out, args.arc_images)
