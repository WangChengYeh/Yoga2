from pathlib import Path
from tempfile import NamedTemporaryFile
import sys,subprocess,hashlib
allowed=[f"P{i:02}" for i in range(1,11)]+["Y01","Y02","Y03","Y04","LOCKED"]
if any(i not in allowed for i in sys.argv[3:]): raise SystemExit("Unknown pose")
src=Path('tools/coach-glb/luna_legs_2232/legs.mjs')
base=Path(__file__).resolve().parent
s=src.read_text()
photo=(base/'photo.mjs').read_text()
header="import { prepareC5 } from './c5.mjs';\n"
if s.count('import { ALL_LESSONS }') != 1 or not photo.startswith(header):
    raise SystemExit('Studio imports changed, check the preview bundle')
s=s.replace('import { ALL_LESSONS }','import { ALL_LESSONS, coachMotionAt }')
modules=(base/'c5.mjs').read_text()+'\n'
if hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest() == '16155caaf272b826663866f5d4a918439bfcd228174a084e3642f093463ce75f':
    adapter=(base/'standing.mjs').read_text()
    if adapter.count(header)!=1 or photo.count('prepareC5(model,prepareStandingCoach)')!=1:
        raise SystemExit('Standing adapter changed, check the preview bundle')
    modules+=adapter.replace(header,'')+'\nconst originalC5='+(base/'body.json').read_text()+';\n'
    modules+='const treeSweep='+(base/'tree-sweep.json').read_text()+';\n'
    photo=photo.replace('prepareC5(model,prepareStandingCoach)','prepareStandingC5(model,prepareStandingCoach,originalC5,treeSweep)')
modules+=photo.removeprefix(header)
modules=modules.replace('export ','')
s=s[:s.index('async function standing()')]+(base/'trace.js').read_text()+modules+"""
async function standing(){
 legs.push(...["Right","Left"].flatMap(s=>["Arm","ForeArm","Hand"].map(n=>s+n)));const studio=createPhotoStudio(model,{THREE,prepareStandingCoach,coachMotionAt});
 const ids=JSON.parse(POSE_LIST);
 for(const id of ids){
  const {id:key,ppm,center,width,height}=studio.apply(id==='LOCKED'?'P01':id||undefined,{locked:id==='LOCKED'});
  await shoot(id?id.toLowerCase():'default',0,center,width,height,ppm,{key,curves:trace(model,THREE,at)});
 }
}
""".replace('POSE_LIST',repr(__import__('json').dumps(sys.argv[3:] or ['P%02d'%i for i in range(1,11)]+['Y01','Y02','Y03','Y04','','LOCKED'])))+s[s.index('await ${mode}();'):]
with NamedTemporaryFile('w',suffix='.mjs',dir=src.parent) as f:
 f.write(s);f.flush()
 subprocess.run(['node',f.name,*sys.argv[1:3]],check=True)
