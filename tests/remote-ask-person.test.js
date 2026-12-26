// issue 2477 (ChengYeh, 2026-12-26: 「對，兩件都這樣改」): the camera on, and something of the person's taken away: the AI asks, the phone says what would happen, and
// only the person's own press does it; the AI is told how it went.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAskPerson } from '../src/devices/platform/ask-person.js';
import { createRemoteThings } from '../src/flow/remote-things.js';
import { REMOTE_TOOLS } from '../src/flow/remote-commands.js';

function page() {
  const els = {}, make = () => ({ attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } });
  const document = { getElementById: id => (els[id] ??= make()) }; let at = 1000; const ask = createAskPerson({ document, now: () => at });
  return { ask, els, later: ms => { at += ms; }, press: (id, event = { isTrusted: true }) => els[id].onclick?.(event), get open() { return 'open' in els['ask-person'].attrs; } };
}
const settle = () => new Promise(r => setTimeout(r, 2));

test('issue 2477: the AI asks for the camera: nothing happens until the person presses; a program\'s press and a finger already on its way do not count', async () => {
  const p = page(); let on = 0; const q = { about: 'camera on', title: '打開相機？', words: 'w', yes: '打開相機', does: () => { on++; return '開了'; } };
  assert.equal(p.ask.now, null); assert.deepEqual(p.ask.ask(q), { ok: true }); assert.equal(p.open, true); assert.equal(p.els['ask-person-yes'].textContent, '打開相機'); assert.equal(p.ask.now.state, 'waiting');
  assert.equal(p.ask.ask(q).ok, false, 'one question at a time'); p.press('ask-person-yes'); assert.equal(on, 0, 'too soon'); p.later(1000); p.press('ask-person-yes', { isTrusted: false }); assert.equal(on, 0, 'no person'); assert.equal(p.ask.now.state, 'waiting');
  p.press('ask-person-yes'); assert.equal(on, 1, 'within the press itself: a phone opens the camera only then'); await settle(); assert.deepEqual(p.ask.now, { about: 'camera on', state: 'yes', says: '開了' }); assert.equal(p.open, false);
  p.press('ask-person-yes'); assert.equal(on, 1); p.ask.ask(q); p.press('ask-person-no'); assert.equal(p.ask.now.state, 'no'); p.ask.ask(q); p.ask.drop(); assert.equal(p.ask.now.state, 'gone'); assert.equal(p.open, false); assert.equal(on, 1);
  p.ask.ask({ ...q, does: () => { throw new Error('壞了'); } }); p.later(1000); p.press('ask-person-yes'); await settle(); assert.deepEqual(p.ask.now, { about: 'camera on', state: 'failed', says: '壞了' });
});

test('issue 2477: something of the person\'s taken away: named before, only that one, not another that has its number by then, and no ID is told', async () => {
  const p = page(); let pets = [{ id: 'aaaaaaaaaaaaaaaa', name: '咪咪' }, { id: 'bbbbbbbbbbbbbbbb', name: '旺旺' }]; const gone = [], outfits = { made: [{ id: 'cccccccccccccccc', number: 1, coach: 'Luna', worn: true }], remove: async id => { gone.push(id); } };
  const things = createRemoteThings({ pets: { get list() { return pets; }, remove: id => { gone.push(id); pets = pets.filter(o => o.id !== id); } }, outfits, ask: p.ask });
  assert.deepEqual(things.list().map(o => [o.kind, o.number, o.name]), [['pet', 1, '咪咪'], ['pet', 2, '旺旺'], ['outfit', 1, '造型 1（Luna）']]); assert.doesNotMatch(JSON.stringify(things.list()), /aaaa|bbbb|cccc/);
  assert.equal(things.askRemove('pet', 3).ok, false); assert.equal(things.askRemove('building', 1).ok, false, 'none here'); assert.equal(things.askRemove('pet', 1).ok, true);
  assert.equal(p.els['ask-person-title'].textContent, '放走「咪咪」？'); assert.match(p.els['ask-person-words'].textContent, /再上傳一次照片/); assert.deepEqual(gone, []);
  p.later(1000); p.press('ask-person-yes'); await settle(); assert.deepEqual(gone, ['aaaaaaaaaaaaaaaa']); assert.equal(p.ask.now.says, '放走了「咪咪」。');
  things.askRemove('pet', 1); pets = [{ id: 'dddddddddddddddd', name: '新的' }]; p.later(1000); p.press('ask-person-yes'); await settle(); assert.equal(gone.length, 1, '旺旺 went by itself meanwhile'); assert.match(p.ask.now.says, /已經不在/);
});

test('issue 2477: no command answers for the person', () => {
  assert.deepEqual(REMOTE_TOOLS.map(t => t.name).filter(n => /^ask_|answer|confirm|agree/.test(n)), ['ask_camera_on', 'get_answer', 'ask_remove']);
});
test('issue 2477: an app with nothing of the person\'s own does not offer to take any away, in the list, by name or in the guide', async () => {
  const { createRemoteCommands } = await import('../src/flow/remote-commands.js'), app = lacks => createRemoteCommands({ ready: () => true, levels: () => null, lacks: () => lacks, things: { list: () => [] } }), bare = app(['get_my_things', 'ask_remove']), whole = app([]);
  for (const [c, has] of [[bare, false], [whole, true]]) { const names = c.list().map(t => t.name); assert.equal(names.includes('ask_remove'), has); assert.equal((await c.call('list_commands')).data.some(t => t.name === 'get_my_things'), has); assert.equal((await c.call('get_my_things')).ok, has); assert.equal(/`ask_remove`/.test((await c.call('how_to_play')).text), has); assert.equal(c.groups().flatMap(g => g.tools).length, names.length); }
});
