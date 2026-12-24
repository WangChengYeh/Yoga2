// Every lesson says where its teaching comes from and is checked against it (the person, 2026-12-12:
// 「每一個動作…引用的來源…都需要把它列成 reference…根據這些 reference 去 check 我們的知識有沒有正確」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { MEASURES, checkLesson } from '../src/coach/watch/pose-measure.js';
import { readPack, PackError } from '../src/courses/pack.js';
import template from '../src/courses/packs/yoga1-standing.js';

test('every lesson lists its references and checks', () => {
  for (const [id, l] of Object.entries(ALL_LESSONS)) {
    assert.ok(l.references.length > 0, `${l.name} (${id}) has no reference`);
    for (const r of l.references) {
      assert.match(r.url, /^https:\/\//, `${l.name}: ${r.title}`);
      assert.ok(r.title && r.kind, `${l.name}: a reference without title or kind`);
    }
    assert.ok(l.checks.length > 0, `${l.name} (${id}) has no check against its references`);
    assert.ok(l.checkAt.length > 0, `${l.name} (${id}) has no time to check`);
    const keys = l.references.map((r) => r.key);
    for (const c of l.checks) {
      assert.ok(Object.hasOwn(MEASURES, c.measure), `${l.name}: unknown measure ${c.measure}`);
      assert.ok(keys.includes(c.ref), `${l.name}: check「${c.say}」cites ${c.ref}, not in its references`);
    }
  }
});

// 阿橘 is built like a cat: a head wider than his shoulders, arms that end where his head does, short legs under wide hips. What the guides ask and his body
// cannot give has his own number here, by the hold and the measure, as near as he comes (docs/POSE_REVIEW.md「阿橘做不到的」); everything else is as for the others.
const HIS = { armRaise: { min: 145 } /* past his cheeks, the hands as high as his ears */, armGap: { max: 60 } /* 左右側伸展 */, feetWidth: { min: 1.9 }, 'reach-behind armRaiseLow': { max: 65 }, 'y1-deep-fold trunkForward': { min: 110 } /* his crown is at the mat */,
  'y1-evening trunkForward': { min: 110 }, 'y1-fold-flex trunkForward': { min: 110 }, 'y1-cat-cow trunkForward': { min: 50 } };
for (const [who, file] of [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`${who === 'Luna' ? '' : 'issue 2060: '}${who} agrees with every reference check in every hold`, async () => {
  const model = await loadCharacter(file), pose = prepareStandingCoach(model), wrong = [];
  for (const l of Object.values(ALL_LESSONS)) for (const { check, time, value, ok } of checkLesson(l, pose, model)) {
    if (ok) continue;
    const his = who === '阿橘' && (HIS[`${l.id} ${check.measure}`] ?? HIS[check.measure]); if (his && value >= (his.min ?? -Infinity) && value <= (his.max ?? Infinity)) continue;
    const ref = l.references.find((r) => r.key === check.ref);
    wrong.push(`${l.name} ${time} 秒：「${check.say}」（${ref.title}）要${check.min === undefined ? ` 最多 ${check.max}` : check.max === undefined ? ` 至少 ${check.min}` : ` ${check.min}–${check.max}`} ${MEASURES[check.measure][1]}，量到 ${check.measure} = ${value}`);
  }
  assert.deepEqual(wrong, []);
});

test('a pack with a bad reference or check is refused, in words', () => {
  const pack = () => structuredClone(template);
  const refused = (change, words) => { const p = pack(); change(p); assert.throws(() => readPack(p), (e) => e instanceof PackError && e.message.includes(words)); };
  refused((p) => { Object.values(p.references)[0].url = 'http://example.com'; }, 'https://');
  refused((p) => { Object.values(p.references)[0].kind = 'rumour'; }, 'kind');
  refused((p) => { p.lessons[0].references.push('nowhere'); }, 'nowhere');
  refused((p) => { p.lessons[0].checks[0].measure = 'beauty'; }, 'measure');
  refused((p) => { p.lessons[0].checks[0].ref = Object.keys(p.references).find((k) => !p.lessons[0].references.includes(k)); }, 'ref');
  refused((p) => { delete p.lessons[0].checks[0].min; delete p.lessons[0].checks[0].max; }, 'min 或 max');
  const ok = readPack(pack());
  assert.ok(ok.lessons.every((l) => l.references.length && l.checks.length));
});
