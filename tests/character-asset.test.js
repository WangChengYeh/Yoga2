import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadCharacter } from './helpers/character.js';
import { oldLuna } from './helpers/old-luna.js';

test('Luna asset: bundled checksum, mobile size, triangle budget and provenance are fixed',{skip:oldLuna},()=>{
  const meta=JSON.parse(readFileSync('public/models/luna-source.json','utf8'));
  const bytes=readFileSync('public/models/luna-v2.glb');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.output_sha256);
  assert.equal(bytes.length,meta.output_bytes);assert.ok(bytes.length<2500000);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const triangles=json.meshes.flatMap((mesh)=>mesh.primitives).reduce((sum,primitive)=>sum+json.accessors[primitive.indices].count/3,0);
  assert.ok(triangles<=40000);assert.equal(meta.license,'CC0-1.0');assert.equal(json.animations,undefined);
  assert.ok(json.meshes.some((mesh)=>mesh.extras?.targetNames?.includes('jawOpen')));
});
test('Luna rig uses the existing course joint contract and has a real mouth target',{skip:oldLuna},async()=>{
  const model=await loadCharacter();const names=[];let mouth=false;
  model.traverse((object)=>{if(object.isBone)names.push(object.name);if(object.isSkinnedMesh&&object.morphTargetDictionary?.jawOpen!==undefined)mouth=true;});
  for(const name of ['Hips','Spine','Spine1','Spine2','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftFoot','RightFoot'])assert.ok(names.includes(name),`missing ${name}`);
  assert.equal(mouth,true);
});

test('issue 341: the coach\'s normal detail is weak (the hem bake lit up as black specks and a frayed rim)',{skip:oldLuna}, () => {
  const b = readFileSync('public/models/luna-v2.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
  const scale = j.materials[0].normalTexture.scale;
  assert.ok(scale > 0.2 && scale <= 0.4, `normalTexture.scale ${scale}`);
  assert.match(readFileSync('scripts/build-coach.py', 'utf8'), /NORMAL_STRENGTH=\.35/);
});

test('issue 419: the coach\'s neck is tilted back in the GLB (her head sat ahead of her shoulders)',{skip:oldLuna}, async () => {
  const THREE = await import('three');
  const model = await loadCharacter(); model.updateMatrixWorld(true);
  const at = name => { let b; model.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  // Her front is +Z (heel to toe); the neck to the head leans back 5–10° from upright.
  const front = at('LeftToeBase').sub(at('LeftFoot')).setY(0).normalize();
  const neck = at('Head').sub(at('Neck')).normalize();
  const back = THREE.MathUtils.radToDeg(Math.asin(-neck.dot(front)));
  assert.ok(back > 5 && back < 10, `neck leans back ${back.toFixed(1)}°`);
  const b = readFileSync('public/models/luna-v2.glb'), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  assert.equal(j.nodes.find(n => n.name === 'Neck').extras?.neckBack, 8);
});

test('issue 426: arms up lift the shoulders\' outer ends; arms down leave them level',{skip:oldLuna}, async () => {
  const THREE = await import('three');
  const { prepareStandingCoach } = await import('../src/coach/lesson/rig.js');
  const m = await loadCharacter(), pose = prepareStandingCoach(m);
  const at = n => { let b; m.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  const rise = side => { m.updateMatrixWorld(true); const a = at(`${side}Shoulder`), b = at(`${side}Arm`); return THREE.MathUtils.radToDeg(Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))); };
  // The collarbones slope down from the neck to the shoulders at rest, as a body's do (and the ChatGPT
  // avatar's rig); what counts is how far they lift with the arms up.
  pose(0, 'reach'); const rest = Object.fromEntries(['Left', 'Right'].map(s => [s, rise(s)]));
  for (const s of ['Left', 'Right']) assert.ok(rest[s] < -5 && rest[s] > -20, `${s} at rest ${rest[s]}`);
  pose(8, 'reach'); for (const s of ['Left', 'Right']) { const up = rise(s) - rest[s]; assert.ok(up > 25 && up < 45, `${s} arms up ${up}`); }
});

test('issue 426: arms overhead keep the wrists straight and the palms facing each other',{skip:oldLuna}, async () => {
  const THREE = await import('three');
  const { prepareStandingCoach } = await import('../src/coach/lesson/rig.js');
  const m = await loadCharacter(), pose = prepareStandingCoach(m);
  pose(8, 'reach'); m.updateMatrixWorld(true);
  let mesh; m.traverse(o => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  const B = mesh.skeleton.bones, at = n => B.find(b => b.name === n).getWorldPosition(new THREE.Vector3());
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    // The hand's skin: its longest axis is where the fingers point, its flattest where the palm faces.
    const k = B.findIndex(b => b.name === `${side}Hand`), si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, pts = [];
    for (let i = 0; i < si.count; i++) for (let j = 0; j < 4; j++) if (si.getComponent(i, j) === k && sw.getComponent(i, j) > .5) { const v = new THREE.Vector3(); mesh.getVertexPosition(i, v); pts.push(v.applyMatrix4(mesh.matrixWorld)); break; }
    const mean = pts.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(pts.length), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const q of pts) { const d = [q.x - mean.x, q.y - mean.y, q.z - mean.z]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += d[r] * d[c]; }
    const mul = v => new THREE.Vector3(C[0][0] * v.x + C[0][1] * v.y + C[0][2] * v.z, C[1][0] * v.x + C[1][1] * v.y + C[1][2] * v.z, C[2][0] * v.x + C[2][1] * v.y + C[2][2] * v.z);
    const power = (v, off) => { for (let n = 0; n < 60; n++) { v = mul(v); if (off) v.addScaledVector(off, -v.dot(off)); v.normalize(); } return v; };
    const wrist = at(`${side}Hand`), forearm = wrist.clone().sub(at(`${side}ForeArm`)).normalize();
    const length = power(forearm.clone()), width = power(new THREE.Vector3(.3, .5, .8).normalize(), length), palm = length.clone().cross(width).normalize();
    const bend = THREE.MathUtils.radToDeg(Math.acos(Math.abs(length.dot(forearm))));
    const facing = THREE.MathUtils.radToDeg(Math.acos(Math.abs(palm.x)));
    assert.ok(bend < 8, `${side} wrist bent ${bend.toFixed(1)}°`);
    assert.ok(facing < 30, `${side} palm ${facing.toFixed(1)}° from facing the other hand`);
  }
});

// #1549 「先把牙齒藏起來，然後才開始講話」: Luna's lips are closed until she speaks.
test('Luna has a mouthClosed morph; the mouth keeps it shut at rest and opens it for a line, easing', async () => {
  const { createMouthMotion, CLOSE_SECONDS } = await import('../src/coach/watch/mouth.js');
  const model = await loadCharacter(); let has = false; model.traverse((o) => { if (o.morphTargetDictionary?.mouthClosed !== undefined) has = true; }); assert.equal(has, true);
  const mouth = createMouthMotion(model); assert.equal(mouth.closed, 1, 'shut at rest');
  mouth.setAmount(0, true, 0); mouth.setAmount(.3, true, CLOSE_SECONDS / 2); assert.ok(mouth.closed > 0 && mouth.closed < 1, 'opening, not at once');
  mouth.setAmount(.4, true, CLOSE_SECONDS * 2); assert.equal(mouth.closed, 0, 'open while she speaks');
  mouth.setAmount(0, true, CLOSE_SECONDS * 2.05); assert.equal(mouth.closed, 0, 'a pause between syllables does not shut it');
  mouth.setAmount(0, false, CLOSE_SECONDS * 3); mouth.setAmount(0, false, CLOSE_SECONDS * 5); assert.equal(mouth.closed, 1, 'shut again after the line');
});

// issue 1747: her recipe ran glb_edit, then recolour …: mouth_open, teeth and mouth_closed were missing, so a rebuild had no
// mouth shapes, no teeth, and no lip sheet (it shows only through mouthClosed).
test('issue 1747: luna-source.json builds with every tools/coach-glb step its modifications name, mouth before colour', () => {
  const src = JSON.parse(readFileSync('public/models/luna-source.json', 'utf8'));
  const steps = [...src.build.matchAll(/tools\/coach-glb\/(\w+)\.py/g)].map(m => m[1]);
  const named = new Set(src.modifications.flatMap(m => [...m.matchAll(/tools\/coach-glb\/(\w+)\.py/g)].map(x => x[1])));
  for (const n of named) if (!['fit_outlines', 'teeth_rays', 'jaw'].includes(n)) assert.ok(steps.includes(n), n);
  const at = n => steps.indexOf(n);
  assert.ok(at('glb_edit') < at('mouth_open') && at('mouth_open') < at('teeth') && at('teeth') < at('mouth_closed') && at('mouth_closed') < at('recolour') && at('recolour') < at('lip_patch'), steps.join(' → '));
  assert.ok(src.modifications.some(m => /issue 1549/.test(m) && /mouth_closed\.py/.test(m)));
});
