// A show's double of the coach (beach, fighter, wrestle) is a copy of the prepared model: from 0.20.32 the copy threw, and 第 3、6、7 關 went straight to the lesson (issue 2090).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

for (const [name, path] of [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`issue 2090: ${name}, made ready for the lessons, can be copied, and the copy stands on its own bones`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model); pose(5, 'y1-tree', ALL_LESSONS['y1-tree'].motion(5));
  const twin = clone(model), own = new Set(), skins = []; twin.traverse((o) => { if (o.isBone) own.add(o); if (o.isSkinnedMesh) skins.push(o); });
  assert.ok(skins.length && skins.every((o) => o.skeleton.bones.every((b) => own.has(b))), 'no bone of the first one');
  model.traverse((o) => assert.doesNotThrow(() => JSON.stringify(o.userData), o.name));
});
