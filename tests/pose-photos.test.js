// 姿勢對照 (src/courses/README.md; the person, 2026-12-21: 「開發比對用的，課程json 要有link」, issue 1496): every lesson of
// a course pack carries the photo it was compared with, and what was found for each part, deformation included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPhoto, PHOTO_PARTS } from '../src/courses/pack.js';
import { ALL_LESSONS } from '../src/courses/index.js';

test('every course-pack lesson links the photo it was compared with', () => {
  const pack = JSON.parse(readFileSync(new URL('../course-packs/yoga1-standing.json', import.meta.url)));
  for (const l of pack.lessons) {
    assert.ok(l.photo, `${l.id}: no photo; compare it (README「姿勢對照」) and write photo`);
    const p = readPhoto(l.photo, l.id);
    for (const k of PHOTO_PARTS) assert.ok(p.result[k].length > 1, `${l.id}: result.${k}`);
    assert.ok(Object.values(p.result).some((r) => r.includes('變形')), `${l.id}: the result says whether the coach is deformed`);
    assert.deepEqual(ALL_LESSONS[`y1-${l.id}`].photo, p, `${l.id}: the app reads the same photo`);
  }
});

test('a photo must be a link, with a view, a date and every part', () => {
  const ok = { image: 'https://a.example/x.jpg', page: 'https://a.example/x', drive: 'https://drive.google.com/file/d/x/view', file: 'yj-x.jpeg', view: 'side', checked: '2026-12-21', result: Object.fromEntries(PHOTO_PARTS.map((k) => [k, '對'])) };
  assert.equal(readPhoto(ok, 'x').view, 'side');
  assert.throws(() => readPhoto({ ...ok, image: 'x.jpg' }, 'x'), /https/);
  assert.throws(() => readPhoto({ ...ok, view: 'top' }, 'x'), /view/);
  assert.throws(() => readPhoto({ ...ok, drive: undefined }, 'x'), /drive/);
  assert.throws(() => readPhoto({ ...ok, file: '../x.jpeg' }, 'x'), /file/);
  assert.throws(() => readPhoto({ ...ok, checked: 'today' }, 'x'), /checked/);
  assert.throws(() => readPhoto({ ...ok, result: { hands: '對' } }, 'x'), /result/);
});

// The person, 2026-12-21 「注意事項有合併進來嗎？」: only 9 of 20 lessons carried them. Every pack lesson has its
// suggested hold, what it trains and what to look out for, and the app reads them (shown in the text under her).
test('every pack lesson has hold, muscle and caution, read by the app', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const pack = JSON.parse(readFileSync(new URL('../course-packs/yoga1-standing.json', import.meta.url)));
  for (const l of pack.lessons) {
    assert.ok(l.hold >= 5 && l.muscle && l.caution, `${l.id}: hold, muscle and caution`);
    const app = ALL_LESSONS[`y1-${l.id}`];
    assert.equal(app.caution, l.caution, `${l.id}: the app reads the caution`); assert.equal(app.muscle, l.muscle); assert.equal(app.hold, l.hold);
  }
});
