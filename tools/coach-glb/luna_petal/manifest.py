"""Append the Petal binary stage to a copy of the Aurora manifest."""
import hashlib,json,struct,sys
from pathlib import Path
src,model,dest=map(Path,sys.argv[1:])
m=json.loads(src.read_text())
original='9f41488e3fe6550d2355b891f2fa12d08756faab33b2f71424d4cb44b7b038c5'
assert m['output_sha256']==original
b=model.read_bytes()
g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
m['petal_finish']={
 'input':'Luna-Aurora.glb','input_sha256':original,
 'command':'python tools/coach-glb/luna_petal/model.py Luna-Aurora.glb Luna-Petal.glb',
 'check':'node scripts/glb-ok.mjs Luna-Petal.glb',
 'lineage':'After mira_finish and aurora_finish apply petal_finish. Earlier entries describe the intermediate stages.'
}
m['modifications']+=[
 '2026-12-24. Petal. Narrower resting mouth with a softly defined Cupid’s bow and fuller lower lip. Resculpted upper and lower lip volumes, contact, corners, oral lining and backing surfaces for the existing speech controls.',
 'Modelled eight separately shaded upper tooth crowns, with rounded edges and a recessed, curved biting plane. Blended lip-edge normals with the adjacent skin for standard PBR lighting. Retained 52 joints, both speech controls and the existing 14 materials and 8 embedded images.'
]
m['output_sha256']=hashlib.sha256(b).hexdigest()
m['output_bytes']=len(b)
m['triangles']=sum(g['accessors'][p['indices']]['count']//3 for p in g['meshes'][0]['primitives'])
dest.write_text(json.dumps(m,indent=2,ensure_ascii=False)+'\n')
print(m['triangles'],m['output_bytes'])
