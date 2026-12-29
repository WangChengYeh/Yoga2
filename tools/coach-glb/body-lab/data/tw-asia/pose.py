from pathlib import Path
import subprocess, sys
from tempfile import NamedTemporaryFile

source = Path("tools/coach-glb/luna_legs_2232/legs.mjs")
s = source.read_text().replace(
    "const legs = ['Left','Right'].flatMap(s => ['UpLeg','Leg','Foot','ToeBase'].map(n => s+n));",
    "const legs = ['Left','Right'].flatMap(s => ['Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase'].map(n => s+n)).concat(['Head','Neck','Hips']);",
)
views = """
 const pose=prepareStandingCoach(model);
 const bone=n=>model.getObjectByName(n);
 const rot=(n,axis,deg)=>{
   const b=bone(n),q=b.parent.getWorldQuaternion(new THREE.Quaternion());
   b.quaternion.premultiply(q.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis,deg*Math.PI/180)).multiply(q));
   model.updateMatrixWorld(true);
 };
 const aim=(n,end,dir)=>{
   const b=bone(n),v=at(end).sub(at(n)).normalize(),q=b.parent.getWorldQuaternion(new THREE.Quaternion());
   b.quaternion.premultiply(q.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(v,new THREE.Vector3(...dir).normalize())).multiply(q));
   model.updateMatrixWorld(true);
 };
 const z=new THREE.Vector3(0,0,1),y=new THREE.Vector3(0,1,0);
 const initial=[];model.traverse(o=>{if(o.isBone)initial.push([o,o.quaternion.clone()])});

 // Anatomical right followed by left. Projected femur/tibia slopes, depth.
 for(const [name,lean,roll,stance,arms] of [
 ['tw02',1,9,[[-.24,-.25,.32],[.025,-.045,-.06]],['hip','hip']],
 ['tw07',-5,3,[[.23,.13,-.09],[-.285,.044,.23]],['low','hip']],
 ['tw08',-3,0,[[.106,.135,-.09],[-.183,.11,.14]],['handle','hip']],
 ['tz',5,1,[[-.39,-.32,.18],[-.079,-.057,.02]],['low','low']],
 ['rose',-5,5,[[.165,.135,-.16],[.03,.17,.23]],['back','low']],
 ['ji',-3,1,[[.095,.115,-.12],[-.068,.012,.2]],['bag','bag']]]){
   initial.forEach(([o,q])=>o.quaternion.copy(q));model.updateMatrixWorld(true);
   rot('Hips',z,lean);rot('Spine',z,roll-lean);rot('Neck',z,-roll*.7);
   if(name==='tw02'||name==='rose'){const turn=name==='tw02'?-32:-15;rot('Hips',y,turn);rot('Neck',y,-turn*.8)}
   for(const [i,S] of ['Right','Left'].entries()){
    const sign=i?1:-1, [dx,shin,dz]=stance[i];
    aim(S+'UpLeg',S+'Leg',[dx,-1,dz+.07]);
    aim(S+'Leg',S+'Foot',[shin,-1,dz-.07]);
    aim(S+'Foot',S+'ToeBase',[name==='tw02'?-.52:sign*.12,-.65,1]);
    const dirs={
      hip:[[sign*(name==='tw07'?.4:name==='tw02'?.55:.72),-1,-.27],[-sign*.74,-1,1.01],[-sign*1.5,-.45,.18]],
      handle:[[sign*.18,-1,-.09],[-sign*.06,-1,.38],[0,-1,.3]],
      low:[[sign*.06,-1,-.05],[-sign*.036,-1,.32],[-sign*.06,-1,.1]],
      back:[[.12,-1,-.21],[.03,-1,.05],[0,-1,0]],
      bag:[[sign*.04,-1,.06],[-sign*.73,-1,.7],[-sign*.23,-1,.3]]
    }[arms[i]];
    aim(S+'Arm',S+'ForeArm',dirs[0]);aim(S+'ForeArm',S+'Hand',dirs[1]);aim(S+'Hand',S+'HandMiddle1',dirs[2]);
   }
   model.traverse(o=>{if(o.userData.half){let h=o.userData.half;o.quaternion.fromArray(h.rest).slerp(bone(h.of).quaternion,h.share)}});
   model.updateMatrixWorld(true);
   await shoot(name,0,new THREE.Vector3(name==="tz"?-.13:name==="tw02"?-.10:0,.88,0),1100,1760,920,{});
   let body;model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Body')body=o});
   const group=body.skeleton.bones.map(b=>b.name);
   const a=body.geometry.attributes,ix=body.geometry.index.array, parts=[], pts=[];
   for(let h=0;h<a.position.count;h++){
     const p=body.getVertexPosition(h,new THREE.Vector3()).applyMatrix4(body.matrixWorld);
     pts.push([550+(p.x-records[name].center[0])*920-.5,879.5-(p.y-.88)*920]);
     let best=-1,label='';
     for(let n=0;n<4;n++)if(a.skinWeight.getComponent(h,n)>best){best=a.skinWeight.getComponent(h,n);label=group[a.skinIndex.getComponent(h,n)]}
     parts.push(label);
   }
   const tris=[];
   for(let m=0;m<ix.length;m+=3){const ids=[ix[m],ix[m+1],ix[m+2]];if(ids.every(f=>/^(Left|Right)(UpLeg|Leg|Foot)|^Hips|^Spine/.test(parts[f])))tris.push(ids)}
   records[name].net={pts,parts,tris};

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
