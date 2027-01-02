// 10-minute nonstop live DJ dance party (show.live + real danceAt() + vocal MP3 tracks or streaming 24 s cheer.js tracks).
// Memory-flat by design: vocal tracks stream one decoded song at a time via devices/sound-out/music.js (which caps
// decoded buffers to 2), and synthetic tracks reuse choreo.js's cached 24 s scores (< 200 KB) + cheer.js's rolling lookahead.
import { danceAt, moveAt } from '../coach/roam/dance/choreo.js?v=0.21.40';
import { createSingingMouth } from '../coach/watch/sing-mouth.js?v=0.21.40';
import { TEMPOS } from '../devices/sound-out/dance-time.js?v=0.21.40';
import { POSES } from './poses.js?v=0.21.40';
import { disposeTree } from './dispose.js?v=0.21.40';
import { mvCamera } from './mv-camera.js?v=0.21.40';
import { reducedMotion } from '../devices/display/motion.js?v=0.21.40';
import { english } from '../devices/language/index.js?v=0.21.40';

export const TRACK_SECONDS = 24;
const STYLE_LABELS = Object.freeze({
  diva: '天后勁舞', sweet: '甜心舞', kpop: '韓系花漾舞', hiphop: '酷帥街舞', waack: '復古放克舞', latin: '拉丁天后舞', club: '冷酷 DJ 卡點舞', dunhuang: '敦煌飛天舞', captain: '艦長女團舞', lyrical: '深情抒情舞',
  happy: '輕快流行舞', arms: '揮手臂的舞', spin: '拉丁轉圈舞', strikeout: '三振應援舞', hit: '安打應援舞', homerun: '全壘打舞',
});
const DEFAULT_SETS = Object.freeze([
  { name: '人氣十舞', styles: ['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'club', 'dunhuang', 'captain', 'lyrical'] },
  { name: '全部 16 舞', styles: ['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'club', 'dunhuang', 'captain', 'lyrical', 'happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun'] },
  { name: '經典應援', styles: ['happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun'] },
]);
const CUSTOM_STYLES = Object.freeze(['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'club', 'dunhuang', 'captain', 'lyrical']);
export const STYLE_BACKDROP = Object.freeze({
  diva: 'neon', sweet: 'candy', kpop: 'moonlight', hiphop: 'street', waack: 'disco', latin: 'tropical',
  club: 'ice', dunhuang: 'dunhuang', captain: 'captain', lyrical: 'ocean', happy: 'rooftop', arms: 'funk', spin: 'tropical', strikeout: 'street', hit: 'disco', homerun: 'rooftop',
});
export const backdropOf = (song, style) => song?.backdrop || STYLE_BACKDROP[song?.style || style] || 'neon';
const TITLE = 2.6, OUT = .5; // the MV mode: seconds a song's name stands as it begins; seconds the picture goes dark before the next
const cut = t => (t.length > 14 ? `${t.slice(0, 14)}…` : t);

const pad2 = n => String(Math.max(0, Math.floor(n))).padStart(2, '0');
const clockText = s => `${pad2(s / 60)}:${pad2(s % 60)}`;
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const wrapTurn = (from, to) => Math.round((from - to) / TAU) * TAU;
const smoother = k => k * k * k * (k * (k * 6 - 15) + 10);
const lerpObj = (a, b, s) => {
  const out = {};
  for (const key of Object.keys(b)) out[key] = typeof a?.[key] === 'number' && typeof b[key] === 'number' ? lerp(a[key], b[key], s) : b[key];
  return out;
};
const lerpFoot = (a, b, s, wrap) => {
  const dx = b.x - a.x, dz = b.z - a.z, stepLift = Math.min(.06, Math.hypot(dx, dz) * .25) * Math.sin(Math.PI * s);
  return {
    x: lerp(a.x, b.x, s), z: lerp(a.z, b.z, s), y: lerp(a.y, b.y, s) + stepLift,
    face: lerp(a.face, b.face + wrap.face, s), yaw: lerp(a.yaw, b.yaw + wrap.yaw, s), pitch: lerp(a.pitch, b.pitch, s),
  };
};

function lerpDance(a, b, k, refA = a, refB = b) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const s = smoother(k);
  const yawWrap = wrapTurn(refA.yaw, refB.yaw);
  // The feet come round with her: each goes the short way as seen from her own front, not from the room's (one foot went left while she went right).
  const footWrap = side => { const one = key => yawWrap + wrapTurn(refA.feet[side][key] - refA.yaw, refB.feet[side][key] - refB.yaw); return { face: one('face'), yaw: one('yaw') }; };
  return {
    on: lerp(a.on, b.on, s), hop: lerp(a.hop, b.hop, s), yaw: lerp(a.yaw, b.yaw + yawWrap, s),
    x: lerp(a.x, b.x, s), z: lerp(a.z, b.z, s), y: lerp(a.y, b.y, s),
    pelvis: lerpObj(a.pelvis, b.pelvis, s), chest: lerpObj(a.chest, b.chest, s),
    head: lerpObj(a.head, b.head, s), shrug: lerpObj(a.shrug, b.shrug, s),
    feet: { left: lerpFoot(a.feet.left, b.feet.left, s, footWrap('left')), right: lerpFoot(a.feet.right, b.feet.right, s, footWrap('right')) },
    arms: { left: { from: a.arms.left, to: b.arms.left, mix: s }, right: { from: a.arms.right, to: b.arms.right, mix: s } },
  };
}

// Map song beats onto a long 100-beat canonical schedule (1 pick-up + 96 body beats + 3 ending) so no section ever wraps mid-phrase.
function sampleCanonical(style, beatInBody, dancer) {
  const bpm = TEMPOS[style]?.bpm || 120, canon = 100 * (60 / bpm), b = Math.max(0, Math.min(95.95, beatInBody));
  return danceAt(style, canon, (1 + b) * (60 / bpm), dancer);
}
function sampleEnding(style, progress01, dancer) {
  const bpm = TEMPOS[style]?.bpm || 120, canon = 100 * (60 / bpm);
  return danceAt(style, canon, (97 + Math.min(1.8, Math.max(0, progress01) * 1.8)) * (60 / bpm), dancer);
}
function aliveFreeze(d, t, style) {
  if (style === 'dunhuang' || style === 'lyrical') { // serene statue / ballad stillness while ocean breeze or ribbons breathe gently
    const breath = Math.sin(t * 2.1);
    return { ...d, y: d.y + .001 * breath, chest: { ...d.chest, fwd: d.chest.fwd + .003 * breath } };
  }
  const breath = Math.sin(t * 7.5);
  return { ...d, y: d.y + .007 * breath, chest: { ...d.chest, fwd: d.chest.fwd + .018 * breath } };
}
export function songDanceAt(song, t, dancer) {
  const bpm = song.bpm || 124, phase = song.phase || 0, bps = bpm / 60;
  const songBeat = Math.max(0, (t - phase) * bps);
  const sections = song.sections?.length ? song.sections : [{ start: 0, end: song.duration + 1, style: song.style || 'diva', beatOff: 0 }];
  let idx = sections.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = sections.length - 1;
  const evalSec = (sec, atT) => {
    const localBeat = Math.max(0, (atT - sec.start) * bps);
    if (sec.ending) return sampleEnding(sec.style, Math.max(0, (atT - sec.start) / 1.5), dancer);
    if (sec.freezeBeat != null) return aliveFreeze(sampleCanonical(sec.style, sec.freezeBeat, dancer), atT, sec.style);
    const startOff = ((sec.beatOff || 0) % 48 + 48) % 48;
    return sampleCanonical(sec.style, startOff + localBeat, dancer);
  };
  const sec = sections[idx];
  let d = evalSec(sec, t);
  const prev = idx > 0 ? sections[idx - 1] : null;
  const blend = (sec.freezeBeat != null || prev?.freezeBeat != null) ? .32 : .50;
  if (prev && t - sec.start < blend) d = lerpDance(evalSec(prev, t), d, (t - sec.start) / blend, evalSec(prev, sec.start), evalSec(sec, sec.start));
  return { d, sec, songBeat };
}

export function danceParty({ id, venue, name, minutes = 10, sets = DEFAULT_SETS, songs = null, props = null, camera = null } = {}) {
  const orderedSongs = () => {
    if (!songs?.length) return [];
    const zh = songs.filter(s => s.lang !== 'en'), en = songs.filter(s => s.lang === 'en');
    return english() ? [...en, ...zh] : [...zh, ...en];
  };
  const orderedSets = () => {
    const vocal = orderedSongs();
    return vocal.length ? [{ name: '原創舞曲', songs: vocal }, ...sets] : [...sets];
  };
  const synthSongs = new Map();
  const synthSongOf = style => {
    if (!synthSongs.has(style)) synthSongs.set(style, Object.freeze({ id: `synth:${style}`, bpm: TEMPOS[style]?.bpm || 120, phase: 0, duration: TRACK_SECONDS, sections: Object.freeze([{ start: 0, end: TRACK_SECONDS, style }]), lyrics: Object.freeze([]) }));
    return synthSongs.get(style);
  };
  const totalSeconds = Math.max(TRACK_SECONDS, Math.round(minutes * 60));
  const synthTracks = Math.max(1, Math.round(totalSeconds / TRACK_SECONDS));
  let current = null;

  function createGame({ seed = 1, tour = false, mv = false /* the MV mode (flow/tour.js): the songs one after another, nothing asked, no end */, lesson = () => {}, storage = null, custom = null, changed = () => {} } = {}) {
    const allSets = orderedSets();
    let setIndex = 0, songIdx = 0, songTime = 0, trackOffset = 0, elapsed = 0, lastClock = null, orbit = 0, fast = false;
    let endedAt = null, lastKey = '', paused = false, tracksPlayed = 1, customSong = null;
    let menu = 'party', removing = false, listening = false, draftPrompt = '', styleIdx = 0, note = '', theirs = { who: '', list: [] }, loadingCustom = false;
    const best = Number(storage?.getItem(`${id}.minutes`) || 0);
    const activeSet = () => allSets[setIndex % allSets.length];
    const mvOn = Boolean(mv && activeSet().songs?.length);
    const isVocalSet = () => Boolean(customSong || activeSet().songs?.length);
    const currentSong = () => (customSong || (activeSet().songs?.length ? activeSet().songs[((songIdx % activeSet().songs.length) + activeSet().songs.length) % activeSet().songs.length] : null));
    const prevSong = () => (!customSong && activeSet().songs?.length && songIdx > 0 ? activeSet().songs[(((songIdx - 1) % activeSet().songs.length) + activeSet().songs.length) % activeSet().songs.length] : null);
    const nextSong = () => (activeSet().songs?.length ? activeSet().songs[(((songIdx + 1) % activeSet().songs.length) + activeSet().songs.length) % activeSet().songs.length] : null);
    const synthIndex = () => Math.min(synthTracks - 1, Math.floor(elapsed / TRACK_SECONDS));
    const styleAt = (idx = synthIndex()) => {
      if (isVocalSet()) return currentSong().style || 'diva';
      const list = activeSet().styles;
      return list[((idx + trackOffset) % list.length + list.length) % list.length];
    };
    const synthTime = () => Math.min(TRACK_SECONDS - 1e-3, Math.max(0, elapsed - synthIndex() * TRACK_SECONDS));
    const endLimit = mvOn ? Infinity : tour ? 10 : totalSeconds;

    const game = {
      phase: 'play', taught: false, ended: false, endedFor: 0, seed,
      get fast() { return fast; },
      get orbit() { return orbit; },
      get mv() { return mvOn; },
      /** Where a song of the MV mode is: 'title' as it begins (out of the dark, with its name), 'out' as it ends (into the dark), else 'on'. */
      get scene() { return !mvOn ? null : songTime < TITLE ? 'title' : songTime > (currentSong().duration || 80) - OUT ? 'out' : 'on'; },
      /** The person's own turn of the camera lasts as long as the shot it was made in. */
      forward() { orbit = 0; },
      /** The song goes by its sound: a picture that stood for a moment comes after it, or her mouth and her steps were late till the song's end. */
      follow(heard) { if (!paused && !fast && isVocalSet() && heard > 0 && heard < (currentSong().duration || 80) && Math.abs(heard - songTime) > .08) songTime = heard; },
      get elapsed() { return elapsed; },
      get track() { return isVocalSet() ? songIdx : synthIndex(); },
      get trackTime() { return isVocalSet() ? songTime : synthTime(); },
      get song() { return currentSong(); },
      get prevSong() { return prevSong(); },
      get nextSong() { return nextSong(); },
      get style() { return styleAt(); },
      get styleIndex() { return isVocalSet() ? songIdx % activeSet().songs.length : activeSet().styles.indexOf(styleAt()); },
      get paused() { return paused; },
      setPaused(on) { paused = Boolean(on); },
      redraw: () => changed(),
      /** Called by frame(second) to advance or scrub cleanly; returns current track state. */
      step(second, held = false) {
        const now = Number.isFinite(second) ? second : 0;
        if (held) {
          const vocalTotal = isVocalSet() && activeSet().songs?.length ? activeSet().songs.reduce((s, x) => s + (x.duration || 80), 0) : 0;
          const maxHeld = mvOn ? Infinity : Math.max(totalSeconds, vocalTotal) - 1e-3;
          elapsed = Math.max(0, Math.min(maxHeld, now));
          if (isVocalSet()) {
            const list = activeSet().songs; let rem = elapsed, i = 0;
            while (rem >= list[i % list.length].duration && i < 64) { rem -= list[i % list.length].duration; i++; }
            songIdx = i; songTime = Math.max(0, rem);
          }
          lastClock = now;
        } else if (lastClock == null) {
          lastClock = now;
        } else if (!paused && !game.ended && game.phase === 'play') {
          const dt = Math.max(0, Math.min(.25, now - lastClock)) * (fast ? 1.25 : 1);
          elapsed = Math.min(endLimit, elapsed + dt);
          if (isVocalSet()) {
            songTime += dt;
            const dur = currentSong().duration || 80;
            if (songTime >= dur) { songTime -= dur; if (customSong) { customSong = null; } songIdx++; tracksPlayed++; }
          } else {
            tracksPlayed = Math.max(tracksPlayed, synthIndex() + 1);
          }
          lastClock = now;
        } else {
          lastClock = now;
        }
        if (!held && !game.ended && elapsed >= endLimit) {
          game.ended = true; game.phase = 'ended'; endedAt = now;
          storage?.setItem(`${id}.minutes`, String(Math.max(best, Math.round(elapsed / 60))));
        }
        if (game.ended && endedAt != null) game.endedFor = Math.max(0, now - endedAt);
        const song = currentSong();
        const key = song ? `song:${song.custom ? 'c:' : ''}${song.id}:${songIdx}` : `synth:${styleAt()}:${synthIndex()}`;
        const switched = key !== lastKey;
        lastKey = key;
        return { song, style: styleAt(), track: game.track, trackT: game.trackTime, switched };
      },
      playCustom(song) {
        if (!song?.audioUrl) return false;
        customSong = song; songTime = 0; lastKey = ''; tracksPlayed++; menu = 'party'; listening = false; removing = false; note = '';
        changed();
        return true;
      },
      view() {
        const mins = Math.min(minutes, +(elapsed / 60).toFixed(1));
        if (game.ended) {
          return {
            acting: false, ended: true, title: '派對圓滿落幕',
            ask: `剛才一起嗨了 ${clockText(elapsed)}，跳了 ${Math.max(1, tracksPlayed)} 首舞！接著做瑜伽放鬆吧。`,
            meters: [{ id: 'time', name: '時間', value: mins, max: minutes, min: 0 }],
            badges: [],
          };
        }
        const song = currentSong();
        if (mvOn) { const n = activeSet().songs.length; return { acting: false, ended: false, mv: game.scene, step: songIdx % n, steps: n, meters: [], badges: [], ask: song.title, options: [{ index: 0, text: '下一首' }, { index: 1, text: '上一首' }] }; } // said, or by the arrow keys: not drawn (level-panel.js)
        const nextSet = allSets[(setIndex + 1) % allSets.length];
        const style = styleAt(), bpm = Math.round(song?.bpm || TEMPOS[style]?.bpm || 120);
        const label = song ? song.title : (STYLE_LABELS[style] || style);
        const steps = activeSet().songs?.length ? activeSet().songs.length : synthTracks;
        const stepNum = activeSet().songs?.length ? (songIdx % steps) + 1 : synthIndex() + 1;
        const meters = [
          { id: 'time', name: '分鐘', value: mins, max: minutes, min: 0 },
          { id: 'track', name: '首數', value: stepNum, max: steps, min: 0 },
        ];
        if (custom && menu === 'custom') {
          const made = custom.made || [];
          const list = removing
            ? [...made.map(o => ({ text: o.title, side: '按一下拿掉' })), { text: '好了', side: '不再移除' }]
            : [
              ...made.map(o => ({ text: o.title, ...(customSong?.id === o.id ? { lacks: '播放中' } : { side: o.styleName || STYLE_LABELS[o.style] || o.style }) })),
              ...(made.length ? [{ text: '移除舞曲', side: '不滿意的拿掉' }] : []),
              { text: '① 說說想做的歌', side: draftPrompt ? cut(draftPrompt) : '還沒說' },
              { text: `② 舞風：${STYLE_LABELS[CUSTOM_STYLES[styleIdx]]}`, side: '點一下換舞風' },
              { text: '③ 送出接單', ...(custom.view.state === 'sent' ? { lacks: '製作中' } : !draftPrompt ? { lacks: '先說想做的歌' } : {}) },
              { text: '看別人的舞曲', side: '輸入字串' },
              { text: '回派對' },
            ];
          return {
            acting: false, ended: false, step: stepNum - 1, steps, meters, badges: [],
            ask: removing ? '要拿掉哪一首客製舞曲？' : '客製舞曲：說主題 → 選舞風 → 送出接單（約 1 分鐘）',
            warning: note || custom.view.line || '',
            ...(listening ? { write: listening === 'friend' ? '例如：637502eb60b8d988' : '例如：生日快樂電音舞曲' } : {}),
            ...(removing || listening === 'friend' ? {} : { told: '主題會交給 Google 的 AI，請不要寫私事。' }), // before it is sent, said or typed (privacy-web.html says the rest)
            options: list.map((o, index) => ({ index, ...o })),
          };
        }
        if (custom && menu === 'theirs') {
          const list = [
            ...theirs.list.map(o => ({ text: o.title, ...(customSong?.id === o.id ? { lacks: '播放中' } : { side: o.styleName || STYLE_LABELS[o.style] || o.style }) })),
            { text: '回上一頁' },
          ];
          return {
            acting: false, ended: false, step: stepNum - 1, steps, meters, badges: [],
            ask: `${theirs.who} 的客製舞曲：按一下開跳`,
            warning: note || custom.view.line || '',
            options: list.map((o, index) => ({ index, ...o })),
          };
        }
        const lyric = song?.lyrics?.find(([a, b]) => songTime >= a && songTime < b)?.[2] || '';
        const options = [
          { index: 0, text: '下一首舞' },
          { index: 1, text: `換組曲：${nextSet.name}` },
          { index: 2, text: '去上瑜伽課', lesson: true },
          { index: 3, text: '結束派對' },
          ...(custom ? [{ index: 4, text: '客製舞曲', side: custom.view.state === 'sent' ? '製作中' : custom.made.length ? `${custom.made.length} 首` : '點歌接單' }] : []),
        ];
        return {
          acting: false, ended: false, step: stepNum - 1, steps, meters, badges: [],
          ask: lyric ? `${customSong ? '客製舞曲' : activeSet().name} · ${label} · ${lyric}` : `${customSong ? '客製舞曲' : activeSet().name} · ${label}（${bpm} BPM · ${clockText(elapsed)} / ${clockText(totalSeconds)}）`,
          ...(custom?.view.state === 'sent' ? { warning: custom.view.line } : {}),
          options,
        };
      },
      heard(said) {
        if (!custom || !listening || !String(said || '').trim()) return null;
        const text = String(said).trim();
        if (listening === 'prompt') {
          draftPrompt = text.slice(0, 240); listening = false;
          note = `記下來了：「${cut(draftPrompt)}」。按「③ 送出接單」開始寫詞作曲！`;
          changed();
          return '好，我記下來了，按送出接單就會開始作歌！';
        }
        if (listening === 'friend') {
          listening = false; note = '找這個字串的客製舞曲…'; changed();
          void custom.browse(text).then(got => {
            if (!got.ok) { note = got.why; changed(); return; }
            theirs = { who: text, list: got.list.slice(-40) }; menu = 'theirs'; note = ''; changed();
          });
          return '好，我去主機找朋友的舞曲。';
        }
        return null;
      },
      choose(i) {
        if (game.ended) return false;
        if (mvOn) { const n = activeSet().songs.length; if (i !== 0 && i !== 1) return false; songIdx = i ? (songIdx || n) - 1 : songIdx + 1; songTime = 0; tracksPlayed++; lastKey = ''; return true; }
        const playById = (songId, opts = {}) => {
          if (loadingCustom) return false;
          loadingCustom = true; note = '下載舞曲中…'; changed();
          void custom.loadSong(songId, opts).then(got => {
            loadingCustom = false;
            if (got.ok) game.playCustom(got.song);
            else { note = got.why || '舞曲下載失敗。'; changed(); }
          });
          return true;
        };
        if (custom && menu === 'theirs') {
          if (i === theirs.list.length) { menu = 'custom'; note = ''; changed(); return true; }
          const picked = theirs.list[i];
          return picked ? playById(picked.id, { other: true }) : false;
        }
        if (custom && menu === 'custom') {
          const made = custom.made || [];
          if (removing) {
            if (i === made.length) { removing = false; note = ''; changed(); return true; }
            const target = made[i];
            if (!target) return false;
            void custom.remove(target.id).then(() => { if (customSong?.id === target.id) customSong = null; if (!custom.made.length) removing = false; changed(); });
            return true;
          }
          if (i < made.length) return playById(made[i].id);
          let at = made.length;
          if (made.length) {
            if (i === at) { removing = true; note = '按一下要拿掉的舞曲；只從你的清單拿掉。'; changed(); return true; }
            at++;
          }
          if (i === at) { listening = 'prompt'; note = '請按麥克風說，或打想做的主題，例如：「生日快樂電音舞曲」'; changed(); return true; }
          if (i === at + 1) { styleIdx = (styleIdx + 1) % CUSTOM_STYLES.length; note = `已選舞風：${STYLE_LABELS[CUSTOM_STYLES[styleIdx]]}`; changed(); return true; }
          if (i === at + 2) {
            if (!draftPrompt || custom.view.state === 'sent') return false;
            const prompt = draftPrompt, style = CUSTOM_STYLES[styleIdx];
            draftPrompt = ''; listening = false; note = '送出點歌中…'; changed();
            void custom.order({ prompt, style }).then(res => { note = res.ok ? '' : (res.why || '點歌失敗。'); changed(); });
            return true;
          }
          if (i === at + 3) { listening = 'friend'; note = '請按麥克風說，或打朋友給你的字串（16 個英文字母和數字，或一個名字）'; changed(); return true; }
          if (i === at + 4) { menu = 'party'; listening = false; removing = false; note = ''; changed(); return true; }
          return false;
        }
        if (i === 0) {
          customSong = null;
          if (activeSet().songs?.length) { songIdx++; songTime = 0; tracksPlayed++; }
          else { trackOffset++; elapsed = synthIndex() * TRACK_SECONDS; }
          lastKey = ''; return true;
        }
        if (i === 1) {
          customSong = null;
          setIndex = (setIndex + 1) % allSets.length; songIdx = 0; songTime = 0; trackOffset = 0;
          if (!activeSet().songs?.length) elapsed = synthIndex() * TRACK_SECONDS;
          lastKey = ''; return true;
        }
        if (i === 2) { game.phase = 'lesson'; paused = true; lesson(); return true; }
        if (i === 3) { game.ended = true; game.phase = 'ended'; endedAt = lastClock ?? 0; game.endedFor = 0; return true; }
        if (i === 4 && custom) { menu = 'custom'; listening = false; removing = false; note = ''; custom.watch(); changed(); return true; }
        return false;
      },
      drag(dx, width) { orbit = Math.max(-1.15, Math.min(1.15, orbit - (dx / Math.max(1, width)) * 2.4)); },
      key(dir) {
        if (mvOn) { if (dir) game.choose(dir === 1 ? 0 : 1); return; }
        if (dir === 1) game.choose(0);
        else if (dir === -1) {
          if (isVocalSet()) { songIdx = Math.max(0, songIdx - 1); songTime = 0; }
          else { trackOffset--; elapsed = synthIndex() * TRACK_SECONDS; }
          lastKey = '';
        } else if (dir === 0) game.choose(1);
      },
      hurry() { fast = !fast; },
      backFromLesson() { game.taught = true; game.phase = 'play'; paused = false; lastKey = ''; },
    };
    return game;
  }

  // Nightclub (Party + MV mode) does not steer a character with finger drag: keep full standard camera controls (turn/tilt/zoom/double-tap reset).
  const live = { steers: false, create(options) { current = createGame(options); return current; } };
  const previewTimes = songs?.length ? [6, 33, 64, 92, 174, 258] : [3, 27, 51, 75, 99, 123];

  return {
    id, venue, name, interactive: true, live, seconds: totalSeconds, songs: Object.freeze([...(songs || [])]), // each says in `keyPoses` where the looks are checked (tests/looks.test.js)
    assets: Object.freeze({}), music: false, says: Object.freeze([]),
    previewTimes: Object.freeze(previewTimes),
    async build({ THREE, rig, dance = null, who = () => 'luna', cheer = null, sound = null, assetUrl = null }) {
      const Q = rig.compile(POSES), group = new THREE.Group(), world = rig.stage?.parent, off = rig.offset();
      group.name = 'Yoga2ShowThings'; group.position.set(-off.x, 0, -off.z); world?.add(group);
      const inShow = v => v.clone().add({ x: off.x, y: 0, z: off.z });
      const whereVec = new THREE.Vector3();
      const things = props?.({ THREE, group, where: bone => inShow(rig.where(bone, whereVec)) }) || {};
      const legLength = () => {
        const hip = rig.where('LeftUpLeg', new THREE.Vector3()), ankle = rig.where('LeftFoot', new THREE.Vector3());
        return Math.max(.5, hip.distanceTo(ankle));
      };
      const leg = legLength();
      const singMouth = createSingingMouth(rig.stage);
      let sceneNow = '', heldAt = null, playingKey = '', activeAudio = null, prewarmed = '', lastPose = null, swap = null, playedFor = null, shotNow = '';
      const mvWhere = new THREE.Vector3();

      const stopAudio = () => {
        if (activeAudio) {
          try { activeAudio.pause?.(); activeAudio.removeAttribute?.('src'); activeAudio.load?.(); } catch { /* noop */ }
          activeAudio = null;
        }
      };
      const resolveUrl = file => (assetUrl ? assetUrl(file) : `./shows/${id}/${file}`);
      const syncAudio = (song, style, trackT, game) => {
        if (heldAt != null || game.ended) return;
        const key = song ? `song:${song.id}:${game.track}` : `synth:${style}:${game.track}`;
        if (playingKey === key && (song ? Boolean(activeAudio) : cheer?.playing === style)) return;
        if (game.paused) { if (playingKey !== key) { cheer?.stop?.(); stopAudio(); playingKey = ''; } return; } // another song chosen while all stands: the one before is over, the new one begins when it goes on
        playingKey = key;
        if (song && sound?.play) {
          cheer?.stop?.();
          stopAudio();
          activeAudio = sound.play(song.audioUrl || resolveUrl(song.file), { at: () => game.trackTime, loop: false, name: `${id}:${song.id}` });
          prewarmed = '';
        } else {
          stopAudio();
          if (!cheer) return;
          cheer.prime?.();
          cheer.start?.(style, TRACK_SECONDS, { from: trackT % TRACK_SECONDS });
        }
      };

      // Pre-warm the first vocal track as the stage builds so it starts cleanly on frame 0.
      const firstVocal = orderedSets()[0]?.songs?.[0];
      if (firstVocal && sound?.prepare) sound.prepare(resolveUrl(firstVocal.file)).catch(() => {});

      return {
        live: true,
        pause() { current?.setPaused(true); cheer?.suspend?.(); activeAudio?.pause?.(); singMouth.reset(); }, // her lips shut, and are her voice's (coach/watch/mouth.js) till the song goes on
        resume() { current?.setPaused(false); cheer?.resume?.(); activeAudio?.play?.(); },
        hold(s) { heldAt = s; swap = null; lastPose = null; if (s != null) { cheer?.stop?.(); stopAudio(); } else playingKey = ''; },
        frame(second, aspect) {
          const game = current || live.create({});
          if (game !== playedFor) { playedFor = game; playingKey = ''; } // begun again on the same stage: its music from the start too
          if (heldAt == null && !game.ended && sound?.last?.state === 'playing' && sound.last.name === `${id}:${game.song?.id}` && activeAudio) game.follow(sound.last.time);
          const { song, style, trackT, switched } = game.step(second, heldAt != null);
          const dancer = typeof who === 'function' ? who() : 'luna';
          let d, activeStyle = style, songBeat = second * 2;
          if (song) {
            const res = songDanceAt(song, trackT, dancer);
            d = res.d; activeStyle = res.sec.style || style; songBeat = res.songBeat;
            if (heldAt != null && game.prevSong && trackT < .6) {
              const from = songDanceAt(game.prevSong, game.prevSong.duration, dancer).d;
              const refTo = songDanceAt(song, 0, dancer).d;
              d = lerpDance(from, d, trackT / .6, from, refTo);
            }
            const upcoming = game.nextSong;
            if (upcoming && song.duration - trackT < 6 && prewarmed !== upcoming.file && sound?.prepare) {
              prewarmed = upcoming.file;
              sound.prepare(resolveUrl(upcoming.file)).catch(() => {});
            }
          } else {
            d = danceAt(style, TRACK_SECONDS, trackT, dancer);
          }
          if (heldAt == null) {
            if (switched && lastPose) swap = { from: lastPose, refTo: d, at: second, dur: .6 };
            if (swap) {
              const k = (second - swap.at) / swap.dur;
              if (k > 0 && k < 1) d = lerpDance(swap.from, d, k, swap.from, swap.refTo);
              else if (k <= 0) d = swap.from;
              else swap = null;
            }
            lastPose = d;
          }
          if (dance) {
            rig.stage.position.set(-off.x, d.hop, -off.z);
            rig.stage.rotation.set(0, d.yaw, 0);
            rig.stage.updateMatrixWorld(true);
            dance(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d });
            rig.stage.updateMatrixWorld(true);
          } else {
            rig.stand(Q, 'stand', 'stand', 0, d.x * leg, d.z * leg, (d.yaw * 180) / Math.PI);
          }
          if (switched || playingKey === '') syncAudio(song, style, trackT, game);
          const mv = moveAt(activeStyle, TRACK_SECONDS, trackT % TRACK_SECONDS);
          const activeBackdrop = backdropOf(song, style);
          things.update?.(second, { style: activeStyle, backdrop: activeBackdrop, track: game.track, trackT, styleIndex: game.styleIndex, move: mv.name, songBeat, mv: true });
          const lyricEntry = song?.lyrics?.find(([a, b]) => trackT >= a && trackT < b) || null;
          const lyric = lyricEntry?.[2] || '';
          const singing = Boolean(lyricEntry && !game.ended);
          const smileBeat = .34 + .12 * Math.pow(Math.max(0, Math.cos(Math.PI * (songBeat % 1))), 2);
          if (!game.paused) singMouth.update({ t: trackT, speaking: singing, text: lyric, lineStart: lyricEntry?.[0] || 0, lineEnd: lyricEntry?.[1] || 0, smile: smileBeat });
          const label = song ? song.title : (STYLE_LABELS[style] || style);
          // One camera for Party, MV mode, and rendered YouTube MVs (issue #3040): mvCamera driven by the song's or synthetic dance's own beats and sections.
          const camSong = song || synthSongOf(style);
          const at = `${song ? song.id : style}:${game.track}:`;
          const shot = mvCamera(camSong, trackT, {
            aspect,
            round: n => (shotNow === at + n ? game.orbit : 0),
            still: reducedMotion(),
            room: camera?.room,
            facing: s => (song ? songDanceAt(song, s, dancer).d.yaw : danceAt(style, TRACK_SECONDS, s, dancer).yaw),
            where: bone => inShow(rig.where(bone, mvWhere)),
          });
          if (shotNow !== at + shot.shot) { shotNow = at + shot.shot; game.forward(); }
          const view = { ...shot.camera, shot: shotNow, song: at }; // what the person turned lasts as long as the shot, how near they went as long as the song (coach/show/player.js)
          const venueState = { t: trackT, mv: true, dance: activeStyle, backdrop: activeBackdrop, has: () => false, meter: () => 0, mood: 'joy', part: song ? trackT / song.duration : (game.elapsed % TRACK_SECONDS) / TRACK_SECONDS };
          if (game.mv) { // the words alone; the song's name is the panel's (level-panel.js), as it begins
            if (sceneNow !== `${game.track}${game.scene}`) { sceneNow = `${game.track}${game.scene}`; game.redraw(); }
            return { camera: view, caption: lyric || (game.scene === 'on' ? `♪ ${label}` : ''), banner: '', venue: venueState };
          }
          const bpm = Math.round(song?.bpm || TEMPOS[style]?.bpm || 120);
          return {
            camera: view,
            caption: lyric ? `${label} · ${lyric}` : `${label} · ${bpm} BPM · ${clockText(game.elapsed)} / ${clockText(totalSeconds)}`,
            banner: second < 2.8 ? name : '',
            venue: venueState,
          };
        },
        dispose() {
          playingKey = '';
          singMouth.reset();
          stopAudio();
          cheer?.stop?.();
          things.dispose?.();
          world?.remove(group);
          disposeTree(group);
        },
      };
    },
  };
}
