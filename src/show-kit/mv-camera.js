// The camera of the MV mode (docs/PLAY_LEVELS.md 「MV 模式」; the person, 2026-12-31: 「我要一个完全 MV 的」): which shot a song is in at a second of it.
// A shot lasts eight beats and changes on the beat; a new part of the song (its sections, dance-party.js) always begins with a new one. All of it is
// worked out from the song's own beat and parts, so a new song needs nothing here. It knows no scene: she is where the show says she is.
//   turn: degrees round her, 0 in front, to her left +; far: metres before her; high: how high the camera stands; look: how high it looks; see: how much of
//   the height it sees (degrees); each from the shot's first second to its last. at: what of her it follows ('Head', 'Hips'), and how closely (0 to 1).
export const BEATS = 8, FEWEST = 4; // beats a shot lasts; a rest of a part shorter than this stays in the shot before it
// No shot stands farther off than FARTHEST, whatever distance the person chose for the lessons (「3D 相機遠近」 2 or 4 times put it 8 to 15 m off, behind the
// hall's tables, ropes and drifting lights: the person, 2027-01-01: 「摄影机有的时候拍摄的角度前面会挡到物体」). REACH: the same from her eyes, for the player (stageCamera.laid).
export const FARTHEST = 3.9, REACH = 4.2;
export const SHOTS = Object.freeze({
  open: { turn: [-22, 0], far: [3.9, 3.7], high: [2.7, 1.4], look: [1.2, 1.0], see: 52, at: 'Hips', near: .4 },        // from over the floor down to her
  whole: { turn: [-16, 14], far: [3.9, 3.7], high: [1.2, 1.35], look: [.98, .98], see: 48, at: 'Hips', near: .6 },     // all of her, going round
  back: { turn: [18, -14], far: [3.65, 3.9], high: [1.45, 1.2], look: [.98, .98], see: 48, at: 'Hips', near: .6 },      // the other way round, going back
  half: { turn: [10, -6], far: [3.1, 2.75], high: [1.4, 1.42], look: [1.22, 1.25], see: 36, at: 'Hips', near: .8 },     // from the thighs up: her arms are in it
  face: { turn: [-9, 5], far: [2.15, 1.9], high: [1.5, 1.52], look: [1.42, 1.43], see: 30, at: 'Head', near: .8 },       // head and shoulders, while she sings
  side: { turn: [46, 30], far: [3.7, 3.5], high: [1.2, 1.3], look: [1.0, 1.02], see: 46, at: 'Hips', near: .75 },
  punch: { turn: [4, 0], far: [3.8, 2.7], high: [1.35, 1.42], look: [1.05, 1.24], see: 38, at: 'Hips', near: .8, fast: true }, // she holds still: straight in
  drop: { turn: [0, 10], far: [2.8, 3.9], high: [1.3, 1.7], look: [1.12, 1.0], see: 52, at: 'Hips', near: .5, fast: true },     // the chorus: straight out
  end: { turn: [-6, 0], far: [3.4, 3.9], high: [1.4, 1.35], look: [1.05, 1.0], see: 47, at: 'Hips', near: .6 },
});
const ROUND = ['whole', 'half', 'back', 'face', 'side', 'whole', 'face', 'half', 'back', 'side'];
const SEE_WIDE = .8; // a screen on its side sees less of the height: she is as large there, with the hall beside her
export const ROUND_HER = 1.35; // radians from her front: the person's own turn of a shot ends at her side; past it the DJ's booth and the mirror ball would be before her
const TURNED = .7; // radians: turned farther from the front than this, it is not her face that is seen
const made = new WeakMap();

/** The shots of one song, in order: [{ name, from, to }] in seconds, from 0 to its end without a gap. song: { bpm, phase, duration, sections, lyrics } (shows/nightclub.js); facing(s): how far she is turned then, radians. */
export function shotsOf(song, facing = () => 0) {
  if (made.has(song)) return made.get(song);
  const beat = 60 / (song.bpm || 124), end = song.duration || 80, parts = song.sections?.length ? song.sections : [{ start: 0, end }], shots = [];
  const sung = (a, b) => (song.lyrics || []).reduce((s, [x, y]) => s + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0) / Math.max(.1, b - a) > .6;
  const front = (a, b) => { let n = 0; for (let i = 0; i < 8; i++) n += Math.cos(facing(a + (b - a) * (i + .5) / 8)) > Math.cos(TURNED); return n >= 6; };
  let turn = 0;
  parts.forEach((part, i) => {
    const from = i ? part.start : 0, to = Math.min(end, i < parts.length - 1 ? parts[i + 1].start : end); if (to <= from) return;
    const add = (name, a, b) => shots.push(Object.freeze({ name, from: a, to: b }));
    if (part.freezeBeat != null) return add('punch', from, to);
    if (part.ending) return add('end', from, to);
    let a = from, first = !i ? 'open' : parts[i - 1].freezeBeat != null ? 'drop' : null;
    while (a < to) {
      const b = to - a < (BEATS + FEWEST) * beat ? to : a + BEATS * beat; let name = first; first = null;
      while (!name) { const next = ROUND[turn++ % ROUND.length]; if (next !== shots.at(-1)?.name && (next !== 'face' || sung(a, b) && front(a, b))) name = next; } // her face only while she sings, and is not turning away
      add(name, a, b); a = b;
    }
  });
  made.set(song, Object.freeze(shots)); return shots;
}
const mix = ([a, b], k) => a + (b - a) * k, fast = k => 1 - (1 - k) ** 4;

/**
 * Where the camera is at t seconds of the song. aspect: the picture's width over its height; where(name): where that part of her is ({ x, y, z }, the
 * show's own metres); round(which): radians the person has turned that shot by; still: the phone asks for less motion: each shot stands where its middle is, and
 * nothing goes with the beat; facing: as shotsOf's; room: { side, front }: how far from the hall's middle nothing stands (m; the show says it): the camera stays inside,
 * nearer with a wider lens, so she is as large. → { camera: { pos, look, fov, reach, round: how far round her the finger may take it, the shot's own turn counted in (stageCamera.laid) }, shot: which one of the song's, name }.
 */
export function mvCamera(song, t, { aspect = 1, where = () => ({ x: 0, y: 1, z: 0 }), round = () => 0, still = false, facing, room = null } = {}) {
  const shots = shotsOf(song, facing), n = Math.max(0, shots.findIndex(s => t < s.to)), at = t >= (shots.at(-1)?.to ?? 0) ? shots.length - 1 : n, { name, from, to } = shots[at], S = SHOTS[name];
  const p = Math.min(1, Math.max(0, (t - from) / Math.max(.1, to - from))), k = still ? .5 : S.fast ? fast(p) : p; // even: it moves from cut to cut and never stands
  const beat = (t - (song.phase || 0)) * (song.bpm || 124) / 60, hit = still ? 0 : Math.max(0, 1 - (beat - Math.floor(beat)) * 3) ** 2; // a breath nearer on each beat
  const her = where(S.at), x = her.x * S.near, z = her.z * S.near, turn = Math.max(-ROUND_HER, Math.min(ROUND_HER, mix(S.turn, k) * Math.PI / 180 + round(at))), wanted = mix(S.far, k) * (1 - .012 * hit);
  const sin = Math.sin(turn), cos = Math.cos(turn), far = room ? Math.min(wanted, (room.side - Math.sign(sin) * x) / Math.max(1e-6, Math.abs(sin)), (room.front - Math.sign(cos) * z) / Math.max(1e-6, Math.abs(cos))) : wanted;
  const see = S.see * (aspect < 1 ? 1 : SEE_WIDE), fov = far < wanted ? Math.atan(Math.tan(see * Math.PI / 360) * wanted / far) * 360 / Math.PI : see;
  const look = S.at === 'Head' ? her.y * S.near + mix(S.look, k) * (1 - S.near) : mix(S.look, k), high = mix(S.high, k);
  return { camera: { pos: [x + sin * far, high, z + cos * far], look: [x, look, z], fov, reach: REACH, round: ROUND_HER }, shot: at, name };
}
