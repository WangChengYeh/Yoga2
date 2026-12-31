import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TEMPOS } from '../src/devices/sound-out/dance-time.js';
import { danceShot, PLAY_FOV, BODY, SHOW_MIN_SPAN } from '../src/devices/stage-camera/director.js';
import { dancer } from './helpers/dance-body.js';

const STYLES = Object.keys(TEMPOS);

test('issue 227: on an upright phone her hands and feet are in the picture while she dances', async () => {
  const body = await dancer('luna'), camera = new THREE.PerspectiveCamera(PLAY_FOV, 390 / 844, .1, 100), shot = danceShot(0, PLAY_FOV, 390 / 844); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld();
  assert.ok(BODY / (2 * shot.distance * Math.tan(PLAY_FOV * Math.PI / 360)) >= SHOW_MIN_SPAN / 2 - 1e-9, 'near enough');
  for (const style of STYLES) { let out = 0, n = 0; body.frames(style, 30, f => { for (const name of ['LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase', 'Head']) { const p = f.at(name).project(camera); n++; if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) out++; } }, { fps: 10 }); assert.ok(out / n < .05, `${style}: ${(100 * out / n).toFixed(1)} % out of the picture`); }
});
