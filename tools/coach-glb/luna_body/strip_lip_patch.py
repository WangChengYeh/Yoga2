# Takes the LipPatch sheet (lip_patch.py's) out of a built Luna, so that seam_paint.py, weld_seam.py and lip_patch.py can run
# again after the body steps, in the record's order. Only for rebuilding from the shipped file; a build from the source
# never has a sheet at this point. Usage: strip_lip_patch.py in.glb out.glb
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glbio import GLB
g=GLB(sys.argv[1]); j=g.j
mi=[i for i,m in enumerate(j['materials']) if m['name']=='LipPatch']
if mi:
    mi=mi[0]
    j['meshes'][0]['primitives']=[p for p in j['meshes'][0]['primitives'] if p['material']!=mi]
    for p in j['meshes'][0]['primitives']:
        if p['material']>mi: p['material']-=1
    del j['materials'][mi]
g.save(sys.argv[2]); print('LipPatch removed' if mi!=[] else 'no LipPatch')
