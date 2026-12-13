import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadCharacter } from './helpers/character.js';

test('Luna asset: bundled checksum, mobile size, triangle budget and provenance are fixed',()=>{
  const meta=JSON.parse(readFileSync('public/models/luna-source.json','utf8'));
  const bytes=readFileSync('public/models/luna-v2.glb');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.output_sha256);
  assert.equal(bytes.length,meta.output_bytes);assert.ok(bytes.length<2500000);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const triangles=json.meshes.flatMap((mesh)=>mesh.primitives).reduce((sum,primitive)=>sum+json.accessors[primitive.indices].count/3,0);
  assert.ok(triangles<=40000);assert.equal(meta.license,'CC0-1.0');assert.equal(json.animations,undefined);
  assert.ok(json.meshes.some((mesh)=>mesh.extras?.targetNames?.includes('jawOpen')));
});
test('Luna rig uses the existing course joint contract and has a real mouth target',async()=>{
  const model=await loadCharacter();const names=[];let mouth=false;
  model.traverse((object)=>{if(object.isBone)names.push(object.name);if(object.isSkinnedMesh&&object.morphTargetDictionary?.jawOpen!==undefined)mouth=true;});
  for(const name of ['Hips','Spine','Spine1','Spine2','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftFoot','RightFoot'])assert.ok(names.includes(name),`missing ${name}`);
  assert.equal(mouth,true);
});

test('issue 341: the coach\'s normal detail is weak (the hem bake lit up as black specks and a frayed rim)', () => {
  const b = readFileSync('public/models/luna-v2.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
  const scale = j.materials[0].normalTexture.scale;
  assert.ok(scale > 0.2 && scale <= 0.4, `normalTexture.scale ${scale}`);
  assert.match(readFileSync('scripts/build-coach.py', 'utf8'), /NORMAL_STRENGTH=\.35/);
});

test('issue 419: the coach\'s neck is tilted back in the GLB (her head sat ahead of her shoulders)', async () => {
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

test('issue 426: arms up lift the shoulders\' outer ends; arms down leave them level', async () => {
  const THREE = await import('three');
  const { prepareStandingCoach } = await import('../src/rig.js');
  const m = await loadCharacter(), pose = prepareStandingCoach(m);
  const at = n => { let b; m.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b.getWorldPosition(new THREE.Vector3()); };
  const rise = side => { m.updateMatrixWorld(true); const a = at(`${side}Shoulder`), b = at(`${side}Arm`); return THREE.MathUtils.radToDeg(Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))); };
  // The collarbones slope down from the neck to the shoulders at rest, as a body's do (and the ChatGPT
  // avatar's rig); what counts is how far they lift with the arms up.
  pose(0, 'reach'); const rest = Object.fromEntries(['Left', 'Right'].map(s => [s, rise(s)]));
  for (const s of ['Left', 'Right']) assert.ok(rest[s] < -5 && rest[s] > -20, `${s} at rest ${rest[s]}`);
  pose(8, 'reach'); for (const s of ['Left', 'Right']) { const up = rise(s) - rest[s]; assert.ok(up > 25 && up < 45, `${s} arms up ${up}`); }
});
