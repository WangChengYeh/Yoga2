// 10-minute nonstop live DJ dance party (show.live + real danceAt() + streaming 24 s cheer.js tracks).
// Memory-flat by design: never allocates a 10-minute AudioBuffer or a 600-second score table;
// each 24 s track reuses choreo.js's tiny cached 24 s scores (< 200 KB) and cheer.js's 6 s rolling
// Web Audio lookahead (< 1 MB), stopping and disconnecting the old audio graph on every track switch.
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

export function danceParty({ id, venue, name, minutes = 10, sets = DEFAULT_SETS, props = null, camera = null } = {}) {
  const totalSeconds = Math.max(TRACK_SECONDS, Math.round(minutes * 60));
  const totalTracks = Math.max(1, Math.round(totalSeconds / TRACK_SECONDS));
  let current = null;

  function createGame({ seed = 1, tour = false, lesson = () => {}, storage = null } = {}) {
    let setIndex = 0, trackOffset = 0, elapsed = 0, lastClock = null, orbit = 0, fast = false;
    let endedAt = null, lastTrack = -1, paused = false;
    const best = Number(storage?.getItem(`${id}.minutes`) || 0);
    const activeSet = () => sets[setIndex % sets.length];
    const trackIndex = () => Math.min(totalTracks - 1, Math.floor(elapsed / TRACK_SECONDS));
    const styleAt = (idx = trackIndex()) => {
      const list = activeSet().styles;
      return list[((idx + trackOffset) % list.length + list.length) % list.length];
    };
    const trackTime = () => Math.min(TRACK_SECONDS - 1e-3, Math.max(0, elapsed - trackIndex() * TRACK_SECONDS));
    const endLimit = tour ? 10 : totalSeconds;

    const game = {
      phase: 'play', taught: false, ended: false, endedFor: 0, seed,
      get fast() { return fast; },
      get orbit() { return orbit; },
      get elapsed() { return elapsed; },
      get track() { return trackIndex(); },
      get trackTime() { return trackTime(); },
      get style() { return styleAt(); },
      get styleIndex() { return activeSet().styles.indexOf(styleAt()); },
      get paused() { return paused; },
      setPaused(on) { paused = Boolean(on); },
      /** Called by frame(second) to advance or scrub cleanly; returns { style, track, trackT, switched }. */
      step(second, held = false) {
        if (held) {
          elapsed = Math.max(0, Math.min(totalSeconds - 1e-3, second));
          lastClock = second;
        } else if (lastClock == null) {
          lastClock = second;
        } else if (!paused && !game.ended && game.phase === 'play') {
          const dt = Math.max(0, Math.min(.25, second - lastClock));
          elapsed = Math.min(endLimit, elapsed + dt * (fast ? 1.25 : 1));
          lastClock = second;
        } else {
          lastClock = second;
        }
        if (!held && !game.ended && elapsed >= endLimit) {
          game.ended = true; game.phase = 'ended'; endedAt = second;
          storage?.setItem(`${id}.minutes`, String(Math.max(best, Math.round(elapsed / 60))));
        }
        if (game.ended && endedAt != null) game.endedFor = Math.max(0, second - endedAt);
        const tr = trackIndex(), switched = tr !== lastTrack;
        lastTrack = tr;
        return { style: styleAt(tr), track: tr, trackT: trackTime(), switched };
      },
      view() {
        const mins = Math.min(minutes, +(elapsed / 60).toFixed(1));
        if (game.ended) {
          return {
            acting: false, ended: true, title: '派對圓滿落幕',
            text: `剛才一起嗨了 ${clockText(elapsed)}，跳了 ${Math.max(1, trackIndex() + 1)} 首舞！接著做瑜伽放鬆吧。`,
            meters: [{ id: 'time', name: '時間', value: mins, max: minutes, min: 0 }],
            badges: [],
          };
        }
        const style = styleAt(), bpm = TEMPOS[style]?.bpm || 120, nextSet = sets[(setIndex + 1) % sets.length];
        return {
          acting: false, ended: false, step: trackIndex(), steps: totalTracks,
          meters: [
            { id: 'time', name: '分鐘', value: mins, max: minutes, min: 0 },
            { id: 'track', name: '首數', value: trackIndex() + 1, max: totalTracks, min: 0 },
          ],
          badges: [],
          ask: `${activeSet().name} · ${STYLE_LABELS[style] || style}（${bpm} BPM · ${clockText(elapsed)} / ${clockText(totalSeconds)}）`,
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
        if (i === 0) { trackOffset++; elapsed = trackIndex() * TRACK_SECONDS; lastTrack = -1; return true; }
        if (i === 1) { setIndex = (setIndex + 1) % sets.length; trackOffset = 0; elapsed = trackIndex() * TRACK_SECONDS; lastTrack = -1; return true; }
        if (i === 2) { game.phase = 'lesson'; paused = true; lesson(); return true; }
        if (i === 3) { game.ended = true; game.phase = 'ended'; endedAt = lastClock ?? 0; game.endedFor = 0; return true; }
        return false;
      },
      drag(dx, width) { orbit = Math.max(-1.15, Math.min(1.15, orbit - (dx / Math.max(1, width)) * 2.4)); },
      key(dir) {
        if (dir === 1) game.choose(0);
        else if (dir === -1) { trackOffset--; elapsed = trackIndex() * TRACK_SECONDS; lastTrack = -1; }
        else if (dir === 0) game.choose(1);
      },
      hurry() { fast = !fast; },
      backFromLesson() { game.taught = true; game.phase = 'play'; paused = false; lastTrack = -1; },
    };
    return game;
  }

  const live = { create(options) { current = createGame(options); return current; } };
  const previewTimes = [3, 27, 51, 75, 99, 123];

  return {
    id, venue, name, interactive: true, live, seconds: totalSeconds,
    assets: Object.freeze({}), music: false, says: Object.freeze([]),
    previewTimes: Object.freeze(previewTimes),
    async build({ THREE, rig, dance = null, who = () => 'luna', cheer = null }) {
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
      let heldAt = null, playingTrack = '';

      const syncMusic = (style, trackT) => {
        if (!cheer || heldAt != null) return;
        const key = `${style}:${Math.floor((current?.elapsed || 0) / TRACK_SECONDS)}`;
        if (playingTrack === key && cheer.playing === style) return;
        playingTrack = key;
        cheer.prime?.();
        cheer.start?.(style, TRACK_SECONDS, { from: trackT });
      };

      return {
        live: true,
        pause() { current?.setPaused(true); cheer?.suspend?.(); },
        resume() { current?.setPaused(false); cheer?.resume?.(); },
        hold(s) { heldAt = s; if (s != null) cheer?.stop?.(); else playingTrack = ''; },
        frame(second, aspect) {
          const game = current || live.create({});
          const { style, trackT, switched } = game.step(second, heldAt != null);
          const dancer = typeof who === 'function' ? who() : 'luna';
          const d = danceAt(style, TRACK_SECONDS, trackT, dancer);
          if (dance) {
            rig.stage.position.set(-off.x, d.hop, -off.z);
            rig.stage.rotation.set(0, d.yaw, 0);
            rig.stage.updateMatrixWorld(true);
            dance(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d });
            rig.stage.updateMatrixWorld(true);
          } else {
            rig.stand(Q, 'stand', 'stand', 0, d.x * leg, d.z * leg, (d.yaw * 180) / Math.PI);
          }
          if (switched || playingTrack === '') syncMusic(style, trackT);
          const mv = moveAt(style, TRACK_SECONDS, trackT);
          const angle = game.orbit + Math.sin(second * .22) * .22;
          const dist = aspect < 1 ? (camera?.tallDist ?? 4.75) : (camera?.dist ?? 3.9);
          const camY = camera?.y ?? 1.38;
          things.update?.(second, { style, track: game.track, trackT, styleIndex: game.styleIndex, move: mv.name });
          const label = STYLE_LABELS[style] || style, bpm = TEMPOS[style]?.bpm || 120;
          return {
            camera: { pos: [Math.sin(angle) * dist, camY, Math.cos(angle) * dist], look: [0, 1.0, 0], fov: aspect < 1 ? 46 : 40 },
            caption: `${label} · ${bpm} BPM · ${clockText(game.elapsed)} / ${clockText(totalSeconds)}`,
            banner: second < 2.8 ? name : '',
            venue: { t: second, has: () => false, meter: () => 0, mood: 'joy', part: (game.elapsed % TRACK_SECONDS) / TRACK_SECONDS },
          };
        },
        dispose() {
          playingTrack = '';
          cheer?.stop?.();
          things.dispose?.();
          world?.remove(group);
          disposeTree(group);
        },
      };
    },
  };
}
