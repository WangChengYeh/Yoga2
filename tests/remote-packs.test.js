// A course told to the AI, all the way (issue 2477; ChengYeh, 2026-12-26: 「把这个流程串通」): over MCP it reads how one is written, sends one that is wrong, is told
// where, sends it right, and after the page is loaded again it is in the list; one that is there is taken down, changed, sent back, and gone back from.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = () => { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) }; };
globalThis.localStorage = store(); const session = store();
const V = JSON.parse((await import('node:fs')).readFileSync('version.json', 'utf8')).version;
const { createRemotePacks, EXAMPLE, PART } = await import('../src/flow/remote-packs.js'), { createRemoteCommands } = await import('../src/flow/remote-commands.js'), { createRemoteHttp } = await import('../src/flow/remote-http.js');
const { mergePacks, firstCourse } = await import(`../src/coach/lesson/course.js?v=${V}`), { savedPacks, PACK_MAX_BYTES } = await import('../src/courses/pack.js');

const opened = [], phone = () => createRemoteHttp({ version: '1', commands: createRemoteCommands({ ready: () => true, packs: createRemotePacks({ session, open: c => opened.push(c) }) }) });
let http = phone(); const tool = async (name, args = {}) => { const a = await http.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const r = JSON.parse(a.body).result, text = r.content.map(c => c.text).join('\n'); return { failed: Boolean(r.isError), text, data: (() => { const at = text.indexOf('{'); try { return JSON.parse(text.slice(at)); } catch { return null; } })() }; };
/** The page as it is after it was loaded again. */
const after = () => mergePacks(savedPacks());

test('issue 2477: told what lesson is wanted, the AI writes it: how one is written, a wrong one with where it is wrong, the right one, and it is in the list and begun', async () => {
  const how = await tool('get_course_pack'); assert.match(how.text, /深蹲大腿 0–100/); assert.deepEqual(how.data.example, EXAMPLE); assert.equal(how.data.packs[0].from, 'built-in');
  const mine = { ...structuredClone(EXAMPLE), id: 'back-care', name: '背的課' }; mine.courses[0].name = '背部放鬆'; mine.lessons[0].steps[2].seconds = 500;
  let r = await tool('add_course_pack', { pack: JSON.stringify(mine) }); assert.ok(r.failed); assert.match(r.text, /easy-squat 第 3 步.*1 到 120 秒/); assert.equal(savedPacks().length, 0, 'nothing was put in');
  mine.lessons[0].steps[2].seconds = 10; r = await tool('add_course_pack', { pack: JSON.stringify(mine) }); assert.equal(r.failed, false, r.text); assert.deepEqual(opened, ['back-care-easy']);
  const now = after(); assert.ok(now.courses.some(c => c.id === 'back-care-easy' && c.name === '背部放鬆')); assert.equal(now.errors.length, 0); assert.ok(now.lessons['back-care-easy-squat'].duration > 20);
  assert.equal(firstCourse({ courses: now.courses, packs: now.packs }).id, 'back-care-easy', 'opened with no course asked for: the new one; the app\'s own are still in the list'); assert.ok(now.courses.some(c => c.id === 'basic'));
  const again = createRemotePacks({ session, open() {} }); assert.match(again.news(), /加了新的課：背部放鬆/); assert.equal(again.news(), null, 'said once');
});

test('issue 2477: a pack that is there is taken down in pages, changed, sent back in parts; the one before comes back, and nothing is lost by it', async () => {
  let text = '', next = 0; do { const r = await tool('get_course_pack', { pack: 'y1', next }); text += r.data.text; next = r.data.next ?? null; } while (next); const pack = JSON.parse(text), name = pack.courses[0].name;
  pack.lessons[0].tip = '改過的要領'; const changed = JSON.stringify(pack), of = Math.ceil(changed.length / PART); assert.ok(of > 1 && Buffer.byteLength(changed) <= PACK_MAX_BYTES);
  for (let part = 1; part <= of; part++) { const r = await tool('add_course_pack', { pack: changed.slice((part - 1) * PART, part * PART), part, of }); assert.equal(r.failed, false, r.text); }
  const first = pack.lessons[0].id; assert.equal(after().lessons[`y1-${first}`].tip, '改過的要領'); assert.ok(after().courses.some(c => c.name === name), 'in the place of the old one');
  assert.ok((await tool('add_course_pack', { pack: 'x', part: 3, of: 3 })).failed, 'out of turn');
  assert.equal((await tool('restore_course_pack', { pack: 'y1' })).failed, false); assert.notEqual(after().lessons[`y1-${first}`].tip, '改過的要領', 'the app\'s own again'); await tool('restore_course_pack', { pack: 'y1' }); assert.equal(after().lessons[`y1-${first}`].tip, '改過的要領', 'and back');
  assert.ok((await tool('restore_course_pack', { pack: 'nobody' })).failed); assert.ok((await tool('get_course_pack', { pack: 'nobody' })).failed);
  // Both kept: another id and another name.
  pack.id = 'y1-mine'; pack.name = '我的版本'; pack.courses.forEach((c, i) => { c.name = `我的第${i + 1}課`; }); const both = JSON.stringify(pack); for (let part = 1, n = Math.ceil(both.length / PART); part <= n; part++) assert.equal((await tool('add_course_pack', { pack: both.slice((part - 1) * PART, part * PART), part, of: n })).failed, false);
  assert.ok(after().courses.some(c => c.name === name) && after().courses.some(c => c.name === '我的第1課'));
});
