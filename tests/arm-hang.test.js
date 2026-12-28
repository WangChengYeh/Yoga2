// 手臂垂下的位置 (#2941, the person: 「手臂下垂的時候，偏後面」): seen from the side her hanging arm lies along her back, flush with it at the elbow, the hand behind the shoulder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readyCoach } from './helpers/character.js';
import { stand, arms } from '../src/courses/kit.js';

const { model, pose } = await readyCoach(), at = (motion) => { pose(0, 'reach', motion); model.updateMatrixWorld(true); const p = {}; model.traverse((b) => { if (b.isBone) p[b.name] = b.matrixWorld.elements.slice(12, 15); }); return p; };
const lean = (p, from, to) => Math.atan2(p[to][2] - p[from][2], p[from][1] - p[to][1]) * 180 / Math.PI; // + forward
test('issue 2941: at rest the upper arm goes back along the trunk, the forearm hangs from the elbow, the hand and the middle finger behind the shoulder, both sides', () => {
  const p = at(stand); for (const s of ['Left', 'Right']) { const up = lean(p, `${s}Arm`, `${s}ForeArm`), low = lean(p, `${s}ForeArm`, `${s}Hand`); assert.ok(up < -6 && up > -9, `${s} upper arm ${up}`); assert.ok(low < 0 && low > -4, `${s} forearm ${low}`);
    for (const b of ['Hand', 'HandMiddle1', 'HandMiddle3']) { const back = p[`${s}Arm`][2] - p[s + b][2]; assert.ok(back > .02 && back < .07, `${s}${b} ${back} m behind the shoulder`); } }
});
test('issue 2941: an arm that a pose sends forward or back goes where the pose says', () => {
  for (const depth of [.5, -.5]) { const p = at({ ...stand, ...arms(.12, depth) }); for (const s of ['Left', 'Right']) assert.ok(Math.abs(lean(p, `${s}Arm`, `${s}ForeArm`) - Math.atan(depth / Math.cos(.12)) * 180 / Math.PI) < 1, `${s} ${depth}: ${lean(p, `${s}Arm`, `${s}ForeArm`)}`); }
});
