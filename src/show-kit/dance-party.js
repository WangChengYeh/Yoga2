// 10-minute nonstop live DJ dance party (show.live + real danceAt() + vocal MP3 tracks or streaming 24 s cheer.js tracks).
// Memory-flat by design: vocal tracks stream one decoded song at a time via devices/sound-out/music.js (which caps
// decoded buffers to 2), and synthetic tracks reuse choreo.js's cached 24 s scores (< 200 KB) + cheer.js's rolling lookahead.
import { danceAt, moveAt } from '../coach/roam/dance/choreo.js?v=0.20.140';
import { TEMPOS } from '../devices/sound-out/dance-time.js?v=0.20.140';
import { POSES } from './poses.js?v=0.20.140';
import { disposeTree } from './dispose.js?v=0.20.140';

export const TRACK_SECONDS = 24;
const STYLE_LABELS = Object.freeze({
  diva: '天后勁舞', sweet: '甜心舞', kpop: '韓系花漾舞', hiphop: '酷帥街舞', waack: '復古放克舞', latin: '拉丁天后舞',
  happy: '輕快流行舞', arms: '揮手臂的舞', spin: '拉丁轉圈舞', strikeout: '三振應援舞', hit: '安打應援舞', homerun: '全壘打舞',
});
const DEFAULT_SETS = Object.freeze([
  { name: '天后六舞', styles: ['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin'] },
  { name: '全部 12 舞', styles: ['diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun'] },
  { name: '經典應援', styles: ['happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun'] },
]);

const pad2 = n => String(Math.max(0, Math.floor(n))).padStart(2, '0');
const clockText = s => `${pad2(s / 60)}:${pad2(s % 60)}`;
const lerp = (a, b, k) => a + (b - a) * k;
const lerpVec3 = (a, b, k) => (!a || !b) ? (a || b) : [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const lerpArm = (a, b, k) => (!a || !b) ? (k < .5 ? a : b) : { upper: lerpVec3(a.upper, b.upper, k), fore: lerpVec3(a.fore, b.fore, k), hand: k < .5 ? a.hand : b.hand };

function lerpDance(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const s = k * k * (3 - 2 * k), out = { ...b };
  for (const key of ['on', 'x', 'z', 'hop', 'yaw', 'hipX', 'hipY', 'hipZ', 'hips', 'chest', 'chestTilt', 'chestLean', 'head', 'headTilt', 'headNod', 'shL', 'shR', 'knees', 'kick', 'kickSide']) {
    if (typeof a[key] === 'number' && typeof b[key] === 'number') out[key] = lerp(a[key], b[key], s);
  }
  if (a.armL && b.armL) out.armL = lerpArm(a.armL, b.armL, s);
  if (a.armR && b.armR) out.armR = lerpArm(a.armR, b.armR, s);
  if (a.footL && b.footL) out.footL = lerpVec3(a.footL, b.footL, s);
  if (a.footR && b.footR) out.footR = lerpVec3(a.footR, b.footR, s);
  return out;
}

// Map any song beat onto a canonical 52-beat dance schedule (1 pick-up + 48 body beats + 3 ending) so every style locks to exact song BPM.
function sampleCanonical(style, beatInBody, dancer) {
  const bpm = TEMPOS[style]?.bpm || 120, canon = 52 * (60 / bpm), b = ((beatInBody % 48) + 48) % 48;
  return danceAt(style, canon, (1 + b) * (60 / bpm), dancer);
}
function sampleEnding(style, progress01, dancer) {
  const bpm = TEMPOS[style]?.bpm || 120, canon = 52 * (60 / bpm);
  return danceAt(style, canon, (49 + Math.min(1.6, Math.max(0, progress01) * 1.6)) * (60 / bpm), dancer);
}
function songDanceAt(song, t, dancer) {
  const bpm = song.bpm || 124, phase = song.phase || 0, songBeat = Math.max(0, (t - phase) * (bpm / 60));
  const sections = song.sections?.length ? song.sections : [{ start: 0, end: song.duration + 1, style: song.style || 'diva', beatOff: 0 }];
  let idx = sections.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = sections.length - 1;
  const evalSec = sec => (sec.ending ? sampleEnding(sec.style, (t - sec.start) / 1.5, dancer) : sec.freezeBeat != null ? sampleCanonical(sec.style, sec.freezeBeat, dancer) : sampleCanonical(sec.style, songBeat + (sec.beatOff || 0), dancer));
  const sec = sections[idx];
  let d = evalSec(sec);
  const blend = sec.freezeBeat != null ? .10 : .24;
  if (idx > 0 && t - sec.start < blend) d = lerpDance(evalSec(sections[idx - 1]), d, (t - sec.start) / blend);
  return { d, sec, songBeat };
}

export function danceParty({ id, venue, name, minutes = 10, sets = DEFAULT_SETS, songs = null, props = null, camera = null } = {}) {
  const allSets = songs?.length ? [{ name: '神曲六連發', songs }, ...sets] : sets;
  const totalSeconds = Math.max(TRACK_SECONDS, Math.round(minutes * 60));
  const synthTracks = Math.max(1, Math.round(totalSeconds / TRACK_SECONDS));
  let current = null;

  function createGame({ seed = 1, tour = false, lesson = () => {}, storage = null } = {}) {
    let setIndex = 0, songIdx = 0, songTime = 0, trackOffset = 0, elapsed = 0, lastClock = null, orbit = 0, fast = false;
    let endedAt = null, lastKey = '', paused = false, tracksPlayed = 1;
    const best = Number(storage?.getItem(`${id}.minutes`) || 0);
    const activeSet = () => allSets[setIndex % allSets.length];
    const isVocalSet = () => Boolean(activeSet().songs?.length);
    const currentSong = () => (isVocalSet() ? activeSet().songs[((songIdx % activeSet().songs.length) + activeSet().songs.length) % activeSet().songs.length] : null);
    const nextSong = () => (isVocalSet() ? activeSet().songs[(((songIdx + 1) % activeSet().songs.length) + activeSet().songs.length) % activeSet().songs.length] : null);
    const synthIndex = () => Math.min(synthTracks - 1, Math.floor(elapsed / TRACK_SECONDS));
    const styleAt = (idx = synthIndex()) => {
      if (isVocalSet()) return currentSong().style || 'diva';
      const list = activeSet().styles;
      return list[((idx + trackOffset) % list.length + list.length) % list.length];
    };
    const synthTime = () => Math.min(TRACK_SECONDS - 1e-3, Math.max(0, elapsed - synthIndex() * TRACK_SECONDS));
    const endLimit = tour ? 10 : totalSeconds;

    const game = {
      phase: 'play', taught: false, ended: false, endedFor: 0, seed,
      get fast() { return fast; },
      get orbit() { return orbit; },
      get elapsed() { return elapsed; },
      get track() { return isVocalSet() ? songIdx : synthIndex(); },
      get trackTime() { return isVocalSet() ? songTime : synthTime(); },
      get song() { return currentSong(); },
      get nextSong() { return nextSong(); },
      get style() { return styleAt(); },
      get styleIndex() { return isVocalSet() ? songIdx % activeSet().songs.length : activeSet().styles.indexOf(styleAt()); },
      get paused() { return paused; },
      setPaused(on) { paused = Boolean(on); },
      /** Called by frame(second) to advance or scrub cleanly; returns current track state. */
      step(second, held = false) {
        const now = Number.isFinite(second) ? second : 0;
        if (held) {
          elapsed = Math.max(0, Math.min(totalSeconds - 1e-3, now));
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
            if (songTime >= dur) { songTime -= dur; songIdx++; tracksPlayed++; }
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
        const key = song ? `song:${song.id}:${songIdx}` : `synth:${styleAt()}:${synthIndex()}`;
        const switched = key !== lastKey;
        lastKey = key;
        return { song, style: styleAt(), track: game.track, trackT: game.trackTime, switched };
      },
      view() {
        const mins = Math.min(minutes, +(elapsed / 60).toFixed(1));
        if (game.ended) {
          return {
            acting: false, ended: true, title: '派對圓滿落幕',
            text: `剛才一起嗨了 ${clockText(elapsed)}，跳了 ${Math.max(1, tracksPlayed)} 首舞！接著做瑜伽放鬆吧。`,
            meters: [{ id: 'time', name: '時間', value: mins, max: minutes, min: 0 }],
            badges: [],
          };
        }
        const nextSet = allSets[(setIndex + 1) % allSets.length];
        const song = currentSong();
        const style = styleAt(), bpm = Math.round(song?.bpm || TEMPOS[style]?.bpm || 120);
        const label = song ? song.title : (STYLE_LABELS[style] || style);
        const steps = isVocalSet() ? activeSet().songs.length : synthTracks;
        const stepNum = isVocalSet() ? (songIdx % steps) + 1 : synthIndex() + 1;
        const lyric = song?.lyrics?.find(([a, b]) => songTime >= a && songTime < b)?.[2] || '';
        return {
          acting: false, ended: false, step: stepNum - 1, steps,
          meters: [
            { id: 'time', name: '分鐘', value: mins, max: minutes, min: 0 },
            { id: 'track', name: '首數', value: stepNum, max: steps, min: 0 },
          ],
          badges: [],
          ask: lyric ? `${activeSet().name} · ${label} · ${lyric}` : `${activeSet().name} · ${label}（${bpm} BPM · ${clockText(elapsed)} / ${clockText(totalSeconds)}）`,
          options: [
            { index: 0, text: '下一首舞' },
            { index: 1, text: `換組曲：${nextSet.name}` },
            { index: 2, text: '去上瑜伽課', lesson: true },
            { index: 3, text: '結束派對' },
          ],
        };
      },
      choose(i) {
        if (game.ended) return false;
        if (i === 0) {
          if (isVocalSet()) { songIdx++; songTime = 0; tracksPlayed++; }
          else { trackOffset++; elapsed = synthIndex() * TRACK_SECONDS; }
          lastKey = ''; return true;
        }
        if (i === 1) {
          setIndex = (setIndex + 1) % allSets.length; songIdx = 0; songTime = 0; trackOffset = 0;
          if (!isVocalSet()) elapsed = synthIndex() * TRACK_SECONDS;
          lastKey = ''; return true;
        }
        if (i === 2) { game.phase = 'lesson'; paused = true; lesson(); return true; }
        if (i === 3) { game.ended = true; game.phase = 'ended'; endedAt = lastClock ?? 0; game.endedFor = 0; return true; }
        return false;
      },
      drag(dx, width) { orbit = Math.max(-1.15, Math.min(1.15, orbit - (dx / Math.max(1, width)) * 2.4)); },
      key(dir) {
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

  const live = { create(options) { current = createGame(options); return current; } };
  const previewTimes = songs?.length ? [6, 33, 64, 92, 174, 258] : [3, 27, 51, 75, 99, 123];

  return {
    id, venue, name, interactive: true, live, seconds: totalSeconds,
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
      let heldAt = null, playingKey = '', activeAudio = null, prewarmed = '';

      const stopAudio = () => {
        if (activeAudio) {
          try { activeAudio.pause?.(); activeAudio.removeAttribute?.('src'); activeAudio.load?.(); } catch { /* noop */ }
          activeAudio = null;
        }
      };
      const resolveUrl = file => (assetUrl ? assetUrl(file) : `./shows/${id}/${file}`);
      const syncAudio = (song, style, trackT, game) => {
        if (heldAt != null || game.ended || game.paused) return;
        const key = song ? `song:${song.id}:${game.track}` : `synth:${style}:${game.track}`;
        if (playingKey === key && (song ? Boolean(activeAudio) : cheer?.playing === style)) return;
        playingKey = key;
        if (song && sound?.play) {
          cheer?.stop?.();
          stopAudio();
          activeAudio = sound.play(resolveUrl(song.file), { at: () => game.trackTime, loop: false, name: `${id}:${song.id}` });
          prewarmed = '';
        } else {
          stopAudio();
          if (!cheer) return;
          cheer.prime?.();
          cheer.start?.(style, TRACK_SECONDS, { from: trackT % TRACK_SECONDS });
        }
      };

      // Pre-warm the first vocal track as the stage builds so it starts cleanly on frame 0.
      if (songs?.[0] && sound?.prepare) sound.prepare(resolveUrl(songs[0].file)).catch(() => {});

      return {
        live: true,
        pause() { current?.setPaused(true); cheer?.suspend?.(); activeAudio?.pause?.(); },
        resume() { current?.setPaused(false); cheer?.resume?.(); activeAudio?.play?.(); },
        hold(s) { heldAt = s; if (s != null) { cheer?.stop?.(); stopAudio(); } else playingKey = ''; },
        frame(second, aspect) {
          const game = current || live.create({});
          const { song, style, trackT, switched } = game.step(second, heldAt != null);
          const dancer = typeof who === 'function' ? who() : 'luna';
          let d, activeStyle = style, songBeat = second * 2;
          if (song) {
            const res = songDanceAt(song, trackT, dancer);
            d = res.d; activeStyle = res.sec.style || style; songBeat = res.songBeat;
            const upcoming = game.nextSong;
            if (upcoming && song.duration - trackT < 6 && prewarmed !== upcoming.file && sound?.prepare) {
              prewarmed = upcoming.file;
              sound.prepare(resolveUrl(upcoming.file)).catch(() => {});
            }
          } else {
            d = danceAt(style, TRACK_SECONDS, trackT, dancer);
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
          const angle = game.orbit + Math.sin(second * .22) * .22;
          const dist = aspect < 1 ? (camera?.tallDist ?? 4.75) : (camera?.dist ?? 3.9);
          const camY = camera?.y ?? 1.38;
          things.update?.(second, { style: activeStyle, track: game.track, trackT, styleIndex: game.styleIndex, move: mv.name, songBeat });
          const lyric = song?.lyrics?.find(([a, b]) => trackT >= a && trackT < b)?.[2] || '';
          const label = song ? song.title : (STYLE_LABELS[style] || style);
          const bpm = Math.round(song?.bpm || TEMPOS[style]?.bpm || 120);
          return {
            camera: { pos: [Math.sin(angle) * dist, camY, Math.cos(angle) * dist], look: [0, 1.0, 0], fov: aspect < 1 ? 46 : 40 },
            caption: lyric ? `${label} · ${lyric}` : `${label} · ${bpm} BPM · ${clockText(game.elapsed)} / ${clockText(totalSeconds)}`,
            banner: second < 2.8 ? name : '',
            venue: { t: second, has: () => false, meter: () => 0, mood: 'joy', part: (game.elapsed % TRACK_SECONDS) / TRACK_SECONDS },
          };
        },
        dispose() {
          playingKey = '';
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
