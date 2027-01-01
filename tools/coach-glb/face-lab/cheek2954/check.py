"""Compare closed frontal jaw turns in 5 mm sections. Use the existing #2371 metric."""

from contextlib import redirect_stdout
from pathlib import Path
import io, re, sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "luna_arc_2371"))
from rest import profile


def turns(path):
    report = io.StringIO()
    with redirect_stdout(report):
        profile(path)
    line = next(
        s for s in report.getvalue().splitlines() if s.startswith("max 5 mm turn")
    )
    left, right = map(float, re.findall(r"[0-9]+(?:\.[0-9]+)?", line.split("[")[1]))
    print(path, left, right)
    return left, right


before, after = map(turns, map(Path, sys.argv[1:]))
if not all(new < old for old, new in zip(before, after)):
    raise SystemExit("The maximum turn must fall on both sides of the closed jaw")
