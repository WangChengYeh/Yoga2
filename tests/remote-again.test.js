// 讓 AI 操作 (docs/REMOTE.md): the levels' commands through the real town (coach/roam/play-mode.js), not a stand-in of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { town } from './helpers/play-town.js';
import { createRemoteCommands } from '../src/flow/remote-commands.js';

test('issue 2150: an AI\'s 「這一關再做一次」 comes to the level, as every other command of a level does', async () => {
  const real = globalThis.performance;
  try {
    const { play } = town(), heard = []; play.setLevelTool(step => { heard.push(step.name); return step.name === 'back_to_map' ? null : `好：${step.name}`; });
    const commands = createRemoteCommands({ ready: () => true, menu: { close() {} }, levels: () => ({ inLevel: () => true }), town: () => ({ active: play.active, api: play.api }) });
    for (const [name, args] of [['go_level', { number: 2 }], ['next_level', {}], ['again_level', {}]]) assert.deepEqual(await commands.call(name, args), { ok: true, text: `好：${name}` });
    assert.deepEqual(heard, ['go_level', 'next_level', 'again_level']); assert.equal((await commands.call('back_to_map')).why, 'now', 'what the level says does not go now');
  } finally { globalThis.performance = real; }
});
