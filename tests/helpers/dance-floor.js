// What a dancing body must keep to, for one coach (tests/dance-luna.test.js, -man, -orange).
import assert from 'node:assert/strict';
import { dancer } from './dance-body.js';
import { TEMPOS, danceTime } from '../../src/devices/sound-out/dance-time.js';

const SLIDE = .25 /* m/s a planted foot's ball may drift for a frame */, UNDER = .012 /* m */, FLIP = 7000 /* degrees a second */, FPS = 30;
export async function dancesOnTheFloor(coach, half = null) {
  const body = await dancer(coach), slides = [], under = [], flips = [], claps = [], JOINTS = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'Head', 'Spine2'];
  const styles = Object.keys(TEMPOS).filter((_, i) => half == null || i % 2 === half);
  for (const style of styles) {
    const time = danceTime(style, 30); let was = null;
    body.frames(style, 30, f => {
      const say = `${style} ${f.move.name}${f.move.mirror ? '~' : ''} ${f.move.count.toFixed(2)}`, now = { feet: {}, joints: JOINTS.map(f.local), d: f.dance, high: f.state.y };
      for (const [side, Side] of [['left', 'Left'], ['right', 'Right']]) {
        const ball = now.feet[side] = f.at(`${Side}ToeBase`), foot = f.dance.feet[side]; if (ball.y - body.stood[`${Side}ToeBase`].y < -UNDER) under.push(`${say} ${side}`);
        const old = was?.d.feet[side], still = old && Math.hypot(foot.x - old.x, foot.z - old.z) < 1e-5 && Math.abs(foot.face - old.face) < 1e-5 && foot.y < .004 && f.state.y < .005 && was.high < .005;
        if (still) { const v = Math.hypot(ball.x - was.feet[side].x, ball.z - was.feet[side].z) * FPS; if (v > SLIDE) slides.push(`${say} ${side} ${v.toFixed(2)} m/s`); }
      }
      if (was) now.joints.forEach((q, i) => { const by = q.angleTo(was.joints[i]) * 180 / Math.PI * FPS; if (by > FLIP) flips.push(`${say} ${JOINTS[i]} ${Math.round(by)}°/s`); });
      was = now;
    }, { fps: FPS, to: Math.min(30, 27 * time.beat) /* every move once */ });
  }
  // The hands at 輕快舞's grapevine clap and 安打舞's rally.
  if (half == null || half === 0) for (const [style, name, count] of [['happy', 'vine', 4], ['hit', 'rally', 3]]) { const time = danceTime(style, 10), part = time.parts.find(p => p.name === name), t = (part.at + count - 1 + .03) * time.beat; let apart = null; body.frames(style, 10, f => { apart ??= f.at('LeftHandMiddle1').distanceTo(f.at('RightHandMiddle1')); }, { fps: 60, from: t, to: t + .02 }); if (!(apart < .13)) claps.push(`${style} ${name}: ${apart?.toFixed(3)} m`); }
  assert.deepEqual(slides, [], 'a standing foot slides'); assert.deepEqual(under, [], 'through the floor'); assert.deepEqual(flips, [], 'a joint flips'); assert.deepEqual(claps, [], 'the hands do not meet');
}
