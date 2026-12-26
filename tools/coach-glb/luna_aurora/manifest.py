"""Write the finish recipe and exact output metadata over a Mira manifest copy."""
import hashlib, json, struct, sys
from pathlib import Path
src,model,dest=map(Path,sys.argv[1:])
m=json.loads(src.read_text())
original='078cb7a668c24b91dce90d7b07c8c38ffd718fbed0f2bfd0ac7325bd92dba6e7'
assert m['output_sha256']==original
b=model.read_bytes()
g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
m['aurora_finish']={
 'input':'Luna-Mira.glb','input_sha256':original,
 'command':'python tools/coach-glb/luna_aurora/model.py Luna-Mira.glb Luna-Aurora.glb',
 'check':'node scripts/glb-ok.mjs Luna-Aurora.glb',
 'lineage':'The existing build and texture_finish fields describe earlier stages. From commit 9ee88d7e25a47ba1468655337ffa94d69c7eda01 run mira_finish followed by aurora_finish.'
}
m['modifications']+=[
 '2026-12-24. Aurora. Softened jaw, cheeks and nasal profile. Adjusted iris depth cues, eyelid and skin shading. Raised the cheeks and lower lids with the smile and kept the two original speech control names.',
 'Sculpted a higher athletic knot and face-framing tapered locks. Reused the original brow atlas space for fibres. Added pearl studs bound to the Head joint. All 52 joints and 14 material slots retained.',
 'Refined the underarms, collar and shoulder profile. Re-baked narrow garment boundaries in the Body texture to smooth the neckline and armholes. The new geometry and expressions are delivered through the standalone final binary stage in aurora_finish.'
]
m['output_sha256']=hashlib.sha256(b).hexdigest()
m['output_bytes']=len(b);m['triangles']=sum(g['accessors'][p['indices']]['count']//3 for p in g['meshes'][0]['primitives'])
dest.write_text(json.dumps(m,indent=2,ensure_ascii=False)+'\n')
