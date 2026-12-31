"""Separate a front-view mismatch from the expression and detector effects. Run after npm run build."""
import json
import subprocess
import sys
from pathlib import Path

from compare_views import ROOT, against, read, sha


def measure(glb, directory, name, reference):
    flags = {'rest': [], 'smile': ['--smile'], 'normal': ['--speech', 'normal'],
             'emphasis': ['--speech', 'emphasis']}
    subprocess.run(['node', 'tools/coach-glb/render_views.mjs', glb, directory, *flags[name]],
                   cwd=ROOT, check=True)
    meta = json.loads((directory / 'glb.json').read_text())
    if meta['sha256'] != sha(glb) or meta['expression'] != name:
        raise ValueError('wrong model or expression')
    front = read(str(directory / 'near-0.png'))
    depth = read(str(directory / 'depth-0.png'))
    # Force straight ahead. No pose selection between expressions.
    def compare(pic):
        return against('front', pic, {0: front}, {0: depth})[0]
    return {'self': compare(front), 'reference': compare(reference)}


def main(out):
    glb = Path(ROOT) / 'public/models/luna-v2.glb'
    ai = Path(ROOT) / 'tools/coach-glb/luna_chin_2230/ai-front.png'
    reference = read(str(ai))
    report = {'glb': sha(glb), 'reference': sha(ai)}
    for name in ('rest', 'normal', 'emphasis', 'smile'):
        report[name] = measure(glb, out / name, name, reference)
    if sha(glb) != report['glb']:
        raise ValueError('GLB changed while measuring')
    (out / 'control.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
