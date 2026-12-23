// The shorts seen close (the person, 2026-12-24: 「每個姿勢出圖，你看圖」): a dark crumpled patch at the groin and a corner in front of the lifted hip in 樹式, and
// a slit of light beside the thigh in a squat. In whole figures they cannot be seen, and hips that keep their round pass with all three (issue 2060).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { hipOutline, hipCrumple } from './helpers/skin-outline.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const CRUMPLED = 40, CORNERS = .16, SLITS = 1.4;
for (const [name, path] of [['Luna', 'public/models/luna-v2.glb'], ['阿中', 'public/coaches/man.glb']]) test(`issue 2060: ${name}: no crumpled groin and no corner in front of the lifted hip in 樹式, no slit beside the thighs in a squat`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), at = (id, t) => pose(t, id, coachMotionAt(id, t)); at('y1-mountain', 0); const crumpled = hipCrumple(model);
  for (const t of [17, 44]) { at('y1-tree', t); const cm = crumpled(); assert.ok(cm < CRUMPLED, `樹式 ${t} s: ${cm.toFixed(0)} cm of creases in the shorts`);
    for (const yaw of [-90, 90]) { const { corners } = hipOutline(model, yaw); assert.ok(corners < CORNERS, `樹式 ${t} s, from the side (${yaw}°): a corner of ${corners.toFixed(2)} cm²`); } }
  at('y1-squat', 13); for (const yaw of [-60, 60, 120]) { const { slits } = hipOutline(model, yaw); assert.ok(slits < SLITS, `深蹲 from ${yaw}°: ${slits.toFixed(2)} cm² of light between the shorts and the thigh`); }
});
