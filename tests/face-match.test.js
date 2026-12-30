// Luna's face against the AI pictures she was made after (docs/GLB_CHANGE.md, step 5, number 8). Measured on the Mac, not here
// (tools/coach-glb/compare_views.py needs MediaPipe): here, that it was done for the very model in this commit, with pictures that
// are in the repository, and that she passed. ChengYeh, 2026-12-25: 「这个 check 就是要 check」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const at = path => new URL(`../${path}`, import.meta.url), sha = path => createHash('sha256').update(readFileSync(at(path))).digest('hex');
const record = JSON.parse(readFileSync(at('tools/coach-glb/luna-match.json'), 'utf8')), limits = JSON.parse(readFileSync(at('tools/coach-glb/match-limits.json'), 'utf8')).mm, CORNER = JSON.parse(readFileSync(at('tools/coach-glb/match-limits.json'), 'utf8')).corner;
// The one Luna who is in the app though she does not pass: better than the one before her, with what is wrong written in luna-looked.json, issue 2924 and #2929
// (ChengYeh, 2026-12-26: 「新的GLB有變好, 就要merge」, and no need to ask for the next one that is better and not broken). The limits stay, her record says that she fails, and the next Luna is measured like any other.
const BEFORE = 'ee0df64579958eae72cde3e1c9ad7816024de98211fffe58a9de0501df558729'; // #2949, #2952 (PR 2958), next pass after 761b2cfa: the depth of her face, chin, shoulders, bust and hips. Beside 2e3760e7, the Luna before her, she is no worse to the eye in front, 45° and side, and at chest height (review2958/, review2958/main/) and nothing is broken (glb-ok, pose-sheet and 23/23 slow all pass; phone render at 390×844 loads). Six measures are over against the three pictures of the face before V6, one fewer than 761b2cfa — the 45° under the chin now passes (0.92/2.6 mm, limits 1.8/3.0). ChengYeh: better than the one online and not broken goes in
const WHOLE = ['top of the head', 'back of the head'], JUDGED = { front: ['cheeks', 'jaw and chin', 'top of the head'], 45: ['cheek to chin', 'under the chin'], side: ['mouth to chin', 'under the chin', ...WHOLE] };
const over = r => Object.entries(JUDGED).flatMap(([view, names]) => names.filter(n => { const got = r.pictures[view]?.mm?.[n]; return !got || !(got[0] <= limits[n][0] && got[1] <= limits[n][1]); }).map(n => `${view} ${n}`)).concat(r.pictures.front?.corner <= CORNER ? [] : ['front corner of the chin']);

test('issue 2218: the Luna in the app was held against her pictures, and her head is theirs', () => {
  const glb = sha('public/models/luna-v2.glb');
  assert.equal(record.glb, glb, 'another Luna, not measured yet: node tools/coach-glb/render_views.mjs, then compare_views.py --record (docs/GLB_CHANGE.md, step 5, number 8)');
  for (const view of Object.keys(JUDGED).filter(v => v !== 'front' || glb !== BEFORE)) { const p = record.pictures[view]; assert.ok(p, `no numbers for the ${view} picture: ${record.over.join('; ')}`);
    assert.match(p.file, /^tools\/coach-glb\/[\w-]+\/[\w.-]+\.(png|jpe?g|webp)$/); assert.ok(existsSync(at(p.file)), p.file); assert.equal(sha(p.file), p.sha256, p.file); }
  if (glb === BEFORE) return assert.ok(over(record).length && record.over.length, 'she was judged not good enough: a check that passes her is no use');
  assert.deepEqual([over(record), record.over], [[], []]);
});
// 「我们不是有讲要 AI 去直接看影像吗？怎么后来都不见了？」 (ChengYeh, 2026-12-25): numbers alone let a square chin through; someone looks, and writes what was seen.
const PLACES = ['下巴', '臉型', '眼睛', '鼻子', '嘴巴', '頭髮', '手機畫面'];
const unseen = looked => PLACES.filter(p => !(looked.seen?.[p]?.trim().length >= 4) || looked.seen[p].includes('沒看過'));
test('issue 2218: the whole face was looked at beside the pictures, and on a phone screen', () => {
  const looked = JSON.parse(readFileSync(at('tools/coach-glb/luna-looked.json'), 'utf8')), glb = sha('public/models/luna-v2.glb');
  assert.equal(looked.glb, glb, 'another Luna, not looked at yet: write what is seen in tools/coach-glb/luna-looked.json (docs/GLB_CHANGE.md, step 5, number 8)');
  if (glb === BEFORE) return assert.equal(looked.ok, false);
  assert.deepEqual(unseen(looked), [], 'not looked at'); assert.equal(looked.ok, true, 'looked at, and not good enough');
});
test('issue 2218: a place left out, or 「沒看過」, is not looked at', () => {
  const seen = Object.fromEntries(PLACES.map(p => [p, '和參考圖一樣']));
  assert.deepEqual(unseen({ seen }), []); assert.deepEqual(unseen({ seen: { ...seen, 下巴: '沒看過', 鼻子: '' } }), ['下巴', '鼻子']); assert.equal(unseen({}).length, PLACES.length);
});
test('issue 2218: a missing number never passes, and a chin on the limit does', () => {
  const good = { pictures: Object.fromEntries(Object.entries(JUDGED).map(([v, names]) => [v, { mm: Object.fromEntries(names.map(n => [n, limits[n]])) }])) };
  good.pictures.front.corner = CORNER;
  assert.deepEqual(over(good), []); assert.deepEqual(over({ pictures: { ...good.pictures, side: undefined, front: { ...good.pictures.front, corner: CORNER + 4 } } }), ['side mouth to chin', 'side under the chin', 'side top of the head', 'side back of the head', 'front corner of the chin']);
  assert.deepEqual(over({ pictures: { ...good.pictures, 45: { mm: { ...good.pictures[45].mm, 'cheek to chin': [1.01, 1.5] } } } }), ['45 cheek to chin']);
});
// tools/coach-glb/face_depth.py finds her skin and eyes by their place in the file: the Luna in the app has them there.
test('issue 2230: the depth of her face can be measured: the parts are where the tool looks, the average face is the one we credit', () => {
  const b = readFileSync(at('public/models/luna-v2.glb')), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), tool = readFileSync(at('tools/coach-glb/face_depth.py'), 'utf8');
  const skin = [...tool.match(/^SKIN = \{(.*?)\}/m)[1].matchAll(/(\d+): '(\w+)'/g)]; assert.equal(skin.length, 7); assert.ok(skin.some(([, , name]) => name === 'LipPatch'));
  for (const [, i, name] of skin) assert.equal(g.materials[g.meshes[0].primitives[i].material].name, name);
  assert.ok(readFileSync(at('THIRD_PARTY_ASSETS.md'), 'utf8').includes(sha('tools/coach-glb/canonical_face_model.obj')));
});

test('issue 2401: docs/GLB_CHANGE.md says what is true now: the limits are the limits, and every file it names is there', () => {
  const doc = readFileSync(at('docs/GLB_CHANGE.md'), 'utf8'), rows = { '45°：嘴巴以下到下巴': 'cheek to chin', '側面：嘴巴以下到下巴': 'mouth to chin', '45°：下巴底下': 'under the chin', '側面：下巴底下': 'under the chin', '側面：頭頂和髮髻': 'top of the head', '側面：後腦': 'back of the head', '正面：頭頂': 'top of the head', '正面：臉頰': 'cheeks', '正面：下顎和下巴': 'jaw and chin' };
  for (const [name, part] of Object.entries(rows)) { const cells = doc.split('\n').find(l => l.startsWith(`| ${name} |`))?.split('|').map(c => c.trim()); assert.ok(cells, name); assert.deepEqual(cells[2].split('／').map(Number), limits[part], name); }
  const named = [...new Set([...doc.matchAll(/`((?:tools|scripts|tests|docs|public|src)\/[\w./-]+\.\w+)`/g)].map(m => m[1]))], gone = named.filter(f => !existsSync(at(f))); assert.ok(named.length > 10); assert.deepEqual(gone, []);
});
