"""Render using the repository's existing headless Chrome scene, after npm run build."""

from pathlib import Path
import subprocess
import sys
from tempfile import NamedTemporaryFile

source = Path(__file__).resolve().parents[1] / "luna_legs_2232" / "legs.mjs"
text = source.read_text()
start = text.index("  // No game rescaling")
end = text.index("async function holds()", start)
views = """
  const pose = prepareStandingCoach(model);
  for(const [name,id,t,yaw,scale] of [
    ['stand','y1-mountain',0,0,1100],['triangle','y1-triangle',19.5,0,800],
    ['warrior','y1-warrior-2',19.5,0,800],['tree','y1-tree',12,0,1100],
    ['warrior54','y1-warrior-2',54.5,0,1100],['warrior19','y1-warrior-2',19.5,0,1100],
    ['child','y1-child',48.5,90,1450],['dog','y1-down-dog',41,90,1350],
    ['cat','y1-cat-cow',27.5,90,1450],['cow','y1-cat-cow',35.5,90,1450],
    ['lunge','lunge',15,90,2600],['cobra','y1-cobra',36,90,2350],
    ['front','y1-mountain',0,0,475],['wide','y1-triangle',19.5,0,425]
  ]){
    pose(t,id);model.updateMatrixWorld(true);
    const pair=(b)=>at('Left'+b).lerp(at('Right'+b),.5);
    let center=pair('UpLeg');
    if(scale<=475) center=new THREE.Box3().setFromObject(model,true).getCenter(new THREE.Vector3());
    else if(['lunge','cobra'].includes(name)){
      const side=at('LeftFoot').z<at('RightFoot').z?'Left':'Right';
      center=at(side+'Foot').lerp(at(side+'ToeBase'),.35);
    }else if(yaw===0)center.lerp(pair('Leg'),.58);
    await shoot(name,yaw,center,960,860,scale,{id,t});
  }
}
"""
with NamedTemporaryFile("w", suffix=".mjs", dir=source.parent) as tmp:
    tmp.write(text[:start] + views + text[end:])
    tmp.flush()
    subprocess.run(["node", tmp.name, *sys.argv[1:]], check=True)
