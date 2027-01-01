// 讓 AI 操作 (docs/REMOTE.md): the wait 「arrived」 against the real town (coach/roam/play-mode.js), no stand-in for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page, settle } from './helpers/remote-page.js';
import { town } from './helpers/play-town.js';

test('issue 2652: in the real town: she walks 6 metres, turns, jumps: 「arrived」 is told when she stands still, not before; a dance is no way', async () => {
  const real = globalThis.performance, t = town(), p = page({ kept: new Map(), native: { wifi: true, cloud: false }, playMode: () => t.play }); await settle();
  try {
    for (const [name, args, half] of [['walk', { direction: 'forward', distance_cm: 600 }, 60], ['turn', { direction: 'left', degrees: 180 }, 4], ['jump', { times: 2 }, 6]]) {
      const did = await p.remote.commands.call(name, args); assert.equal(did.ok, true, did.error); t.run(half); assert.equal(t.play.state.busy, true, name);
      let got = null; const wait = p.remote.commands.call('wait_event', { kinds: ['arrived'], seconds: 5 }).then(r => { got = r; }); await new Promise(r => setTimeout(r, 150)); assert.equal(got, null, `${name}: on her way still`);
      for (let i = 0; i < 400 && t.play.state.busy; i++) t.run(1); await wait; assert.equal(got.data.happened, 'arrived', name); assert.equal(t.play.state.busy, false);
    }
    const danced = await p.remote.commands.call('dance', { style: 'happy', seconds: 8 }); assert.equal(danced.ok, true, danced.error); t.run(4); assert.equal(t.play.state.doing, 'dance'); assert.equal((await p.remote.commands.call('wait_for', { what: 'arrived', seconds: 1 }, 'another')).data.happened, 'arrived', 'by its name of before too');
  } finally { globalThis.performance = real; }
});
