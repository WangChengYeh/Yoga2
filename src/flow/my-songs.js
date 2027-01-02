// 流程層・客製舞曲 (docs/MODULES.md; mirroring flow/my-outfit.js): the player asks the Nightclub for an original vocal dance track
// (prompt + dance style) under a 64-bit random ID made here; the Mac host (report-server/nightclub.py + scripts/nightclub-job.mjs)
// generates the vocal MP3 + beat-locked choreography JSON in Google Drive yoga2/nightclub, and this polls every 15 s, fetches the
// finished song + MP3 blob URL, remembers up to 40 custom tracks, and lets players remove tracks or play friends' tracks by string.
import { createHost } from '../devices/net/host.js?v=0.21.41';
import { stringOf, playerId, refused } from '../devices/net/player.js?v=0.21.41';
import { english } from '../devices/language/index.js?v=0.21.41';

export const MY_SONG_KEY = 'yoga2.my-nightclub.v1';
export const MADE_SONGS_KEY = 'yoga2.my-nightclub-songs.v1';
export const REMOVED_SONGS_KEY = 'yoga2.my-nightclub-removed.v1';
export const MOST_SONGS = 40, EVERY = 15000;
export const NIGHTCLUB_STYLES = Object.freeze([
  { id: 'diva', name: '天后勁舞' },
  { id: 'sweet', name: '甜心舞' },
  { id: 'kpop', name: '韓系花漾舞' },
  { id: 'hiphop', name: '酷帥街舞' },
  { id: 'waack', name: '復古放克舞' },
  { id: 'latin', name: '拉丁天后舞' },
  { id: 'club', name: '冷酷 DJ 卡點舞' },
  { id: 'dunhuang', name: '敦煌飛天舞' },
  { id: 'captain', name: '艦長女團舞' },
  { id: 'lyrical', name: '深情抒情舞' },
]);

const ID = /^[0-9a-f]{16}$/;
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const styleName = id => NIGHTCLUB_STYLES.find(s => s.id === id)?.name || '天后勁舞';

export function createMySongs({
  host = createHost(),
  storage = globalThis.localStorage,
  id = newId,
  later = setTimeout,
  player = playerId,
  makeUrl = (bytes, type) => URL.createObjectURL(new Blob([bytes], { type })),
  revokeUrl = url => { try { URL.revokeObjectURL(url); } catch { /* noop */ } },
  changed = () => {},
  onReady = () => {},
  onRuntime = () => {},
  onFailure = () => {},
} = {}) {
  const readObj = key => { try { const v = JSON.parse(storage?.getItem(key)); return v && typeof v === 'object' ? v : null; } catch { return null; } };
  let kept = readObj(MY_SONG_KEY) || {}, line = '', busy = false, watching = false, away = false, claiming = false;
  const keep = next => { kept = next; try { storage?.setItem(MY_SONG_KEY, JSON.stringify(kept)); } catch { /* until page closes */ } };
  const job = () => (kept.state === 'sent' && ID.test(kept.id || '') ? { id: kept.id, style: kept.style || 'diva', prompt: kept.prompt || '' } : null);

  let removed = new Set(Array.isArray(readObj(REMOVED_SONGS_KEY)) ? readObj(REMOVED_SONGS_KEY) : []);
  const readMade = () => {
    const list = readObj(MADE_SONGS_KEY);
    return Array.isArray(list) ? list.filter(o => ID.test(o?.id || '') && !removed.has(o.id)) : [];
  };
  let made = readMade();
  const keepMade = next => { made = next.slice(0, MOST_SONGS); try { storage?.setItem(MADE_SONGS_KEY, JSON.stringify(made)); } catch { /* until page closes */ } };
  const remember = (song, other = false) => {
    if (!ID.test(song?.id || '')) return;
    if (removed.delete(song.id)) try { storage?.setItem(REMOVED_SONGS_KEY, JSON.stringify([...removed])); } catch { /* noop */ }
    const entry = {
      id: song.id,
      title: String(song.title || `客製舞曲 ${song.id.slice(0, 4)}`),
      style: String(song.style || 'diva'),
      ...(Number.isFinite(song.bpm) ? { bpm: song.bpm } : {}),
      ...(Number.isFinite(song.duration) ? { duration: song.duration } : {}),
      at: Date.now(),
      ...(other ? { claimed: 'other' } : {}),
    };
    const rest = made.filter(m => m.id !== song.id);
    keepMade([entry, ...rest]);
  };
  const tell = text => { line = text; changed(); };
  const audioCache = new Map(); // songId -> objectURL
  const songCache = new Map();  // songId -> parsed song.json

  async function loadSong(songId, { other = false } = {}) {
    if (!ID.test(songId || '')) return { ok: false, why: '這組舞曲代碼不對。' };
    try {
      let song = songCache.get(songId);
      if (!song) {
        tell('下載舞曲資料中…');
        const { status, data } = await host.ask(`/api/nightclub/${songId}/song.json`);
        if (status !== 200 || !data || typeof data !== 'object') {
          if (status === 404) { keepMade(made.filter(m => m.id !== songId)); tell('主機上已經沒有這首歌了。'); return { ok: false, why: '主機上已經沒有這首歌了。' }; }
          tell('舞曲資料沒有下載成功，晚一點再試。');
          return { ok: false, why: '舞曲資料沒有下載成功，晚一點再試。' };
        }
        song = { ...data, id: songId };
        songCache.set(songId, song);
      }
      let audioUrl = audioCache.get(songId);
      if (!audioUrl) {
        const bytes = await host.take(`/api/nightclub/${songId}/song.mp3`, {
          onProgress: ({ got, total }) => tell(`下載舞曲音檔… ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ''} MB`),
        });
        audioUrl = makeUrl(bytes, 'audio/mpeg');
        audioCache.set(songId, audioUrl);
      }
      remember(song, other);
      const playable = { ...song, audioUrl, custom: true };
      tell(`開始播放「${playable.title}」！`);
      onRuntime('my-songs', { phase: 'play', code: playable.style });
      return { ok: true, song: playable };
    } catch (error) {
      if (/HTTP 404/.test(error?.message || '')) { keepMade(made.filter(m => m.id !== songId)); tell('主機上已經沒有這首歌了。'); return { ok: false, why: '主機上已經沒有這首歌了。' }; }
      onFailure('levels', 'MY_SONGS_FAILED', { stage: 'load', error });
      tell('這首歌沒有拿回來，網路好一點再點一次。');
      return { ok: false, why: '這首歌沒有拿回來，網路好一點再點一次。' };
    }
  }

  async function look() {
    const one = job();
    if (!one || busy) return false;
    busy = true;
    try {
      const { status, data } = await host.ask(`/api/nightclub/${one.id}`);
      away = false;
      if (data.state === 'done') {
        const meta = { id: one.id, title: data.title || `客製舞曲 ${one.id.slice(0, 4)}`, style: data.style || one.style, bpm: data.bpm, duration: data.duration };
        remember(meta, false);
        keep({ state: 'done', id: one.id, title: meta.title, style: meta.style });
        tell(`「${meta.title}」做好了！按一下就能讓 Luna 跳。`);
        onRuntime('my-songs', { phase: 'done', code: meta.style });
        onReady(meta);
        return true;
      }
      if (data.state === 'failed' || status === 404) {
        const why = data.why || '主機沒有收到這筆點歌，請再送一次。';
        keep({ state: 'failed', id: one.id, style: one.style, why });
        tell(why);
        onRuntime('my-songs', { phase: 'failed', code: one.style });
        return true;
      }
      tell(data.state === 'working' ? '主機正在幫你寫詞、作曲與編舞（約 1 分鐘）…' : data.ahead ? `排隊中，前面還有 ${data.ahead} 首。` : '排隊中…');
      return false;
    } catch (error) {
      if (!away) onFailure('levels', 'MY_SONGS_FAILED', { stage: 'look', error });
      away = true;
      tell('現在連不到主機，等一下會再看。');
      return false;
    } finally {
      busy = false;
    }
  }

  async function claim() {
    if (claiming) return;
    claiming = true;
    try { await fetchMine(); } finally { claiming = false; } // done or failed: the next time the list is wanted it is fetched again
  }
  async function fetchMine() {
    for (const o of made.filter(m => !m.claimed)) {
      try {
        const { status } = await host.send(`/api/nightclub/${o.id}/claim`, '', {});
        if (status === 200 || status === 409 || status === 404) keepMade(made.map(m => (m.id === o.id ? { ...m, claimed: status === 200 || 'other' } : m)));
      } catch { return; }
    }
    try {
      const me = player();
      if (!ID.test(me || '')) return;
      const { status, data } = await host.ask(`/api/player/${me}/nightclub`);
      if (status !== 200 || !Array.isArray(data)) return;
      const more = data.filter(o => ID.test(o?.id || '') && !removed.has(o.id) && !made.some(m => m.id === o.id)).reverse().map(o => ({
        id: o.id,
        title: String(o.title || `客製舞曲 ${o.id.slice(0, 4)}`),
        style: String(o.style || 'diva'),
        ...(Number.isFinite(o.bpm) ? { bpm: o.bpm } : {}),
        ...(Number.isFinite(o.duration) ? { duration: o.duration } : {}),
        claimed: true,
      }));
      if (more.length) { keepMade([...made, ...more]); changed(); }
    } catch { /* the next time it is wanted */ }
  }

  function watch(list = true) {
    if (list) void claim();
    if (watching) return;
    watching = true;
    const again = async () => {
      if (!job() || !watching) { watching = false; return; }
      await look();
      if (job() && watching) later(again, EVERY);
      else watching = false;
    };
    later(again, 0);
  }

  return {
    get view() {
      const j = job();
      return {
        state: j ? 'sent' : kept.state || 'none',
        line: line || (kept.state === 'failed' ? kept.why : j ? '已經送出，主機做好會自動通知（約 1 分鐘）。' : ''),
      };
    },
    get made() {
      return made.map((o, i) => ({ ...o, styleName: styleName(o.style), number: made.length - i }));
    },
    async order({ prompt, style = 'diva', title = '' } = {}) {
      if (busy) return { ok: false, why: '正在送出中…' };
      if (job()) { tell('上一首還在做，做好會馬上通知你。'); return { ok: false, why: '上一首還在做，做好會馬上通知你。' }; }
      const clean = String(prompt || '').trim();
      if (clean.length < 2) { tell('請先說或打想做的主題，例如「生日快樂電音舞曲」。'); return { ok: false, why: '請先說或打想做的主題。' }; }
      busy = true;
      try {
        const mine = id();
        tell('送出點歌中…');
        // The song's language follows the app's (the person, 2026-12-31 「要注意語言選擇」): English chosen, an English song.
        const payload = JSON.stringify({ prompt: clean.slice(0, 240), style, lang: english() ? 'en' : 'zh', ...(title ? { title: String(title).trim().slice(0, 36) } : {}) });
        const { status, data } = await host.send('/api/nightclub', payload, { 'Content-Type': 'application/json', 'X-Nightclub-Id': mine });
        if (status !== 202 && status !== 409) {
          const msg = status === 429 ? '現在太多人在點歌或今天額度滿了，晚一點再試。' : data?.why ? refused(data) : (data?.error || `主機沒有收下這筆點歌（${status}）。`);
          tell(msg);
          return { ok: false, why: msg };
        }
        keep({ id: mine, style, prompt: clean.slice(0, 240), state: 'sent', at: Date.now() });
        tell('接單成功！大約 1 分鐘做好，可以先繼續看 Luna 跳舞。');
        onRuntime('my-songs', { phase: 'sent', code: style });
        busy = false;
        watch(false);
        return { ok: true, id: mine };
      } catch (error) {
        onFailure('levels', 'MY_SONGS_FAILED', { stage: 'order', error });
        const msg = '沒有送出去：主機現在連不到，晚一點再試。';
        tell(msg);
        return { ok: false, why: msg };
      } finally {
        busy = false;
      }
    },
    async remove(songId) {
      if (!made.some(m => m.id === songId)) return false;
      removed.add(songId);
      try { storage?.setItem(REMOVED_SONGS_KEY, JSON.stringify([...removed])); } catch { /* noop */ }
      keepMade(made.filter(m => m.id !== songId));
      tell('已從清單拿掉。');
      onRuntime('my-songs', { phase: 'removed', code: songId.slice(0, 4) });
      try { await host.send(`/api/nightclub/${songId}/remove`, '', {}); } catch { /* stays off local list */ }
      return true;
    },
    async browse(given) {
      const one = stringOf(given);
      if (!one) return { ok: false, why: '這不是一個字串（16 個英文字母和數字，或一個名字）。', list: [] };
      try {
        const { status, data } = await host.ask(`/api/player/${one}/nightclub`);
        if (status !== 200 || !Array.isArray(data)) return { ok: false, why: '主機沒有回答，晚一點再看。', list: [] };
        const list = data.filter(o => ID.test(o?.id || '')).map(o => ({
          id: o.id,
          title: String(o.title || `客製舞曲 ${o.id.slice(0, 4)}`),
          style: String(o.style || 'diva'),
          styleName: styleName(o.style),
          ...(Number.isFinite(o.bpm) ? { bpm: o.bpm } : {}),
          ...(Number.isFinite(o.duration) ? { duration: o.duration } : {}),
        }));
        return list.length ? { ok: true, list } : { ok: false, why: '這個字串還沒有做好的客製舞曲。', list };
      } catch (error) {
        onFailure('levels', 'MY_SONGS_FAILED', { stage: 'browse', error });
        return { ok: false, why: '現在連不到主機，晚一點再看。', list: [] };
      }
    },
    loadSong, look, watch,
    stop() { watching = false; },
    dispose() { watching = false; for (const url of audioCache.values()) revokeUrl(url); audioCache.clear(); songCache.clear(); },
  };
}
