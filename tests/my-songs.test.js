// 夜總會客製舞曲 (flow/my-songs.js + show-kit/dance-party.js): end-to-end order, poll, play, remove, and browse friends' songs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMySongs } from '../src/flow/my-songs.js';
import nightclubShow from '../src/shows/nightclub.js';

const memStorage = () => {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
};

test('issue 2983: my-songs: orders a custom track, polls queued -> working -> done, loads song.json + mp3 blob, removes, and browses friends', async () => {
  const storage = memStorage();
  const calls = [];
  let pollStep = 0;
  const fakeSong = {
    id: '1111222233334444', title: '星光生日派對', style: 'sweet', bpm: 118, phase: 0.05, duration: 78.5,
    sections: [{ start: 0, end: 76, style: 'sweet', beatOff: 0 }, { start: 76, end: 80, style: 'sweet', ending: true }],
    lyrics: [[2, 10, '星光閃耀生日快樂！']],
  };
  const host = {
    async send(path, body, headers) {
      calls.push(['send', path, body, headers]);
      if (path === '/api/nightclub') return { status: 202, data: { state: 'queued', ahead: 1 } };
      if (path.endsWith('/remove')) return { status: 200, data: { removed: true } };
      if (path.endsWith('/claim')) return { status: 200, data: { owner: true } };
      return { status: 404, data: {} };
    },
    async ask(path) {
      calls.push(['ask', path]);
      if (path === '/api/nightclub/1111222233334444') {
        pollStep++;
        if (pollStep === 1) return { status: 200, data: { state: 'queued', ahead: 1 } };
        if (pollStep === 2) return { status: 200, data: { state: 'working', style: 'sweet' } };
        return { status: 200, data: { state: 'done', title: '星光生日派對', style: 'sweet', bpm: 118, duration: 78.5 } };
      }
      if (path === '/api/nightclub/1111222233334444/song.json') return { status: 200, data: fakeSong };
      if (path === '/api/player/cywang/nightclub') return { status: 200, data: [{ id: 'aaaa1111bbbb2222', title: '朋友的霓虹夜', style: 'waack', bpm: 126, duration: 81 }] };
      if (path === '/api/player/abcdef0123456789/nightclub') return { status: 200, data: [] };
      return { status: 404, data: {} };
    },
    async take(path) {
      calls.push(['take', path]);
      return new Uint8Array([0x49, 0x44, 0x33, 0x03]);
    },
  };
  const timers = [], ready = [];
  const songs = createMySongs({
    host, storage,
    id: () => '1111222233334444',
    player: () => 'abcdef0123456789',
    later: fn => { timers.push(fn); return timers.length; },
    makeUrl: (_bytes, type) => `blob:test/${type}`,
    onReady: meta => ready.push(meta),
  });

  // Reject too-short prompt cleanly
  assert.equal((await songs.order({ prompt: 'a', style: 'sweet' })).ok, false);

  // Place valid order
  const ordered = await songs.order({ prompt: '星光生日派對電音舞曲', style: 'sweet' });
  assert.equal(ordered.ok, true);
  assert.equal(ordered.id, '1111222233334444');
  assert.equal(songs.view.state, 'sent');
  assert.equal(calls[0][1], '/api/nightclub');
  assert.equal(calls[0][3]['X-Nightclub-Id'], '1111222233334444');

  // Cannot place a second order while first is still running
  assert.equal((await songs.order({ prompt: '另一首舞曲', style: 'diva' })).ok, false);

  // Poll queued -> working -> done
  await timers.shift()();
  assert.match(songs.view.line, /前面還有 1 首/);
  await timers.shift()();
  assert.match(songs.view.line, /寫詞、作曲與編舞/);
  await timers.shift()();
  assert.equal(songs.view.state, 'done');
  assert.equal(ready.length, 1);
  assert.equal(songs.made.length, 1);
  assert.equal(songs.made[0].title, '星光生日派對');

  // Load full song + audio Blob URL (cached on second call)
  const loaded = await songs.loadSong('1111222233334444');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.song.audioUrl, 'blob:test/audio/mpeg');
  assert.equal(loaded.song.custom, true);
  const takesBefore = calls.filter(c => c[0] === 'take').length;
  assert.equal((await songs.loadSong('1111222233334444')).ok, true);
  assert.equal(calls.filter(c => c[0] === 'take').length, takesBefore, 'audio Blob URL cached');

  // Browse a friend's songs by name
  const friend = await songs.browse('cywang');
  assert.equal(friend.ok, true);
  assert.equal(friend.list[0].title, '朋友的霓虹夜');

  // Remove song locally + notify host
  assert.equal(await songs.remove('1111222233334444'), true);
  assert.equal(songs.made.length, 0);
  assert.ok(calls.some(c => c[0] === 'send' && c[1] === '/api/nightclub/1111222233334444/remove'));
  songs.dispose();
});

test('issue 2983: the list of songs is fetched each time it is wanted, not once a visit: one made on another phone meanwhile is there the next time, also after a time the host did not answer', async () => {
  const mine = [], asked = [], song = (id, title) => ({ id, title, style: 'diva', bpm: 124, duration: 80 }); let down = false;
  const songs = createMySongs({
    host: {
      async send() { return { status: 200, data: {} }; },
      async ask(path) { asked.push(path); if (down) throw new Error('offline'); return { status: 200, data: [...mine] }; },
      async take() { return new Uint8Array(); },
    },
    storage: memStorage(), player: () => 'abcdef0123456789', later: () => 0,
  });
  const open = async () => { songs.watch(); await new Promise(done => setImmediate(done)); return songs.made.map(m => m.title); };
  mine.push(song('1111222233334444', '第一首')); assert.deepEqual(await open(), ['第一首']);
  mine.push(song('5555666677778888', '第二首')); assert.deepEqual((await open()).sort(), ['第一首', '第二首'].sort());
  down = true; mine.push(song('9999aaaabbbbcccc', '第三首')); assert.equal((await open()).length, 2);
  down = false; assert.equal((await open()).length, 3); assert.equal(asked.length, 4);
  // Wanted twice at once: one fetch.
  songs.watch(); songs.watch(); await new Promise(done => setImmediate(done)); assert.equal(asked.length, 5);
  songs.dispose();
});

test('issue 2983: nightclub UI: web mode exposes 客製舞曲 order flow and plays custom song; store-app mode (custom=null) hides it', async () => {
  // Store App mode: custom=null -> only 4 built-in party options
  const appGame = nightclubShow.live.create({ custom: null });
  assert.equal(appGame.view().options.length, 4);
  assert.ok(appGame.view().options.every(o => o.text !== '客製舞曲'));

  // Web mode: custom provided -> 5th option 客製舞曲 works end-to-end
  const ordered = [];
  const custom = {
    view: { state: 'none', line: '' },
    made: [{ id: '1111222233334444', title: '我的霓虹神曲', style: 'diva', styleName: '天后勁舞', bpm: 124, duration: 80 }],
    watch() {},
    async order(req) { ordered.push(req); this.view = { state: 'sent', line: '接單成功！' }; return { ok: true }; },
    async loadSong(id) {
      return {
        ok: true,
        song: {
          id, title: '我的霓虹神曲', style: 'diva', bpm: 124, phase: 0, duration: 80,
          sections: [{ start: 0, end: 81, style: 'diva', beatOff: 0 }],
          lyrics: [[0, 10, '今晚全場都是我的！']],
          audioUrl: 'blob:custom/song.mp3', custom: true,
        },
      };
    },
    async remove() { this.made = []; return true; },
    async browse() { return { ok: true, list: [{ id: '2222333344445555', title: '朋友的舞曲', style: 'latin', styleName: '拉丁天后舞' }] }; },
  };
  const webGame = nightclubShow.live.create({ custom });
  assert.equal(webGame.view().options[4].text, '客製舞曲');

  // Open 客製舞曲 menu
  assert.equal(webGame.choose(4), true);
  assert.match(webGame.view().ask, /客製舞曲/);

  // Click ① 說說想做的歌 -> write prompt -> cycle style -> submit ③ 送出接單
  const optIdx = txt => webGame.view().options.findIndex(o => o.text.includes(txt));
  // The person reads where the theme goes before the words and before 送出接單 (privacy-web.html says the rest); not while a friend's string or a song to take away is asked.
  const TOLD = '主題會交給 Google 的 AI，請不要寫私事。';
  assert.equal(webGame.view().told, TOLD);
  assert.equal(webGame.choose(optIdx('看別人的舞曲')), true); assert.equal(webGame.view().told, undefined);
  assert.equal(webGame.choose(optIdx('說說想做的歌')), true);
  assert.ok(webGame.view().write, 'opens text input prompt'); assert.equal(webGame.view().told, TOLD);
  assert.match(webGame.heard('夏日海邊電音派對'), /記下來/);
  assert.equal(webGame.choose(optIdx('舞風')), true); // cycles diva -> sweet
  assert.equal(webGame.view().told, TOLD, 'gone before the order is sent');
  assert.equal(webGame.choose(optIdx('送出接單')), true);
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(ordered, [{ prompt: '夏日海邊電音派對', style: 'sweet' }]);

  // Tap made custom song -> loads and plays on stage
  assert.equal(webGame.choose(0), true);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(webGame.song.title, '我的霓虹神曲');
  assert.equal(webGame.song.audioUrl, 'blob:custom/song.mp3');
  assert.match(webGame.view().ask, /客製舞曲 · 我的霓虹神曲/);
});
