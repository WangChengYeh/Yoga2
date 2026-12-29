// Only lower the arms. Keep the bind-space hips and feet in the same place.
const fs = require("node:fs");
const process = require("node:process");
const { execFileSync } = require("node:child_process");
const src = fs.readFileSync("tools/coach-glb/render_views.mjs", "utf8");
const a = src.indexOf("for (const [n, d] of Object.entries({ ...angles"),
  b = src.indexOf("window.result = { shots };");
if (a < 0 || b < a) throw Error("Review render_views markers");
const tmp = "tools/coach-glb/.stand-" + process.pid + ".mjs";
fs.writeFileSync(
  tmp,
  src.slice(0, a) +
    `
const coach=app.children[0];
const joints=['Left','Right'].flatMap(side=>['UpLeg','Leg','Foot'].map(k=>coach.getObjectByName(side+k)));
const initial=joints.map(b=>b.getWorldPosition(new THREE.Vector3()));
for(const side of ['Left','Right']){
 const arm=coach.getObjectByName(side+'Arm');
 const parent=arm.parent.getWorldQuaternion(new THREE.Quaternion());
 const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),side==='Left'?-1.31:1.31);
 arm.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}
coach.updateMatrixWorld(true);
joints.forEach((bone,i)=>{if(initial[i].distanceTo(bone.getWorldPosition(new THREE.Vector3()))>.00001)throw Error('Leg moved')});
renderer.setSize(900,1740);
Object.assign(cam,{left:-.45,right:.45,top:.87,bottom:-.87});
cam.updateProjectionMatrix();
for(const [name,yaw] of Object.entries({front:0,angle:45,side:90,back:180})){
 const t=yaw*Math.PI/180;
 cam.position.set(-5*Math.sin(t),.83,5*Math.cos(t));
 cam.lookAt(0,.83,0);renderer.render(app,cam);
 shots[name]=renderer.domElement.toDataURL('image/png');
}
` +
    src.slice(b),
  { flag: "wx" },
);
try {
  execFileSync(process.execPath, [tmp, ...process.argv.slice(2)], {
    stdio: "inherit",
  });
} finally {
  fs.unlinkSync(tmp);
}
