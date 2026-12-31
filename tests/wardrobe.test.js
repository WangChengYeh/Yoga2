// Cosplay 館 (the person, 2026-12-17: 「點他就下載使用」): a tap downloads that coach, keeps it and starts the page again;
// one still being made cannot be had; it is a building without a lesson, so nothing counts it as a level to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { COACHES, coachNow, coachFile } from '../src/coach/model/coaches.js';
import { createCoachSwitch } from '../src/coach/model/coach-glb.js';
import { createWardrobe } from '../src/flow/wardrobe.js';
import { initialLevelState, reduceLevel } from '../src/flow/play-levels-state.js';
import { isLesson, isOpen, currentChapter, levelOrder } from '../src/coach/roam/level-layout.js';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';

const make = (opts = {}) => {
  const said = [], did = [], lines = []; let name = opts.name ?? null, w;
  const net = { get: async (url, o) => { did.push(url.replace(/^.*coaches/, 'coaches')); if (opts.offline) throw new Error('offline'); o.onProgress?.({ got: 3_000_000 }); return new Uint8Array([1]); } };
  const store = { save: async (glb, n) => { did.push(`save ${n}`); name = n; }, remove: async () => { did.push('remove'); name = null; } };
  w = createWardrobe({ ...(opts.coaches ? { coaches: opts.coaches } : {}), current: () => name, net, change: createCoachSwitch({ store, load: async () => did.push('checked'), reload: () => did.push('reload') }), say: t => said.push(t), changed: () => lines.push(w.view.warning), onFailure: (m, code) => did.push(code) });
  return { w, did, lines };
};
test('a tap on 阿橘 downloads it (how far it is shows), keeps it and starts again; on Luna, back to her', async () => {
  const a = make(); a.w.enter();
  assert.deepEqual(a.w.view.options.map(o => [o.text, o.lacks || null]), [['Luna', '現在的教練'], ['阿橘', null], ['阿中', null], ['大肥魚', null]]);
  assert.equal(await a.w.chooseById('orange'), true);
  assert.deepEqual(a.did, [`coaches/orange.glb?v=h-${COACHES[1].sha}`, 'save 阿橘', 'reload']);
  assert.ok(a.lines.some(l => /下載阿橘… 3\.0 \/ 6\.2 MB/.test(l)), a.lines.join('|'));
  assert.equal(a.w.view.note, '現在：阿橘');
  // A second tap while the page is starting again writes nothing (issue 926).
  assert.equal(await a.w.chooseById('orange'), false); assert.equal(await a.w.chooseById('luna'), false); assert.equal(a.did.length, 3);
  const b = make({ name: '阿橘' }); assert.equal(await b.w.chooseById('luna'), true); assert.deepEqual(b.did.slice(-2), ['remove', 'reload']);
});
test('issue 1126: 大肥魚 can be selected in the Cosplay 館 and is recognised on the next visit', async () => {
  const a = make(); a.w.enter();
  const index = a.w.view.options.findIndex(o => o.text === '大肥魚');
  assert.equal(a.w.view.options[index].picture, coachFile('da-fei-yu.webp'));
  assert.equal(await a.w.choose(index), true);
  const coach = coachNow('大肥魚');
  assert.equal(coach.id, 'da-fei-yu');
  assert.deepEqual(a.did, [`coaches/da-fei-yu.glb?v=h-${coach.sha}`, 'save 大肥魚', 'reload']);
  const b = make({ name: coach.name }); b.w.enter();
  assert.equal(b.w.view.options[index].lacks, '現在的教練');
  assert.equal(await b.w.chooseById('luna'), true);
});
test('one still being made, the coach already here, and no network: she stays, and the bar says why', async () => {
  const a = make({ coaches: [...COACHES, { id: 'next', name: '下一位', picture: 'next.webp', ready: false }] }); assert.equal(await a.w.chooseById('next'), false); assert.match(a.w.view.warning, /還在準備/);
  assert.equal(await a.w.chooseById('luna'), false); assert.match(a.w.view.warning, /現在的教練就是Luna/); assert.deepEqual(a.did, []);
  const b = make({ offline: true }); assert.equal(await b.w.chooseById('orange'), false);
  assert.match(b.w.view.warning, /沒有換成/); assert.ok(!b.did.includes('reload') && b.did.includes('COACH_CHANGE_FAILED'));
});
test('the files are there and are the ones named; the person’s own GLB is none of them', () => {
  for (const c of COACHES) {
    assert.ok(readFileSync(`public/coaches/${c.picture}`).length < 60_000, c.picture);
    if (!c.file) continue;
    const bytes = readFileSync(`public/coaches/${c.file}`); assert.equal(bytes.length, c.bytes);
    assert.ok(createHash('sha256').update(bytes).digest('hex').startsWith(c.sha), c.file);
  }
  assert.equal(coachNow(null).id, 'luna'); assert.equal(coachNow('阿橘').id, 'orange'); assert.equal(coachNow('橘子').id, 'orange', 'kept under the name before (issue 818)'); assert.equal(coachNow('mine.glb'), null); assert.equal(coachNow('男教練').id, 'man');
  const page = { documentElement: { dataset: { modelUrl: 'https://x.y/app/public/models/luna-v2.glb?v=h-1' } } };
  assert.equal(coachFile('a.glb', 'ab12', page), 'https://x.y/app/public/coaches/a.glb?v=h-ab12');
});
test('the Cosplay 館 is no lesson: in by its door to choosing, out to the map, always open, never the next level', () => {
  const order = levelOrder(LEVELS, CHAPTERS), here = order.find(l => l.id === 'cosplay'), done = Object.fromEntries(order.filter(isLesson).map(l => [l.id, 1]));
  let s = reduceLevel(initialLevelState(), { type: 'go', id: 'cosplay' }, { order }); s = reduceLevel(s, { type: 'entered' }, { order }); assert.equal(s.phase, 'choose');
  for (const type of ['skip', 'show-done', 'at-mat', 'lesson-done', 'next']) assert.equal(reduceLevel(s, { type }, { order }), s, type);
  assert.equal(reduceLevel(s, { type: 'map' }, { order }).phase, 'map');
  assert.ok(isOpen(order, {}, order.indexOf(here))); assert.equal(isLesson(here), false); assert.equal(currentChapter(order, done), order.at(-1).chapter);
});
test('after the change the new coach stands in the street before the door, not behind a house (issue 787’s kept place)', () => {
  assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /whereOnMap\(\) \{[\s\S]{0,200}doorFront\(gate\.spot\)/);
});
test('a line of the room\'s own (Luna\'s clothes, issue 811) shows on the bar, and goes', () => {
  let drawn = 0; const w = createWardrobe({ changed: () => drawn++ }); w.tell('再點 3 下'); assert.equal(w.view.warning, '再點 3 下'); w.tell(''); assert.equal(w.view.warning, ''); assert.equal(drawn, 2);
});

test('issue 926: a kept coach that cannot be read any more is fetched once more and kept again; a file of one\'s own says so', async () => {
  const { loadSavedCoach } = await import('../src/coach/model/coach-glb.js'), bad = new Blob(['x']), good = new Blob(['good']), kept = []; let told = 0;
  const opts = name => ({ store: { load: async () => ({ glb: bad, name }), save: async (glb, n) => kept.push([glb, n]) }, load: async ({ glb }) => { if (glb === bad) throw new Error('The I/O read operation failed.'); return { model: 1 }; }, again: async n => (n === '阿中' ? good : null), onAgain: () => told++ });
  const coach = await loadSavedCoach(opts('阿中')); assert.equal(coach.name, '阿中'); assert.equal(coach.glb, good); assert.deepEqual(kept, [[good, '阿中']]); assert.equal(told, 1);
  await assert.rejects(loadSavedCoach(opts('mine.glb')), /I\/O read/); assert.equal(kept.length, 1);
});

test('issue 1126: 「Bug. 人與人名」: changed where she stands, the room draws the others and the names again for the new coach', async () => {
  const { createWardrobe } = await import('../src/flow/wardrobe.js'); let current = '阿橘'; const drawn = [];
  const w = createWardrobe({ current: () => current, net: { get: async () => new Uint8Array() } });
  const draw = async () => { const got = await w.people({ TextureLoader: class {} , CanvasTexture: class {} }).catch(() => null); drawn.push(got?.me ?? 'x'); got?.whenChanged?.(draw); };
  await draw(); w.view; assert.equal(drawn.length, 1, 'nothing changed: not drawn again');
  current = '阿中'; w.view; await new Promise(r => setTimeout(r, 0)); assert.equal(drawn.length, 2, 'the coach changed: drawn again'); assert.equal(drawn[1], '阿中');
  w.view; await new Promise(r => setTimeout(r, 0)); assert.equal(drawn.length, 2, 'once');
});
test('issue 1146: 我的造型 has 移除造型; then a tap takes one off until 好了; issue 1147: each button has its small picture', async () => {
  const { createWardrobe } = await import('../src/flow/wardrobe.js');
  let list = [{ id: 'a'.repeat(16), coach: 'Luna', number: 2, worn: false, picture: 'data:x' }, { id: 'b'.repeat(16), coach: 'Luna', number: 1, worn: false }]; const removed = [];
  const mine = { view: { state: 'none', line: '', coach: 'Luna' }, get made() { return list; }, watch() {}, picture: () => undefined, remove: async id => { removed.push(id); list = list.filter(o => o.id !== id); return true; }, again: async () => true };
  const w = createWardrobe({ mine, clothes: null });
  const view = () => w.view, pick = text => view().options.find(o => o.text === text).index;
  await w.choose(view().options.find(o => o.text === '我的造型').index);
  assert.equal(view().options[0].picture, 'data:x');
  await w.choose(pick('移除造型')); assert.equal(view().ask, '要拿掉哪一套？');
  assert.deepEqual(view().options.map(o => o.text), ['造型 2', '造型 1', '好了']);
  await w.choose(pick('造型 1')); assert.deepEqual(removed, ['b'.repeat(16)]);
  await w.choose(pick('好了')); assert.ok(view().options.some(o => o.text === '① 存參考圖'));
});
