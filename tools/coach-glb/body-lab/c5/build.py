"""Rebuild the selected C5 from the reviewed photo session's sparse sculpt."""
import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from weld_seam import Glb, prim
from luna_willow.compact import save_compact

BASE = "ee0df64579958eae72cde3e1c9ad7816024de98211fffe58a9de0501df558729"
C5 = "d9e5c17d8e2558b121abe41c66cca31fec7398f626524230958f20cc1ec93476"


def build(src, dst):
    if src.resolve() == dst.resolve() or hashlib.sha256(src.read_bytes()).hexdigest() != BASE:
        raise ValueError("Use #2958 at 644d0a169 as input and a separate output path")
    g = Glb(src)
    body = prim(g, "Body")["attributes"]
    for key, rows in json.loads((HERE / "body.json").read_text()).items():
        attr = g.j["accessors"][body[key]]
        view = attr["bufferView"]
        values = np.frombuffer(g.views[view], "<f").reshape(attr["count"], -1).copy()
        for index, *row in rows:
            values[index] = row
        if key == "POSITION":
            attr.update(min=values.min(0).tolist(), max=values.max(0).tolist())
        g.views[view] = values.tobytes()
    with TemporaryDirectory(dir=dst.parent) as work:
        result = Path(work) / "C5.glb"
        save_compact(g, result)
        if hashlib.sha256(result.read_bytes()).hexdigest() != C5:
            raise ValueError("Unexpected C5 digest")
        result.replace(dst)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("build.py input.glb C5.glb")
    build(*map(Path, sys.argv[1:]))
