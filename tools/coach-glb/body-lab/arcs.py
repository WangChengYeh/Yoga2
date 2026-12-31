"""Fixed TW02 reference comparison. Keep source images out of version control."""

import base64
import csv
from hashlib import sha256
from pathlib import Path

DATA = Path(__file__).parent / "data/tw-asia"
FILES = [
    ("16-4.jpg", "8048a8c931e957c25beefa20df1beeb313e2bfa31a452d2c907f5dd65304e691"),
    (
        "tRel/tw02.png",
        "fec1d16c809cbf3d0d124feb82a092a9bfa9b3dbbbd41fd48b723800750178ac",
    ),
    (
        "tC1/tw02.png",
        "32ededef593d2c5aa8a7689a3641206a139c455402b15db5627c8fc219b273b9",
    ),
]


def load_arcs(folder=None):
    images = []
    if folder:
        for name, digest in FILES:
            raw = (Path(folder) / name).read_bytes()
            if sha256(raw).hexdigest() != digest:
                raise ValueError(f"TW02 image mismatch: {name}")
            kind = "jpeg" if name.endswith(".jpg") else "png"
            images.append(f"data:image/{kind};base64," + base64.b64encode(raw).decode())
    sections = {}
    with (DATA / "arcs.csv").open(encoding="utf-8-sig") as f:
        rows = csv.reader(f)
        next(rows)
        for name, index, *values in rows:
            lines = sections.setdefault(name, [[], [], []])
            if int(index) != len(lines[0]) or len(values) != 9:
                raise ValueError(f"Invalid arc row: {name} {index}")
            for i, line in enumerate(lines):
                line.append(list(map(float, values[3 * i : 3 * i + 3])))
    if not sections or any(len(lines[0]) != 101 for lines in sections.values()):
        raise ValueError("Incomplete TW02 comparison")
    return dict(images=images, sections=sections)
