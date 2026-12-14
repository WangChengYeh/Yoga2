import * as THREE from 'three';
const root = process.cwd();
const { loadCharacter } = await import(root + '/tests/helpers/character.js');
const { createShowRig, captureRest } = await import(root + '/src/show-rig.js');
const { prepareStandingCoach } = await import(root + '/src/rig.js');
const name = process.argv[2] || 'house';
const show = (await import(root + `/src/shows/${name}.js`)).default;
const model = await loadCharacter(); const stage = new THREE.Group(); stage.add(model); stage.updateMatrixWorld(true);
const rest = captureRest(model);
const head = []; model.traverse(o => { if (o.isBone && o.name.endsWith('Head')) head.push(o); });
const H = head[0];
// Lesson standing pose = the reference "looking straight ahead".
const pose = prepareStandingCoach(model); pose(0); stage.updateMatrixWorld(true);
const q0 = H.getWorldQuaternion(new THREE.Quaternion()), fLocal = new THREE.Vector3(0, 0, 1).applyQuaternion(q0.clone().invert());
const pitch = () => { stage.updateMatrixWorld(true); const f = fLocal.clone().applyQuaternion(H.getWorldQuaternion(new THREE.Quaternion())); return { up: +(Math.asin(f.y) * 180 / Math.PI).toFixed(1), f }; };
console.log('lesson stand', pitch().up);
for (const [b, q] of rest) b.quaternion.copy(q); console.log('glb rest', pitch().up);
const rig = createShowRig({ model, stage, rest }); rig.begin(); console.log('show rest (calibrated)', pitch().up);
const built = await show.build({ rig, THREE, scene: new THREE.Scene(), assets: {} });
const hp = new THREE.Vector3();
for (let s = 0; s < show.seconds; s += Number(process.env.STEP || 3)) {
  const r = built.frame(s, 428 / 926); const p = pitch(); H.getWorldPosition(hp);
  const cam = new THREE.Vector3(...r.camera.pos), o = rig.offset?.() || { x: 0, z: 0 };
  const toCam = cam.clone().sub(new THREE.Vector3(hp.x + o.x, hp.y, hp.z + o.z)); const camElev = Math.asin(toCam.y / toCam.length()) * 180 / Math.PI;
  const faceToCam = p.f.clone().setY(0).normalize().angleTo(toCam.clone().setY(0).normalize()) * 180 / Math.PI;
  console.log(String(s).padStart(3), 'head up', String(p.up).padStart(6), ' camera elevation from head', camElev.toFixed(0).padStart(4), ' face↔camera yaw', faceToCam.toFixed(0).padStart(4), ' dist', toCam.length().toFixed(1));
}
