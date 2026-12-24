// A show's double of the coach (beach, fighter, wrestle) is a copy of the prepared model: from 0.20.32 the copy threw, and 第 3、6、7 關 went straight to the lesson (issue 2090).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadCharacter } from './helpers/character.js';
import * as THREE from 'three';
import { twinRegions } from '../src/show-kit/twin.js';
import { prepareStandingCoach, followHalves } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

for (const [name, path] of [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`issue 2090: ${name}, made ready for the lessons, can be copied, and the copy stands on its own bones`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model); pose(5, 'y1-tree', ALL_LESSONS['y1-tree'].motion(5));
  const twin = clone(model), own = new Set(), skins = []; twin.traverse((o) => { if (o.isBone) own.add(o); if (o.isSkinnedMesh) skins.push(o); });
  assert.ok(skins.length && skins.every((o) => o.skeleton.bones.every((b) => own.has(b))), 'no bone of the first one');
  model.traverse((o) => assert.doesNotThrow(() => JSON.stringify(o.userData), o.name));
});

test('issue 2099: in a show the half joints go after the bones the show turns, hers and her double\'s; the double\'s shorts are one colour up to the hips', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model); pose(5, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(5)); const twin = clone(model);
  const bone = (of, name) => { let b; of.traverse((o) => { if (o.isBone && o.name === name) b = o; }); return b; };
  for (const who of [model, twin]) {
    for (const [name, share] of [['LeftUpLeg', .5], ['LeftLeg', .5], ['RightForeArm', .5]]) { const b = bone(who, name), half = bone(who, name + 'Half'), rest = new THREE.Quaternion().fromArray(half.userData.half.rest);
      b.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.6)); followHalves(who);
      assert.ok(Math.abs(half.quaternion.angleTo(rest) - 1.6 * half.userData.half.share) < 1e-6 && Math.abs(half.quaternion.angleTo(b.quaternion) - 1.6 * (1 - half.userData.half.share)) < 1e-6, `${name}: ${share}`); }
  }
  let of = 0; twin.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const region = twinRegions(mesh), { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; if (/UpLegHalf$/.test(mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name)) { of++; assert.equal(region[i * 3 + 1], 1, 'her shorts'); } } });
  assert.ok(of > 20, String(of));
});
