// 舞的時間表 (docs/DANCE.md): the one place that says how fast each dance goes, which moves it has in which order and on which counts
// something is to be heard and seen. Her body (coach/roam/dance/) and the music (cheer.js) both read it, so a clap is heard when
// her hands meet and the last chord sounds when she strikes the last pose. Numbers only: no sound, no three.js.
//
// A dance is one beat to get ready (the pick-up), moves of four counts (two make the dancer's eight), two counts of `fill` where the
// length asks for them, and the ending: the pose on its first count, held, then standing again.
// hits: [count, sound] of a move, counts from 1 (3.5 is 「and」 after 3).

/** bpm: how fast; moves: their order, round and round (~: the other way round, left for right). */
export const TEMPOS = Object.freeze({
  happy: { bpm: 120, moves: ['sway', 'vine', 'vine~', 'twist', 'heels', 'pivot', 'hops', 'sway~', 'vine', 'heels~', 'twist', 'hops'] },
  arms: { bpm: 104, moves: ['wave', 'roll', 'whip', 'windmill', 'wave~', 'corners', 'overhead', 'roll', 'windmill~', 'whip~', 'corners~', 'overhead'] },
  spin: { bpm: 116, moves: ['basic', 'spot', 'yorker', 'travel', 'travel~', 'eights', 'paddle', 'spot~', 'basic~', 'yorker~', 'paddle~', 'eights~'] },
  strikeout: { bpm: 100, moves: ['stroll', 'miss', 'out', 'call', 'folded', 'robot', 'stroll~', 'out~', 'miss', 'call~', 'folded~', 'robot~'] },
  hit: { bpm: 128, moves: ['rally', 'swing', 'punch', 'kicks', 'safe', 'rolls', 'rally~', 'punch~', 'swing', 'rolls~', 'kicks~', 'safe'] },
  homerun: { bpm: 138, moves: ['shake', 'blast', 'trot', 'stars', 'kicks', 'stand', 'shake~', 'trot~', 'blast', 'stars', 'kicks~', 'stand'] },
  diva: { bpm: 124, moves: ['catwalk', 'vogue', 'hippop', 'whipTurn', 'chestPop', 'strut', 'catwalk~', 'vogue~', 'hippop~', 'whipTurn~', 'chestPop~', 'strut~'] },
  sweet: { bpm: 118, moves: ['halo', 'cheek', 'wiggle', 'finger', 'skip', 'twirl', 'halo~', 'cheek~', 'wiggle~', 'finger~', 'skip~', 'twirl~'] },
  kpop: { bpm: 112, moves: ['bloom', 'diagSnap', 'petalWave', 'crownFrame', 'dropPop', 'sweepTurn', 'bloom~', 'diagSnap~', 'petalWave~', 'crownFrame~', 'dropPop~', 'sweepTurn~'] },
  hiphop: { bpm: 98, moves: ['tutFrame', 'bounce', 'powerDrop', 'heelSwagger', 'isoPop', 'pivotHit', 'tutFrame~', 'bounce~', 'powerDrop~', 'heelSwagger~', 'isoPop~', 'pivotHit~'] },
  waack: { bpm: 126, moves: ['discoSlash', 'waackRoll', 'sideLunge', 'funkShimmy', 'soulClap', 'retroSpin', 'discoSlash~', 'waackRoll~', 'sideLunge~', 'funkShimmy~', 'soulClap~', 'retroSpin~'] },
  latin: { bpm: 106, moves: ['bossaSway', 'cubanEight', 'sambaLean', 'dembowStep', 'ribbonFrame', 'latinTurn', 'bossaSway~', 'cubanEight~', 'sambaLean~', 'dembowStep~', 'ribbonFrame~', 'latinTurn~'] },
  club: { bpm: 128, moves: ['djBounce', 'armChop', 'saluteHit', 'shoulderPop', 'whipSnap', 'crowdRaise', 'djBounce~', 'armChop~', 'saluteHit~', 'shoulderPop~', 'whipSnap~', 'crowdRaise~'] },
  dunhuang: { bpm: 88, moves: ['lotusRise', 'threeCurve', 'cloudSweep', 'buddhaPalm', 'frescoPose', 'apsaraTurn', 'lotusRise~', 'threeCurve~', 'cloudSweep~', 'buddhaPalm~', 'frescoPose~', 'apsaraTurn~'] },
  captain: { bpm: 122, moves: ['backKick', 'hipSway', 'glareTurn', 'sirenHold', 'turnReveal', 'alertCross', 'backKick~', 'hipSway~', 'glareTurn~', 'sirenHold~', 'turnReveal~', 'alertCross~'] },
  lyrical: { bpm: 96, moves: ['bowWings', 'heartHold', 'waveReach', 'starArch', 'waltzTurn', 'breezeSway', 'bowWings~', 'heartHold~', 'waveReach~', 'starArch~', 'waltzTurn~', 'breezeSway~'] },
});

/** What is heard with a move besides the beat, on its counts: these are the counts her body has to be there on (tests/dance.test.js). */
export const HITS = Object.freeze({
  happy: { sway: [[2, 'snap'], [4, 'snap']], vine: [[4, 'clap']], twist: [[3, 'snap'], [4, 'snap']], heels: [[1, 'pop'], [3, 'pop']], pivot: [[4, 'clap']], hops: [[1, 'pop'], [3, 'clap'], [3.5, 'clap'], [4, 'clap']], fill: [[1, 'clap'], [2, 'clap']], end: [[1, 'crash']] },
  arms: { wave: [[1, 'sweep']], roll: [[1, 'sweep'], [4, 'pop']], whip: [[1, 'snap'], [2, 'snap'], [3, 'snap'], [4, 'pop']], windmill: [[1, 'sweep'], [3, 'sweep']], corners: [[1, 'block'], [2, 'block'], [3, 'block'], [4, 'block']], overhead: [[1, 'sweep'], [3, 'sweep']], fill: [[1, 'snap'], [2, 'snap']], end: [[1, 'crash']] },
  spin: { basic: [[3, 'clave'], [3.5, 'clave'], [4, 'clave']], spot: [[3, 'clave'], [3.5, 'clave'], [4, 'clave']], yorker: [[1, 'stab'], [3, 'clave'], [3.5, 'clave'], [4, 'clave']], travel: [[1, 'sweep'], [4, 'clap']], paddle: [[1, 'clave'], [2, 'clave'], [3, 'clave'], [4, 'clave']], eights: [[1, 'stab'], [3, 'stab']], fill: [[1, 'stab'], [2, 'stab']], end: [[1, 'crash']] },
  strikeout: { stroll: [[2, 'block'], [4, 'block']], miss: [[1, 'whoosh'], [4, 'block']], out: [[1, 'stab'], [4, 'stab']], call: [[1, 'block'], [2, 'block'], [3, 'block'], [4, 'block']], folded: [[1, 'pop'], [2, 'pop'], [3, 'pop'], [4, 'pop']], robot: [[1, 'block'], [2, 'block'], [3, 'block'], [4, 'block']], fill: [[1, 'block'], [2, 'block']], end: [[1, 'stab']] },
  hit: { rally: [[1, 'clap'], [2, 'clap'], [3, 'clap'], [3.5, 'clap'], [4, 'clap']], swing: [[1, 'whoosh'], [2, 'crack']], punch: [[1, 'stab'], [2, 'stab'], [3, 'stab']], kicks: [[1, 'pop'], [3, 'pop']], safe: [[1, 'whoosh'], [2, 'stab'], [3, 'whoosh'], [4, 'stab']], rolls: [[4, 'stab']], fill: [[1, 'clap'], [2, 'clap']], end: [[1, 'crash']] },
  homerun: { shake: [[1, 'stab'], [2, 'stab'], [3, 'stab'], [4, 'stab']], blast: [[1, 'whoosh'], [2, 'crack'], [4, 'stab']], trot: [[1, 'crash']], stars: [[1, 'stab'], [3, 'stab']], kicks: [[2, 'pop'], [4, 'pop']], stand: [[3, 'sweep'], [4, 'crash']], fill: [[1, 'stab'], [2, 'stab']], end: [[1, 'crash']] },
  diva: { catwalk: [[2, 'snap'], [4, 'stab']], vogue: [[1, 'snap'], [2, 'snap'], [3, 'snap'], [4, 'stab']], hippop: [[1, 'stab'], [3, 'snap'], [4, 'stab']], whipTurn: [[1, 'whoosh'], [4, 'stab']], chestPop: [[1, 'stab'], [2, 'stab'], [3, 'snap'], [4, 'snap']], strut: [[1, 'snap'], [3, 'snap'], [4, 'clap']], fill: [[1, 'snap'], [2, 'stab']], end: [[1, 'crash']] },
  sweet: { halo: [[2, 'pop'], [4, 'pop']], cheek: [[2, 'snap'], [4, 'snap']], wiggle: [[1, 'pop'], [3, 'pop']], finger: [[1, 'snap'], [2, 'snap'], [3, 'pop'], [4, 'pop']], skip: [[1, 'pop'], [3, 'clap'], [4, 'clap']], twirl: [[2, 'pop'], [4, 'snap']], fill: [[1, 'clap'], [2, 'clap']], end: [[1, 'crash']] },
  kpop: { bloom: [[1, 'sweep'], [2, 'snap'], [4, 'pop']], diagSnap: [[1, 'snap'], [2, 'pop'], [3, 'snap'], [4, 'pop']], petalWave: [[1, 'sweep'], [3, 'sweep']], crownFrame: [[2, 'snap'], [4, 'stab']], dropPop: [[1, 'stab'], [3, 'snap'], [4, 'snap']], sweepTurn: [[1, 'sweep'], [4, 'snap']], fill: [[1, 'snap'], [2, 'pop']], end: [[1, 'crash']] },
  hiphop: { tutFrame: [[1, 'snap'], [2, 'snap'], [3, 'snap'], [4, 'stab']], bounce: [[1, 'pop'], [2, 'crack'], [3, 'pop'], [4, 'snap']], powerDrop: [[1, 'stab'], [3, 'crack'], [4, 'snap']], heelSwagger: [[1, 'pop'], [3, 'pop'], [4, 'stab']], isoPop: [[1, 'snap'], [2, 'stab'], [3, 'snap'], [4, 'snap']], pivotHit: [[1, 'pop'], [4, 'crack']], fill: [[1, 'snap'], [2, 'stab']], end: [[1, 'crash']] },
  waack: { discoSlash: [[1, 'snap'], [2, 'snap'], [3, 'snap'], [4, 'snap']], waackRoll: [[1, 'whoosh'], [2, 'snap'], [3, 'whoosh'], [4, 'stab']], sideLunge: [[1, 'stab'], [3, 'stab']], funkShimmy: [[1, 'snap'], [2, 'snap'], [3, 'snap'], [4, 'stab']], soulClap: [[3, 'clap'], [4, 'clap']], retroSpin: [[1, 'whoosh'], [4, 'stab']], fill: [[1, 'clap'], [2, 'clap']], end: [[1, 'crash']] },
  latin: { bossaSway: [[1, 'sweep'], [3, 'sweep']], cubanEight: [[1, 'pop'], [3, 'pop']], sambaLean: [[1, 'sweep'], [2, 'snap'], [3, 'sweep'], [4, 'snap']], dembowStep: [[1, 'stab'], [2, 'pop'], [3, 'stab'], [4, 'pop']], ribbonFrame: [[1, 'sweep'], [4, 'snap']], latinTurn: [[1, 'sweep'], [4, 'stab']], fill: [[1, 'pop'], [2, 'snap']], end: [[1, 'crash']] },
  club: { djBounce: [[1, 'crack'], [2, 'snap'], [3, 'crack'], [4, 'stab']], armChop: [[1, 'crack'], [2, 'crack'], [3, 'crack'], [4, 'stab']], saluteHit: [[1, 'snap'], [2, 'stab'], [3, 'snap'], [4, 'crack']], shoulderPop: [[1, 'snap'], [2, 'snap'], [3, 'crack'], [4, 'stab']], whipSnap: [[1, 'whoosh'], [4, 'crack']], crowdRaise: [[1, 'stab'], [3, 'snap'], [4, 'stab']], fill: [[1, 'crack'], [2, 'stab']], end: [[1, 'crash']] },
  dunhuang: { lotusRise: [[1, 'sweep'], [2, 'pop'], [4, 'sweep']], threeCurve: [[1, 'stab'], [4, 'stab']], cloudSweep: [[1, 'sweep'], [3, 'stab']], buddhaPalm: [[1, 'pop'], [3, 'stab']], frescoPose: [[1, 'sweep'], [3, 'pop'], [4, 'stab']], apsaraTurn: [[1, 'sweep'], [3, 'pop'], [4, 'stab']], fill: [[1, 'sweep'], [2, 'stab']], end: [[1, 'crash']] },
  captain: { backKick: [[1, 'whoosh'], [2, 'pop'], [3, 'pop'], [4, 'snap']], hipSway: [[1, 'snap'], [2, 'pop'], [3, 'snap'], [4, 'stab']], glareTurn: [[1, 'snap'], [2, 'whoosh'], [4, 'stab']], sirenHold: [[1, 'whoosh'], [2.5, 'pop'], [3.5, 'sweep'], [4, 'stab']], turnReveal: [[1, 'whoosh'], [3, 'snap'], [4, 'stab']], alertCross: [[1, 'crack'], [2, 'crack'], [3, 'stab'], [4, 'crack']], fill: [[1, 'crack'], [2, 'stab']], end: [[1, 'crash']] },
  lyrical: { bowWings: [[1, 'sweep'], [2, 'stab'], [4, 'sweep']], heartHold: [[1, 'sweep'], [3, 'sweep']], waveReach: [[1, 'sweep'], [2, 'pop'], [4, 'sweep']], starArch: [[1, 'sweep'], [2, 'stab'], [4, 'stab']], waltzTurn: [[1, 'sweep'], [3, 'stab']], breezeSway: [[1, 'sweep'], [3, 'pop']], fill: [[1, 'sweep'], [2, 'stab']], end: [[1, 'crash']] },
});

export const PICK_UP = 1, MOVE = 4, FILL = 2, ENDING = 3;

/**
 * How a dance of so many seconds is laid out: { style, seconds, beats, beat (s), parts: [{ name, mirror, at (beats from the start), counts }] }.
 * The beat gives a little (never more than a sixth, but for a dance under three seconds) so that the ending falls on the end.
 */
export function danceTime(style, seconds) {
  const dance = TEMPOS[style]; if (!dance || !(seconds > 0)) return null;
  const want = seconds * dance.bpm / 60, short = want < 5.2, ending = short ? 2 : ENDING;
  const body = short ? FILL : Math.max(FILL, 2 * Math.round((want - PICK_UP - ending) / 2)), beats = PICK_UP + body + ending, beat = seconds / beats;
  const parts = []; let at = PICK_UP;
  for (let i = 0; i < Math.floor(body / MOVE); i++, at += MOVE) { const name = dance.moves[i % dance.moves.length], mirror = name.endsWith('~'); parts.push({ name: mirror ? name.slice(0, -1) : name, mirror, at, counts: MOVE }); }
  if (body % MOVE) { parts.push({ name: 'fill', mirror: false, at, counts: FILL }); at += FILL; }
  parts.push({ name: 'end', mirror: false, at, counts: ending });
  return { style, seconds, beats, beat, parts };
}

/** Every sound that goes with a move, in seconds from the dance's start: [{ at, sound, part }]. */
export function danceHits(style, seconds) {
  const time = danceTime(style, seconds); if (!time) return [];
  return time.parts.flatMap(p => (HITS[style][p.name] || []).filter(([c]) => c - 1 < p.counts).map(([c, sound]) => ({ at: (p.at + c - 1) * time.beat, sound, part: p.name })));
}
