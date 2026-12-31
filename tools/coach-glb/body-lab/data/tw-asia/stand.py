from pathlib import Path
import subprocess, sys
from tempfile import NamedTemporaryFile

source = Path("tools/coach-glb/luna_legs_2232/legs.mjs")
s = source.read_text().replace(
    "import { ALL_LESSONS }", "import { ALL_LESSONS, coachMotionAt }"
)
views = """
  const pose=prepareStandingCoach(model);
  for(const [name,yaw] of [['front',0],['side',90],['diag',45]]){
    const center=at("LeftLeg").lerp(at("LeftUpLeg"),.40);center.x=0;
    await shoot(name,yaw,center,960,1060,1680,{});
  }
  for (const [name,id,t] of [['bent','y1-warrior-2',19.5],['other','y1-warrior-2',54.5]]){
    pose(t,id,coachMotionAt(id,t));model.updateMatrixWorld(true);
    const side=name==="bent"?"Left":"Right";
    const center=at(side+"Leg").lerp(at(side+"UpLeg"),.39);center.y-=.036;
    await shoot(name,0,center,1080,840,1850,{id,t});
  }
}
"""
with NamedTemporaryFile("w", suffix=".mjs", dir=source.parent) as f:
    f.write(
        s[: s.index("  // No game rescaling")]
        + views
        + s[s.index("async function holds()") :]
    )
    f.flush()
    subprocess.run(["node", f.name, *sys.argv[1:]], check=True)
