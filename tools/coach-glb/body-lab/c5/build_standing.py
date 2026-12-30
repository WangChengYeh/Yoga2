"""Build the C5 standing candidate and its morph handoff from #2958.

From the repo root, with the C5 build dependencies, Node and Chrome:
python3 tools/coach-glb/body-lab/c5/build_standing.py /path/to/new-export-dir

This is the offline export path. Never replace the app asset with the bare
candidate. Its flexion targets must accompany it in the player and show rig.
"""
import csv
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

from build import BASE, Glb, HERE, build, prim, save_compact
from weld_seam import read, write_dense

sys.path.insert(0, str(HERE.parent))
from measure import Model, analyze

ROOT = HERE.parents[3]
LIVE = ROOT / 'public/models/luna-v2.glb'
DIGEST = '16155caaf272b826663866f5d4a918439bfcd228174a084e3642f093463ce75f'


def smooth(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)


def sculpt(original, candidate, delta):
    c5, live = Glb(original), Glb(LIVE)

    def data(model, key):
        return read(model, prim(model, 'Body')['attributes'][key]).astype(float)

    pos, normals = data(c5, 'POSITION'), data(c5, 'NORMAL')
    before = np.column_stack((pos, normals))
    # Bind height in mm differs from posed height. Preserve transverse widths,
    # leg lengths, upper seat and knee. Fade across both boundaries.
    y = pos[:, 1]*1000
    amount = smooth((y-451)/80)*smooth((805-y)/30)
    pos[:, 2] += amount*(data(live, 'POSITION')[:, 2]-pos[:, 2])
    normals += amount[:, None]*(data(live, 'NORMAL')-normals)
    moved = amount > 0
    normals[moved] /= np.linalg.norm(normals[moved], axis=1)[:, None]
    for key, values in [('POSITION', pos), ('NORMAL', normals)]:
        write_dense(c5, prim(c5, 'Body')['attributes'][key], values)
    save_compact(c5, candidate)
    if hashlib.sha256(candidate.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Unexpected standing GLB digest')
    # Add to the standing bind shape at full flexion before #2963 offsets.
    change = before - np.column_stack((pos, normals)).astype('<f')
    with delta.open('w', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['vertex','dx_m','dy_m','dz_m','dnx','dny','dnz'])
        for i in np.where(change.any(axis=1))[0]:
            writer.writerow([i, *change[i].tolist()])


def dimensions(glb):
    result = analyze(Model(glb))
    return {**{k: result['cuts'][k]['girth'] for k in ('胸點','腰','臀峰','左小腿','右小腿','左大腿','右大腿')},
            'shoulder_head': result['proportions']['shoulder_head']}


def export(folder):
    if LIVE.parent in (folder, *folder.parents) or folder.exists():
        raise ValueError('Choose a new folder outside public/models')
    folder.parent.mkdir(parents=True, exist_ok=True)
    if hashlib.sha256(LIVE.read_bytes()).hexdigest() != BASE:
        raise ValueError('Expected the #2958 release')
    with TemporaryDirectory(dir=folder.parent) as temp:
        work = Path(temp)
        old, new = work/'C5.glb', work/'C5S.glb'
        build(LIVE, old)
        sculpt(old, new, work/'standing-to-flex.csv')
        a, b = dimensions(old), dimensions(new)
        for key in a:
            if '大腿' not in key and not np.isclose(a[key], b[key], atol=0.01, rtol=0):
                raise ValueError(f'{key} changed from {a[key]} to {b[key]}')
        (work/'measurements.json').write_text(json.dumps({'C5_mm':a,'C5S_mm':b},ensure_ascii=False,indent=2))

        def run(name, *args, adapter=False, negative=False):
            env = dict(os.environ, LUNA_STANDING='1' if adapter else '0')
            with (work/name).open('w') as stream:
                result = subprocess.run(['node', *args], cwd=ROOT, env=env, stdout=stream,
                                        stderr=subprocess.PIPE, text=True)
            if negative:
                errors = json.loads((work/name).read_text())['errors']
                if result.returncode != 1 or not all(any(e.startswith(side+' '+rule+' ') for e in errors)
                        for side in ('Left','Right') for rule in ('seatDip','thighRise')):
                    raise ValueError('Old C5 must fail both standing constraints on both sides')
            elif result.returncode:
                raise RuntimeError(result.stderr + (work/name).read_text()[-1000:])

        profile = HERE/'standing-profile.mjs'
        run('rejected.json', profile, LIVE, old, old, negative=True)
        run('standing.json', profile, LIVE, old, new)
        report = json.loads((work/'standing.json').read_text())['report']
        with (work/'profiles.csv').open('w', newline='') as stream:
            writer = csv.writer(stream, lineterminator='\n')
            writer.writerow(['side','height_mm'] + [v+'_'+k+'_mm'
                            for v in ('release','C5','C5S')
                            for k in ('rear','front','outer','diagonal','width')])
            for side, data in report.items():
                for row in data.pop('rows'):
                    writer.writerow([side, *row])
        (work/'limits.json').write_text(json.dumps(report, indent=2)+'\n')
        run('body.txt', 'scripts/real-body.mjs', new)
        loader = ('--no-warnings', '--loader', (HERE/'preview-loader.mjs').as_uri())
        run('bends.json', *loader, HERE/'verify.mjs', new, old, work/'flex-targets.json', adapter=True)
        run('preview-check.txt', *loader, 'scripts/glb-ok.mjs', new, adapter=True)
        run('transitions.json', *loader, HERE/'sweep-contacts.mjs', new, adapter=True)
        run('stand.txt', 'scripts/coach/stand.mjs', LIVE, old, new, work/'views', '--plain')
        log = work/'stand.txt'
        log.write_text(log.read_text().replace(str(work), '.'))
        work.rename(folder)
    print(folder/'C5S.glb', DIGEST)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('build_standing.py NEW_EXPORT_DIRECTORY')
    export(Path(sys.argv[1]).resolve())
