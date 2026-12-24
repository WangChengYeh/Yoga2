"""Refine the eye socket and lower face on the released Mei, leaving the rig intact."""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from glb_edit import Glb
from luna_willow.compact import save_compact
from lower import refine_lower
from upper import refine

MEI = 'e0a2f244dca1d306c18eab57f9897e6e00c72db823f6122f0def8bf3ff6d7d28'


def build(source, output):
    if sha256(source.read_bytes()).hexdigest() != MEI:
        raise ValueError('Expected Luna Mei from #2196')
    g = Glb(source)
    parts = g.j['meshes'][0]['primitives']
    patch = parts.pop()
    if g.j['materials'][patch['material']]['name'] != 'LipPatch':
        raise ValueError('Expected the folded lip sheet last')
    refine(g)
    refine_lower(g, patch)
    scene = g.j['scenes'][g.j.get('scene', 0)]
    scene.setdefault('extras', {})['yoga2CoachLook'] = 'luna-soft-v1'
    # No paint or UV changes. Keep the welded ring and the folded sheet.
    parts.append(patch)
    save_compact(g, output)
    print(sha256(output.read_bytes()).hexdigest(), output.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
