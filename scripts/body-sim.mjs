// 身體模擬器 (issue 1498): a lesson's moments through src/coach/body/simulator.js, in words.
//   node scripts/body-sim.mjs y1-warrior-2@15 y1-down-dog@20 [--kg 55]
import { loadCharacter, position } from '../tests/helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { simulate } from '../src/coach/body/simulator.js';

const args = process.argv.slice(2), kgAt = args.indexOf('--kg'), weightKg = kgAt >= 0 ? Number(args[kgAt + 1]) : 55;
const model = await loadCharacter(), pose = prepareStandingCoach(model);
// The floor as the gravity check has it (tests/rig.test.js #1496): under her toes standing, before any pose.
const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02;
const at = (name) => { const p = position(model, name); return [p.x, p.y, p.z]; };
for (const a of args.filter((x, i) => !x.startsWith('--') && (kgAt < 0 || i !== kgAt + 1))) {
  const [id, t] = a.split('@'), lesson = ALL_LESSONS[id]; if (!lesson) { console.log(`${a}: no such lesson`); continue; }
  pose(+t, id, lesson.motion(+t)); model.updateMatrixWorld(true);
  const r = simulate(at, { weightKg, floor });
  console.log(`\n${lesson.name} ${id} ${t} 秒（體重 ${weightKg} kg）${r.off ? ' 沒有著地' : ''}${r.unbalanced > .02 ? ` 重心偏出 ${(r.unbalanced * 100).toFixed(0)} cm` : ''}`);
  console.log('  承重：' + r.contacts.map((c) => `${c.name} ${c.kg.toFixed(1)} kg (${c.percent.toFixed(0)}%${c.grip > .3 ? ` 摩擦 ${c.grip.toFixed(2)}` : ''})`).join('、'));
  console.log('  出力：' + r.muscles.slice(0, 6).map((m) => `${m.joint}${m.muscle} ${m.nm.toFixed(0)} N·m ${m.percent.toFixed(0)}% ${m.level}`).join('、'));
  const by = Object.fromEntries(r.joints.map((j) => [j.joint, j]));
  const show = (names) => names.map((n) => `${n} ${by[n].muscle} ${by[n].nm.toFixed(0)} N·m ${by[n].percent.toFixed(0)}%`).join('、');
  console.log('  伸展：' + (r.stretch.map((x) => `${x.side}${x.muscle} ${x.percent.toFixed(0)}%`).join('、') || '沒有'));
  console.log('  大腿：' + show(['左髖', '右髖', '左膝', '右膝']));
  console.log('  手臂：' + show(['左肩', '右肩', '左肘', '右肘']));
  console.log('  關節受力：' + ['左膝', '右膝', '左髖', '右髖', '左踝', '右踝', '左腕', '右腕', '腰'].map((n) => `${n} ${by[n].kg.toFixed(0)} kg（體重 ${by[n].times.toFixed(1)} 倍）`).join('、'));
  if (lesson.muscle) console.log('  課程寫的主要訓練：' + lesson.muscle);
}
