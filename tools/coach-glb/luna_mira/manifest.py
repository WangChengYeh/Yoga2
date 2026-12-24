"""Record the verified binary delta separately from the inherited upstream stages."""
from pathlib import Path
import hashlib, sys, json, struct
original, candidate, dest=map(Path,sys.argv[1:])
m=json.loads(original.read_text())
buf=candidate.read_bytes()
head=json.loads(buf[20:20+struct.unpack_from('<I',buf,12)[0]])
assert m["output_sha256"]=="f60bbdd8018a27e3c8d3a17854566b00803e05f2b6f78e9a69d4d032fc247d19"
m["mira_finish"]={
    "input": "Yoga2@9ee88d7e25a47ba1468655337ffa94d69c7eda01:public/models/luna-v2.glb",
    "input_sha256":m["output_sha256"],
    "command":"python tools/coach-glb/luna_mira/build.py Iris.glb Luna-Mira.glb",
    "provenance":"build and texture_finish above describe earlier authoring stages. The pinned binary and this command reproduce the candidate.",
    "check":"node scripts/glb-ok.mjs Luna-Mira.glb"
}
m["modifications"] += [
    "Mira, 2026-12-24. Sculpted coordinated orbital area, lid and brow shapes, cheek, nose, jaw and neck. Recessed floating strands, smoothed hair and face normals, created brown iris shading on the original 256 square atlas.",
    "Reweighted upper arms and shoulders on welded positions. Preserved the skeleton and joint hierarchy. Re-welded 229 jaw vertices. Kept the approved body and head atlases and the final folded lip sheet.",
    "Added two skinned surface primitives for continuous lip contours and the upper dental arch using existing materials. Kept mouthOpen and mouthClosed, default to a closed smile.",
    "Refreshed accessor bounds including sparse deltas and removed unused joint references. Reproduction from Iris is recorded in mira_finish."
]
m['output_sha256']=hashlib.sha256(buf).hexdigest()
m['output_bytes']=len(buf)
m['triangles']=sum(head['accessors'][p['indices']]['count']//3 for p in head['meshes'][0]['primitives'])
dest.write_text(json.dumps(m,indent=2,ensure_ascii=False)+'\n')
