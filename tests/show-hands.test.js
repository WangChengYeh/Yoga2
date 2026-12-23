// Hands in the shows, with every coach of the app: on what they hold, and in the picture (issue 2070).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { loadCharacter } from './helpers/character.js';
import { nearest, COACH_FILES } from './helpers/inside.js';

test('issue 2070: 機器人訓練館: the egg is in her hands: in one as she takes it, between both palms after, with every coach', async () => {
  const brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } }), was = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    const R = (await import('../src/shows/robots.js')).default;
    for (const path of COACH_FILES) {
      const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
      const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await R.build({ THREE, rig }), egg = world.getObjectByName('Yoga2EggHers'), r = egg.geometry.parameters.radius;
      for (const [t, sides] of [[17.4, ['Left']], [18.1, ['Left', 'Right']], [20.8, ['Left', 'Right']], [24, ['Left', 'Right']], [26.6, ['Left', 'Right']], [28, ['Left', 'Right']], [29.2, ['Left', 'Right']]]) {
        player.frame(t, .5); world.updateMatrixWorld(true); const at = egg.getWorldPosition(new THREE.Vector3());
        for (const side of sides) { const gap = nearest(model, new RegExp(`${side}Hand`), at, 1.3) - r; assert.ok(gap < .005, `${path} ${t} s: ${side}: ${(gap * 100).toFixed(1)} cm from the egg`); }
      }
      player.dispose(); rig.end();
    }
  } finally { globalThis.document = was; }
});
test('issue 2070: 夜市格鬥: at the win her raised hands are in the picture, on every shape of screen, with every coach', async () => {
  const brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } }), was = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    const F = (await import('../src/shows/fighter.js')).default;
    for (const path of COACH_FILES) {
      const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
      const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await F.build({ THREE, rig, quality: 'high', loadGLB: async () => null });
      for (let t = 27; t < 30; t += .25) for (const aspect of [926 / 428, 1440 / 900, 428 / 926]) {
        const { camera: c } = player.frame(t, aspect); world.updateMatrixWorld(true); const cam = new THREE.PerspectiveCamera(c.fov, aspect, .05, 300); cam.position.set(...c.pos); cam.lookAt(...c.look); cam.updateMatrixWorld(true);
        for (const side of ['Left', 'Right']) { const at = rig.where(`${side}HandMiddle1`, new THREE.Vector3()); at.y += .1; assert.ok(at.project(cam).y < .82, `${path} ${t} s ${aspect.toFixed(2)}: ${side} ${at.y.toFixed(2)}`); }
      }
      player.dispose(); rig.end();
    }
  } finally { globalThis.document = was; }
});
