// 讓 AI 操作 (docs/REMOTE.md): what the AI is told is so, and names commands it has (flow/remote-commands.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteCommands, REMOTE_TOOLS } from '../src/flow/remote-commands.js';

/** where: 'hall' | 'town' | 'show' (as in play-mode.js: in a show she is out of the hall, active() is true). */
function app(where) {
  const log = []; let menu = true;
  const api = { call(name) { log.push(name); return where === 'hall' && name !== 'set_play_mode' ? { ok: false, error: '請先離開瑜伽館，到外面的小鎮（set_play_mode）。' } : { ok: true, text: `做 ${name}` }; } };
  return { log, menu: () => menu, commands: createRemoteCommands({ ready: () => true, look: { kitten: () => false }, inLesson: () => false, inHall: () => where === 'hall', menu: { close: () => { menu = false; }, open: () => { menu = true; } }, town: () => ({ active: () => where !== 'hall', api }), levels: () => ({ inLevel: () => where === 'show', command: ({ name }) => (where === 'show' ? `好 ${name}` : null) }) }) };
}

test('issue 2150: 「去小鎮」 in a show goes out to it and does not say 「已經在小鎮了」; 「繼續」 and 「跳過」 in a show close the menu that holds it still', async () => {
  let a = app('show'); assert.deepEqual(await a.commands.call('go_to_town'), { ok: true, text: '做 back_to_map' }); assert.deepEqual(a.log, ['back_to_map']);
  assert.equal((await app('town').commands.call('go_to_town')).text, '已經在小鎮了。'); a = app('hall'); await a.commands.call('go_to_town'); assert.deepEqual(a.log, ['set_play_mode']);
  for (const name of ['play', 'skip_show']) { a = app('show'); assert.equal((await a.commands.call(name)).ok, true); assert.equal(a.menu(), false, name); }
  a = app('show'); await a.commands.call('pause'); assert.equal(a.menu(), true, 'paused: the menu may stay');
});

test('issue 2150: in the yoga hall the answer names a command the AI has', async () => {
  const names = REMOTE_TOOLS.map(t => t.name);
  for (const [name, args] of [['walk', { direction: 'left', distance_cm: 100 }], ['camera', { action: 'overview' }], ['stop', {}]]) { const r = await app('hall').commands.call(name, args); assert.equal(r.why, 'now'); assert.match(r.error, /go_to_town/); for (const word of r.error.match(/[a-z]+(?:_[a-z]+)+/g)) assert.ok(names.includes(word), word); }
  assert.deepEqual(await app('hall').commands.call('back_to_practice'), { ok: true, text: '已經在瑜伽館了。' });
});
