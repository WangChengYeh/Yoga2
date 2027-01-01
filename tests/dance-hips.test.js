import test from 'node:test';
import assert from 'node:assert/strict';
import { danceAt, footYaw, HIP_IN, HIP_OUT, MANNERS } from '../src/coach/roam/dance/choreo.js';
import { songDanceAt } from '../src/show-kit/dance-party.js';
import { TEMPOS } from '../src/devices/sound-out/dance-time.js';

// ChengYeh, 2027-01-01: 「腿跟腰…這個關係式是要對的」. In a turn the feet stayed as they were put while she went round, and a thigh was wrung 144 degrees in its
// hip, in every song and with every coach (docs/DANCE.md, 轉身). A foot points no farther from where her pelvis faces than a hip turns.
const STYLES = Object.keys(TEMPOS), WHO = Object.keys(MANNERS), DEG = 180 / Math.PI;
/** How far her feet are past what a hip gives (degrees), at this moment of a dance. */
const past = (d) => Math.max(...[['left', 1], ['right', -1]].map(([side, one]) => { const a = (d.feet[side].yaw - d.yaw - d.pelvis.turn) * one; return Math.max(a - HIP_OUT, -a - HIP_IN); })) * DEG;
const song = (...sections) => ({ bpm: 120, phase: 0, duration: 8, sections });

test('issue 3034: in every dance of every coach the feet come round with the hips', () => {
  const bad = []; for (const style of STYLES) for (const who of WHO) for (const seconds of [10, 24, 100 * 60 / TEMPOS[style].bpm]) for (let t = 0; t <= seconds; t += .15) { const a = past(danceAt(style, seconds, t, who)); if (a > .1) bad.push(`${who} ${style} ${t.toFixed(1)} of ${seconds.toFixed(0)} s: ${a.toFixed(0)} too far`); }
  assert.deepEqual(bad.slice(0, 20), []);
});
test('issue 3034: and where a song goes from one dance into another, a freeze or the ending', () => {
  const bad = []; for (const from of STYLES) for (const to of STYLES) for (let beatOff = 0; beatOff < 16; beatOff += 1.5) for (const then of [{ beatOff: 4 }, { freezeBeat: 14 }, { ending: true }]) {
    const s = song({ start: 0, end: 4.3, style: from, beatOff }, { start: 4.3, end: 9, style: to, ...then });
    for (const t of [4.4, 4.46, 4.55]) { const a = past(songDanceAt(s, t, 'luna').d); if (a > .1) bad.push(`${from} to ${to} ${JSON.stringify(then)} ${t.toFixed(2)} s: ${a.toFixed(0)} too far`); }
  }
  assert.deepEqual(bad.slice(0, 20), []);
});
test('issue 3034: a foot within reach stays as it was put, and one left behind comes along without a jump', () => {
  for (const side of [1, -1]) for (const facing of [0, 2.5, -7]) {
    for (const a of [-20, 0, 30, 44]) assert.ok(Math.abs(footYaw(facing + side * a / DEG, facing, side) - (facing + side * a / DEG)) < 1e-9, `${a} degrees out is left alone`);
    let was = null; for (let a = -200; a <= 200; a++) { const now = (footYaw(facing + side * a / DEG, facing, side) - facing) * side; assert.ok(now <= HIP_OUT && now >= -HIP_IN); if (was !== null) assert.ok(now >= was && now - was < 1.01 / DEG, `no jump at ${a}`); was = now; }
  }
});
