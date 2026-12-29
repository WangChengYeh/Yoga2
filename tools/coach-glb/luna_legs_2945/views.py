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
  const light = new THREE.DirectionalLight(0xffffff, 2.3);
  light.position.set(-3, 3, 1);
  const fill = new THREE.HemisphereLight(0xffffff, 0xeeeeff, 1.35);
  for (const clay of [false, true]) {
    if (clay) {
      scene.add(light, fill);
      scene.overrideMaterial = new THREE.MeshStandardMaterial({color:0xbcbcbc,roughness:.8});
    }
    for (const [key,yaw] of Object.entries({front:0,r45:45,right:90,back:180,left:-90,l45:-45})) {
      const theta = yaw * Math.PI / 180;
      light.position.set(-3*Math.cos(theta)-Math.sin(theta), 3, Math.cos(theta)-3*Math.sin(theta));
      const center = at('LeftLeg').lerp(at('RightLeg'), .5);
      center.y = .31;
      await shoot((clay?'clay-':'') + key, yaw, center, 640, 960, 1400);
    }
  }
  scene.remove(light, fill);
  scene.overrideMaterial = null;
  for (const [id,yaw] of Object.entries({'y1-squat':90,lunge:65,'y1-warrior-1':65,
      'y1-warrior-2':10,'y1-tree':0,'y1-triangle':10,'y1-down-dog':90,'y1-cat-cow':90,'y1-child':90})) {
    for (const [i,[a,b]] of ALL_LESSONS[id].holds.slice(0,id==='y1-cat-cow'?2:1).entries()) {
      const time = (a+b)/2;
      pose(time,id);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model,true);
      const size = box.getSize(new THREE.Vector3());
      const ppm = Math.min(1140/Math.hypot(size.x,size.z),850/size.y);
      await shoot(id+'-'+i,yaw,box.getCenter(new THREE.Vector3()),1200,920,ppm,{id,time});
      if (id==='y1-squat') await shoot('knee',90,at('RightLeg'),920,720,1900,{id,time});
    }
  }
}
"""
with NamedTemporaryFile("w", suffix=".mjs", dir=source.parent) as tmp:
    tmp.write(text[:start] + views + text[end:])
    tmp.flush()
    subprocess.run(["node", tmp.name, *sys.argv[1:]], check=True)
