"""Check the recorded GLB's front jaw at -3°, 0° and +3° using #2247."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare_views import LIMITS, chin, corner, read


def check(directory, glb):
    record = json.loads((directory / 'glb.json').read_text())
    if record['sha256'] != sha256(glb.read_bytes()).hexdigest():
        raise SystemExit('FAIL: views belong to another GLB')
    scores = {}
    for yaw in (-3, 0, 3):
        edge = chin(read(str(directory / f'depth-{yaw}.png')))
        scores[yaw] = corner(edge)
        print(f'{yaw:+d}°  {scores[yaw]:.1f}°  ({len(edge)} jaw samples)')
    if max(scores.values()) > LIMITS['corner']:
        raise SystemExit(f"FAIL: a jaw turn exceeds {LIMITS['corner']}°")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='render_views.mjs --smile output')
    parser.add_argument('--glb', type=Path, default=Path('public/models/luna-v2.glb'))
    args = parser.parse_args()
    check(args.directory, args.glb)
