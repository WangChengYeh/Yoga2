"""Append the head-only finishing pass to Petal's existing build chain."""
import hashlib
import json
from pathlib import Path
import struct
import sys
from model import PETAL

src,model,dst = map(Path,sys.argv[1:])
m = json.loads(src.read_text())
assert m['output_sha256'] == PETAL
raw = model.read_bytes()
g = json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
count = sum(g['accessors'][p['indices']]['count']//3 for p in g['meshes'][0]['primitives'])
m['willow_finish'] = {
    'after': 'petal_finish',
    'input_sha256': PETAL,
    'command': 'python tools/coach-glb/luna_willow/model.py Petal.glb Willow.glb ./groom',
    'instructions': 'tools/coach-glb/luna_willow/README.md',
    'scope': 'Keep the original welded face and body, both speech morphs and 14 materials. Restore the folded LipPatch last.'
}
m['modifications'].append(
    '2026-12-24. Willow (#2116): 「只改頭髮和後頸」「改成順著往髮髻收的髮絲」「近看時額前偏灰的髮絲」。'
    'tools/coach-glb/luna_willow/model.py unwraps the gathered hair, blends the nape across the neck seam, '
    'warms flyaways, removes buried hair and shares identical buffers. '
    f"{m['triangles']} → {count} triangles, {m['output_bytes']} → {len(raw)} bytes.")
m.update(output_sha256=hashlib.sha256(raw).hexdigest(), output_bytes=len(raw), triangles=count)
dst.write_text(json.dumps(m,indent=2,ensure_ascii=False)+'\n')
print(m['output_sha256'],len(raw),count)
