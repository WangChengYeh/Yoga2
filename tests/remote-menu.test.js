// What a person can press an AI that is let in can do too, or it is written down why not (issue 2477): flow/remote-menu.js against the page itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SETTINGS, BY_COMMAND, PERSONS, createRemoteMenu } from '../src/flow/remote-menu.js';
import { createRemoteCommands, REMOTE_TOOLS } from '../src/flow/remote-commands.js';

const html = readFileSync('src/index.html', 'utf8');
/** Every button, field and switch of the page: its id, or what a button without one does. */
const controls = [...html.matchAll(/<(button|input|select|textarea)\b([^>]*)>/g)].map(([, tag, rest]) => ({ tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, v ?? true])) }));

test('issue 2477: every control of the page has a setting, a command or a reason why it is the person\'s own', () => {
  const settings = new Set(Object.values(SETTINGS).map(([id]) => id)), tools = new Set(REMOTE_TOOLS.map(t => t.name)); assert.ok(controls.length > 80);
  for (const c of controls) {
    if (!c.id) { assert.ok(c['data-view'] || c['data-speed'] || c['data-voice-text'] || c.type === 'submit', `a control with no id: ${JSON.stringify(c)}`); continue; } // camera; speed; speed, repeat, pause, play; the button of a field
    assert.equal([settings.has(c.id), c.id in BY_COMMAND, c.id in PERSONS].filter(Boolean).length, 1, `「${c.id}」 is in the page: give it one place in src/flow/remote-menu.js`);
  }
  for (const id of settings) assert.ok(controls.some(c => c.id === id), `${id} is not in the page any more`);
  for (const [id, name] of Object.entries(BY_COMMAND)) assert.ok(tools.has(name), `${id}: there is no command ${name}`); for (const why of Object.values(PERSONS)) assert.ok(why.length > 4);
  for (const id of ['camera-toggle', 'report-problem', 'cloud-toggle', 'remote-toggle']) assert.ok(id in PERSONS, 'the camera, public uploads, deleting, the line\'s own switches');
});

test('issue 2477: a setting is read with its choices and turned by its own control, as the person does', async () => {
  const fired = [], make = more => ({ on: {}, addEventListener() {}, dispatchEvent(e) { fired.push(`${this.id} ${e.type}`); return true; }, getAttribute(k) { return this[k] ?? null; }, click() { fired.push(`${this.id} click`); this['aria-pressed'] = String(this['aria-pressed'] !== 'true'); }, ...more });
  const nodes = { quality: make({ id: 'quality', 'aria-pressed': 'false' }), 'auto-frame': make({ id: 'auto-frame', type: 'checkbox', checked: true }), 'camera-fps': make({ id: 'camera-fps', value: '15', options: ['10', '15', '30'].map(value => ({ value, textContent: value })) }) };
  const settings = createRemoteMenu({ getElementById: id => nodes[id] ?? null, defaultView: { Event: class { constructor(type) { this.type = type; } } } });
  assert.deepEqual(settings.all().map(s => [s.name, s.value, s.choices.join()]), [['power_saving', 'off', 'on,off'], ['auto_framing', 'on', 'on,off'], ['camera_fps', '15', '10,15,30']]);
  const c = createRemoteCommands({ ready: () => true, settings }), set = (name, value) => c.call('set_setting', { name, value });
  assert.equal((await set('camera_fps', '30')).ok, true); assert.equal(nodes['camera-fps'].value, '30'); assert.equal((await set('power_saving', 'on')).data.value, 'on'); assert.equal((await set('auto_framing', 'off')).data.value, 'off'); assert.equal(nodes['auto-frame'].checked, false);
  assert.deepEqual(fired, ['camera-fps change', 'quality click', 'auto-frame change']); await set('power_saving', 'on'); assert.equal(fired.length, 3, 'as it is already: nothing');
  assert.match((await set('camera_fps', '17')).error, /只能是 10、15、30/); assert.equal((await set('no_such', 'on')).why, 'arguments');
});

test('issue 2477: a question on the screen is answered by its number; what is the person\'s own, or cannot be chosen now, is not', async () => {
  const pressed = []; let q = { ask: '誰對？', acting: false, options: [{ number: 1, text: '甲' }, { number: 2, text: '乙', why_not: '體力不夠' }, { number: 3, text: '移走一棟', person_only: true }] };
  const c = createRemoteCommands({ ready: () => true, menu: { close() {} }, question: () => q, answer: n => { pressed.push(n); return true; }, cats: { list: () => [{ number: 1 }], go: n => n === 1, leave: () => false } }), choose = number => c.call('choose', { number });
  assert.equal((await choose(1)).text, '選了「甲」。'); assert.match((await choose(2)).error, /體力不夠/); assert.match((await choose(3)).error, /只有使用者自己/); assert.equal((await choose(4)).why, 'arguments'); assert.deepEqual(pressed, [1]);
  q.acting = true; assert.equal((await choose(1)).why, 'now'); q = null; assert.equal((await choose(1)).why, 'now');
  assert.equal((await c.call('look_at_cat', { number: 1 })).ok, true); assert.equal((await c.call('look_at_cat', { number: 5 })).ok, false); assert.equal((await c.call('leave_cat')).why, 'now');
});

test('issue 2150: her pet is on the list of cats too, as what it is: a dog is no cat', async () => {
  const c = createRemoteCommands({ ready: () => true, menu: { close() {} }, cats: { list: () => [{ number: 1, kind: 'dog', hers: true, metres: .9 }, { number: 2, kind: 'cat', metres: 4 }], go: () => true, leave: () => false } });
  assert.equal((await c.call('look_at_cat', { number: 1 })).text, '好，去看跟著她的那隻狗。'); assert.equal((await c.call('look_at_cat', { number: 2 })).text, '好，去看那隻貓。');
});
