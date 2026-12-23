// issue 1751: the buttons of the 課程包 card (flow/pack-panel.js): 下載範本, 複製範本, 下載, 移除, 還原內建的, 套用. What a pack may hold: tests/course-pack.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const pack = (id, name, course) => JSON.stringify({ format: 'yoga2-course-pack/1', id, name, poses: { up: { arms: 160 } },
  lessons: [{ id: 'reach', name: `${name}上舉`, tip: '慢慢來', steps: [{ state: 'SETUP', seconds: 3, pose: 'stand', show: '站好', say: '站好' }, { state: 'HOLD', seconds: 6, pose: 'up', show: '停留', say: '停留' }] }],
  courses: [{ id: course, name: `${name}課`, lessons: ['reach'] }] });
const { BUILT_IN_PACKS } = await import('../src/courses/index.js'), built = BUILT_IN_PACKS[0].id;
// Two packs kept before the page loads: one of the person's own, and their version of a built-in one.
const MINE = pack('mine', '我的', 'c'), THEIRS = pack(built, '改過的', 'c'), kept = new Map([['yoga2.coursePacks', JSON.stringify([MINE, THEIRS])]]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) } });
const { setupPackPanel, packText } = await import('../src/flow/pack-panel.js');
const { savedPacks } = await import('../src/courses/pack.js'), { mergePacks } = await import('../src/coach/lesson/course.js');

function card({ clipboard = true, app = null } = {}) {
  const els = {}, saved = [], reloads = [], copied = [];
  const make = tag => ({ tag, value: '', textContent: '', open: false, children: [], on: {}, addEventListener(type, f) { this.on[type] = f; }, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, select() { this.selected = true; }, setAttribute() {}, remove() {}, style: {},
    click() { if (tag === 'a') saved.push({ name: this.download, blob: blobs.get(this.href) }); return this.on.click?.(); } });
  const blobs = new Map(), doc = { getElementById: id => (els[id] ||= make(id)), createElement: make, body: { append() {}, appendChild() {} }, execCommand: () => false };
  const win = { Blob, document: doc, location: { href: 'https://y.test/Yoga2/?course=mine-c&begun=1' }, setTimeout() {}, URL: { createObjectURL: b => { blobs.set('blob:1', b); return 'blob:1'; }, revokeObjectURL() {} },
    navigator: { clipboard: { writeText: async text => { if (!clipboard) throw new Error('refused'); copied.push(text); } } }, ...app };
  setupPackPanel({ doc, win, reload: course => reloads.push(course) });
  const rows = els['pack-list'].children.map(li => ({ name: li.children[0].textContent, note: li.children[1].textContent, buttons: Object.fromEntries(li.children[2].children.map(b => [b.textContent, b])) }));
  return { document: doc, els, saved, reloads, copied, rows, status: () => els['pack-status'].textContent };
}
const settled = () => new Promise(r => setImmediate(r));

test('issue 1751: 「下載範本」 and 「複製範本」 give a pack that can be uploaded as it is', async () => {
  const c = card(); c.els['pack-template'].click(); await settled();
  assert.equal(c.saved[0].name, 'yoga2-course-pack.json'); assert.equal(c.saved[0].blob.type, 'application/json'); assert.match(c.status(), /^已下載範本/);
  const text = await c.saved[0].blob.text(); assert.equal(text, packText(built));
  assert.deepEqual(mergePacks([text]).errors, [], 'it reads');
  c.els['pack-copy'].click(); await settled(); assert.deepEqual(c.copied, [text]); assert.match(c.status(), /^已複製範本/);
});

test('issue 1751: where the clipboard is refused the template is put in the box, open and selected', async () => {
  const c = card({ clipboard: false }); c.els['pack-copy'].click(); await settled(); await settled();
  assert.equal(c.els['pack-text'].value, packText(built)); assert.equal(c.els['pack-paste'].open, true); assert.equal(c.els['pack-text'].selected, true); assert.match(c.status(), /無法自動複製/);
});

test('issue 1751: in the Android app the template goes to the phone\'s folder, and the card says where', async () => {
  const given = [], c = card({ app: { Yoga2FileNative: { save: (name, mime, data) => { given.push([name, mime, Buffer.from(data, 'base64').toString()]); return '下載'; } } } });
  c.els['pack-template'].click(); await settled(); await settled();
  assert.deepEqual(given, [['yoga2-course-pack.json', 'application/json', packText(built)]]); assert.match(c.status(), /已存到手機的「下載」/);
});

test('issue 1751: each pack in the list says whose it is; 「移除」 and 「還原內建的」 take only that one, and the page starts again without its course', async () => {
  const c = card(), mine = c.rows.find(r => r.name === '我的'), theirs = c.rows.find(r => r.name === '改過的');
  assert.match(mine.note, /^你上傳的：我的課/); assert.deepEqual(Object.keys(mine.buttons), ['下載', '移除']);
  assert.match(theirs.note, /^你上傳的版本，取代內建的/); assert.deepEqual(Object.keys(theirs.buttons), ['下載', '還原內建的']);
  for (const r of c.rows.filter(r => r !== mine && r !== theirs)) assert.deepEqual([r.note.startsWith('內建：'), Object.keys(r.buttons).join()], [true, '下載'], r.name);
  mine.buttons['下載'].click(); await settled(); assert.equal(c.saved[0].name, 'yoga2-course-pack-mine.json'); assert.equal(await c.saved[0].blob.text(), MINE);
  mine.buttons['移除'].click(); assert.deepEqual(savedPacks(), [THEIRS]); assert.match(c.status(), /^已移除「我的」/);
  theirs.buttons['還原內建的'].click(); assert.deepEqual(savedPacks(), []); assert.match(c.status(), /^已還原「改過的」/);
  assert.deepEqual(c.reloads, [null, null]);
  const now = mergePacks(savedPacks()).packs.find(p => p.id === built); assert.deepEqual([now.uploaded, now.name], [false, BUILT_IN_PACKS[0].name], 'the built-in one is back');
});

test('issue 1751: 「套用」 with an empty box says so; a good one is kept and its course opens', () => {
  const c = card(); c.els['pack-apply'].click(); assert.match(c.status(), /還沒有文字/); assert.deepEqual(c.reloads, []);
  c.els['pack-text'].value = `  ${MINE}\n`; c.els['pack-apply'].click(); assert.deepEqual(savedPacks(), [MINE]); assert.deepEqual(c.reloads, ['mine-c']);
});

test('issue 688: a pack with broken JSON is refused in Chinese, in one line that says what to look for, not in the browser\'s own words', () => {
  const c = card(), box = c.document.getElementById('pack-text'); for (const text of ['{"id":1', 'nope', '{"format":"yoga2-course-pack/1",}']) { box.value = text; c.els['pack-apply'].click(); assert.equal(c.status(), '沒有加入：這不是完整的 JSON，看看是不是少了逗號、引號或括號。', text); }
  assert.deepEqual(c.reloads, []);
});

test('issue 1751: a browser that blocks storage: the pack is not added and why is said; the page does not start again into another course', () => {
  const c = card(), before = savedPacks(); localStorage.lasts = false;   // src/index.html own-storage
  try { c.document.getElementById('pack-text').value = MINE; c.els['pack-apply'].click(); assert.match(c.status(), /^沒有加入「我的」：這個瀏覽器不讓網頁存東西/); assert.deepEqual(c.reloads, []); assert.deepEqual(savedPacks(), before); } finally { delete localStorage.lasts; }
});
