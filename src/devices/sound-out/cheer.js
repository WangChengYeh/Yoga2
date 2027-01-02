// The music of her dances (the person, 2026-12-11: 「全壘打舞，安打舞，還有三振舞。那個是不是要放一點音樂在背後啊？」; 2026-12-26: the dances and
// their music made as one). Made here with Web Audio, no files and no one's song: each dance has its own band, chords and tune, written out bar by
// bar on the dance's own plan (dance-time.js), which her body dances too (coach/roam/dance/): a clap is heard as her hands meet, the
// drums fill where the dance's two spare counts are, and the last chord sounds as she strikes the last pose. The notes are laid on the audio
// clock a few seconds ahead, so the music keeps time even when a frame stalls. docs/DANCE.md.
import { TEMPOS, danceTime, danceHits } from './dance-time.js?v=0.21.43';

/** The dances that have music: every one. turnAt(seconds): when 全壘打's trot round begins, or null. */
export const CHEERS = Object.freeze(Object.fromEntries(Object.keys(TEMPOS).map(style => [style, { beat: 60 / TEMPOS[style].bpm, turnAt: seconds => { const time = danceTime(style, seconds), trot = time?.parts.find(p => p.name === 'trot'); return trot ? trot.at * time.beat : null; } }])));

const NOTE = n => 440 * 2 ** ((n - 69) / 12); // MIDI note → Hz

// One bar (four beats) of each band. chords: a bar each, round and round (MIDI notes); drums and lines: [beat, …] from the bar's start.
// tune: [beat, which note of the chord (3 on: the next octave), length], a phrase of bars; swing: how late the 「and」 falls.
const BANDS = Object.freeze({
  happy: { chords: [[60, 64, 67], [57, 60, 64], [65, 69, 72], [55, 59, 62]], kick: [0, 1, 2, 3], snare: [1, 3], hat: [.5, 1.5, 2.5, 3.5], shaker: [0, .25, .75, 1, 1.25, 1.75, 2, 2.25, 2.75, 3, 3.25, 3.75], bass: [[0, 0, .4], [.5, 12, .3], [1.5, 12, .3], [2, 0, .4], [2.5, 12, .3], [3.5, 7, .3]], comp: ['keys', [.5, 1.5, 2.75, 3.5], .22], lead: 'pluck', up: 12,
    tune: [[[0, 2, .5], [.75, 3, .5], [1.5, 2, .5], [2.5, 1, .4], [3, 2, .8]], [[0, 3, .5], [.75, 2, .5], [1.5, 3, .5], [2, 4, .9]], [[0, 4, .5], [.75, 3, .5], [1.5, 2, .5], [2.5, 3, .4], [3, 4, .8]], [[0, 3, .5], [.5, 2, .4], [1, 1, .5], [2, 2, .4], [2.5, 3, .4], [3, 1, .7]]] },
  arms: { chords: [[57, 60, 64], [65, 69, 72], [60, 64, 67], [55, 59, 62]], kick: [0, 2, 2.75], snare: [1, 3], hat: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], bass: [[0, 0, .9], [1.5, 0, .4], [2, 0, .7], [3, 7, .7]], comp: ['pad', [0], 3.95], lead: 'bell', up: 12, arp: [0, 1, 2, 3, 2, 1, 0, 1],
    tune: [[[0, 4, 1.4], [1.5, 3, .5], [2, 2, 1.8]], [[.5, 2, .9], [1.5, 3, .5], [2, 4, 1.8]], [[0, 3, 1.4], [1.5, 2, .5], [2, 1, 1.8]], [[.5, 1, .9], [1.5, 2, .5], [2, 3, 1.8]]] },
  spin: { chords: [[62, 65, 69], [67, 71, 74], [60, 64, 67], [57, 61, 64]], kick: [0, 2], cowbell: [0, 1, 2, 3], conga: [[1, 'slap'], [2.5, 'low'], [3, 'low'], [3.5, 'open'], [.5, 'open']], shaker: [0, .5, 1, 1.5, 2, 2.25, 2.5, 3, 3.5], bass: [[0, 0, .5], [1.5, 7, .5], [3, 12, .6]], comp: ['piano', [0, .5, 1.25, 2, 2.75, 3.5], .22], lead: 'brass', up: 12,
    tune: [[[0, 2, .4], [.5, 3, .4], [2, 4, .3], [2.5, 3, .3], [3, 2, .6]], [], [[0, 3, .4], [.5, 4, .4], [2, 3, .3], [2.5, 2, .3], [3, 1, .6]], [[2, 1, .3], [2.5, 2, .3], [3, 3, .7]]] },
  strikeout: { chords: [[55, 58, 62], [55, 58, 62], [60, 63, 67], [50, 54, 57]], kick: [0, 2], snare: [1, 3], block: [.5, 2.5, 3.5], swing: .16, tuba: [[0, 0, .45], [1, 7, .45], [2, 0, .45], [3, 7, .45]], comp: ['keys', [.5, 1.5, 2.5, 3.5], .14], lead: 'reed', up: 0,
    tune: [[[0, 0, .35], [.5, 1, .35], [1, 2, .6], [2.5, 2, .3], [3, 1, .6]], [[0, 0, .35], [.5, 1, .35], [1, 2, .35], [1.5, 1, .35], [2, 0, 1]], [[0, 0, .35], [.5, 1, .35], [1, 2, .6], [2.5, 3, .3], [3, 2, .6]], [[0, 2, .5], [1, 1, .5], [2, 0, .9]]] },
  hit: { chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], kick: [0, .5, 2, 2.5], snare: [1, 3, 3.75], hat: [.5, 1.5, 2.5, 3.5], tuba: [[0, 0, .5], [1, 7, .5], [2, 0, .5], [3, 7, .5]], comp: ['brass', [.5, 1.5], .18], lead: 'trumpet', up: 12,
    tune: [[[0, 0, .4], [.5, 0, .4], [1, 1, .4], [2, 2, 1.2]], [[0, 2, .4], [.5, 2, .4], [1, 3, .4], [2, 1, 1.2]], [[0, 2, .4], [.5, 1, .4], [1, 2, .4], [1.5, 3, .4], [2, 2, .4], [3, 1, .7]], [[0, 0, .4], [1, 1, .4], [2, 3, 1.3]]] },
  homerun: { chords: [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]], kick: [0, 1, 2, 3], snare: [1, 1.75, 3, 3.5], hat: [.5, 1.5, 2.5, 3.5], shaker: [0, .25, .5, .75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75], bass: [[0, 0, .4], [.5, 0, .3], [1.5, 7, .4], [2, 0, .4], [3, 7, .4], [3.5, 12, .3]], comp: ['brass', [0, 1.5, 2.5], .2], lead: 'trumpet', up: 12,
    tune: [[[0, 2, .7], [1, 1, .4], [1.5, 2, .4], [2, 3, 1.6]], [[0, 4, .7], [1, 3, .4], [1.5, 2, .4], [2, 3, 1.6]], [[0, 3, .4], [.5, 4, .4], [1, 3, .4], [1.5, 2, .4], [2, 1, .7], [3, 2, .7]], [[0, 2, .4], [.5, 3, .4], [1, 4, 1], [2.5, 3, .4], [3, 4, .8]]] },
  // 天后勁舞 (diva): fierce minor-key electro-house runway groove (Am–F–Dm–E), four-on-the-floor kick, syncopated conga, synth pad & brass hook.
  diva: { chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], kick: [0, 1, 2, 3], snare: [1, 3], hat: [.5, 1.5, 2.5, 3.5], conga: [[.75, 'open'], [2.25, 'slap'], [3.25, 'low']], bass: [[0, 0, .45], [.75, 0, .35], [1.5, 12, .35], [2, 0, .45], [2.75, 7, .35], [3.5, 12, .35]], comp: ['pad', [0, 2], 1.8], lead: 'brass', up: 12,
    tune: [[[0, 2, .45], [.75, 3, .45], [1.5, 2, .4], [2, 1, .75], [3, 2, .6]], [[0, 3, .45], [.75, 2, .45], [1.5, 1, .4], [2, 2, .85]], [[0, 2, .45], [.5, 3, .4], [1.5, 4, .5], [2.5, 3, .45], [3, 2, .7]], [[0, 1, .5], [1, 2, .5], [2, 3, .45], [2.75, 2, .4], [3.25, 1, .6]]] },
  // 甜心舞 (sweet): bright sunny C-pop bounce (C–G–Am–F), sparkling piano comping, shaker groove, cheerful bell hook.
  sweet: { chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], kick: [0, 1.5, 2, 3.5], snare: [1, 3], shaker: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], bass: [[0, 0, .45], [1, 7, .4], [2, 0, .45], [3, 12, .4]], comp: ['piano', [0, .5, 1.5, 2, 3], .22], lead: 'bell', up: 12,
    tune: [[[0, 2, .4], [.5, 3, .4], [1, 4, .5], [2, 3, .4], [2.5, 2, .4], [3, 1, .7]], [[0, 2, .4], [.5, 1, .4], [1, 2, .5], [2, 3, .8], [3, 2, .6]], [[0, 3, .4], [.5, 4, .4], [1, 3, .4], [1.5, 2, .4], [2, 1, .7], [3, 2, .6]], [[0, 2, .4], [.5, 3, .4], [1, 2, .4], [2, 4, .9], [3, 3, .7]]] },
  // 韓系花漾舞 (kpop): chic minor trap-pop groove (Em–C–G–B), crisp clave clicks, deep bass, airy pad & syncopated pluck melody.
  kpop: { chords: [[64, 67, 71], [60, 64, 67], [55, 59, 62], [59, 63, 66]], kick: [0, 1.5, 2.75], snare: [1, 3], hat: [0, .25, .5, 1, 1.5, 2, 2.25, 2.5, 3, 3.5], clave: [.5, 2, 3.5], bass: [[0, 0, .9], [1.5, 0, .6], [2.75, 7, .7]], comp: ['pad', [0], 3.8], lead: 'pluck', up: 12,
    tune: [[[0, 3, .4], [.75, 2, .4], [1.5, 1, .5], [2.5, 2, .4], [3, 3, .7]], [[0, 2, .4], [.75, 3, .4], [1.5, 4, .6], [3, 3, .7]], [[0, 3, .4], [.5, 2, .4], [1.5, 1, .5], [2.5, 0, .4], [3, 1, .7]], [[0, 2, .5], [1, 1, .5], [2, 3, .45], [2.75, 2, .8]]] },
  // 酷帥街舞 (hiphop): heavy girl-crush trap-hop swagger (Dm–Bb–Gm–A), boom-bap kick, crisp woodblock & 16th hats, dark Rhodes & gritty synth-reed hook.
  hiphop: { chords: [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]], kick: [0, 1.75, 2.5], snare: [1, 3], hat: [0, .5, 1, 1.25, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75], block: [.5, 2.25, 3.5], bass: [[0, 0, 1.4], [1.75, 0, .6], [2.5, 7, 1.1]], comp: ['keys', [0, 2.5], .35], lead: 'reed', up: 0,
    tune: [[[0, 2, .45], [.75, 2, .35], [1.5, 1, .45], [2.5, 0, .7], [3.5, 1, .4]], [[0, 2, .45], [1, 1, .45], [1.75, 0, .65], [3, 2, .7]], [[0, 3, .45], [.75, 2, .35], [1.5, 1, .45], [2.5, 2, .7]], [[0, 1, .5], [1, 0, .45], [2, 2, .45], [3, 1, .8]]] },
  // 復古放克舞 (waack): sparkling retro disco-funk (F–Dm–Bb–C), four-on-the-floor kick, cowbell groove, offbeat keys & bright disco horn hook.
  waack: { chords: [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]], kick: [0, 1, 2, 3], snare: [1, 3], hat: [.5, 1.5, 2.5, 3.5], cowbell: [0, 1, 2, 3], bass: [[0, 0, .4], [.5, 12, .35], [1, 0, .4], [1.5, 7, .35], [2, 0, .4], [2.5, 12, .35], [3, 7, .4], [3.5, 12, .35]], comp: ['keys', [.5, 1.5, 2.5, 3.5], .16], lead: 'trumpet', up: 12,
    tune: [[[0, 2, .4], [.5, 3, .4], [1.5, 4, .45], [2.5, 3, .4], [3, 2, .65]], [[0, 3, .4], [.5, 2, .4], [1.5, 1, .5], [2.5, 2, .4], [3, 3, .65]], [[0, 2, .4], [.5, 3, .4], [1, 4, .45], [2, 3, .4], [3, 2, .7]], [[0, 1, .4], [.5, 2, .4], [1.5, 3, .45], [2.5, 4, .45], [3, 3, .7]]] },
  // 拉丁天后舞 (latin): warm Bossa-Reggaeton pop (Am–Dm–G–C), dembow snare, lush conga + 3-2 clave + shaker, syncopated piano & nylon-like pluck melody.
  latin: { chords: [[57, 60, 64], [62, 65, 69], [55, 59, 62], [60, 64, 67]], kick: [0, 1, 2, 3], snare: [.75, 1.5, 2.75, 3.5], shaker: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], clave: [0, 1.5, 3], conga: [[0, 'open'], [1.5, 'slap'], [2.5, 'low'], [3.5, 'open']], bass: [[0, 0, .6], [1.5, 7, .5], [2.5, 0, .4], [3, 12, .5]], comp: ['piano', [0, 1.5, 2.5, 3.5], .26], lead: 'pluck', up: 12,
    tune: [[[0, 2, .45], [.75, 3, .45], [1.5, 2, .5], [2.5, 1, .45], [3, 0, .7]], [[0, 1, .45], [.75, 2, .45], [1.5, 3, .6], [3, 2, .7]], [[0, 2, .45], [.75, 1, .45], [1.5, 2, .5], [2.5, 3, .45], [3, 2, .7]], [[0, 3, .45], [1, 2, .45], [1.75, 1, .55], [3, 2, .75]]] },
  // 冷酷 DJ 卡點舞 (club): icy 128 BPM Bass House (Fm–Db–Bbm–C), heavy four-on-the-floor kick, cowbell & 16th hats, rubbery synth bass, dark pad & edgy synth-reed stabs.
  club: { chords: [[65, 68, 72], [61, 65, 68], [58, 61, 65], [60, 64, 67]], kick: [0, 1, 2, 3], snare: [1, 3], hat: [.5, 1.5, 2.5, 3.5], cowbell: [.75, 2.75], bass: [[0, 0, .4], [.5, 0, .35], [1.5, 12, .35], [2, 0, .4], [2.5, 7, .35], [3.25, 12, .35]], comp: ['pad', [0, 2], 1.6], lead: 'reed', up: 0,
    tune: [[[0, 0, .35], [.75, 2, .35], [1.5, 1, .35], [2.5, 0, .45], [3, 2, .45]], [[0, 2, .35], [.75, 1, .35], [2, 0, .6], [3, 1, .5]], [[0, 0, .35], [.5, 1, .3], [1.5, 2, .4], [2.5, 3, .4], [3, 2, .5]], [[0, 2, .4], [1, 1, .4], [2, 0, .45], [3, 2, .55]]] },
  // 敦煌飛天舞 (dunhuang): ethereal D-minor pentatonic Silk Road electro-folk (Dm–Bb–C–Am), deep slow boom kick, temple bells, pipa-like pluck arpeggio, clave & atmospheric pad.
  dunhuang: { chords: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 60, 64]], kick: [0, 2], snare: [2], shaker: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], clave: [1, 3], bass: [[0, 0, 1.6], [2, 7, 1.5]], comp: ['pad', [0], 3.8], arp: [0, 1, 2, 3, 2, 1, 0, 1], lead: 'bell', up: 12,
    tune: [[[0, 2, .9], [1.5, 3, .7], [2.5, 2, 1.2]], [[0, 1, .9], [1.5, 2, .7], [2.5, 3, 1.2]], [[0, 3, .9], [1.5, 2, .7], [2.5, 1, 1.2]], [[0, 2, .9], [1.5, 1, .7], [2.5, 0, 1.3]]] },
  // 艦長女團舞 (captain): sleek 122 BPM K-pop naval electro-pop anthem (Em–C–G–B), punchy kick/snare, crisp clave & block accents, electric keys + arpeggiated synth & bold brass hook.
  captain: { chords: [[64, 67, 71], [60, 64, 67], [55, 59, 62], [59, 63, 66]], kick: [0, 1, 2, 3], snare: [1, 3], hat: [.5, 1.5, 2.5, 3.5], clave: [.5, 2.5], block: [1.5, 3.5], bass: [[0, 0, .42], [.75, 0, .34], [1.5, 12, .34], [2, 0, .42], [2.75, 7, .34], [3.5, 12, .34]], comp: ['keys', [0, 2], .35], arp: [0, 2, 1, 3, 2, 1, 3, 2], lead: 'brass', up: 12,
    tune: [[[0, 2, .4], [.5, 3, .35], [1.5, 2, .4], [2, 1, .5], [3, 2, .6]], [[0, 3, .4], [.75, 2, .35], [1.5, 1, .45], [2.5, 2, .6]], [[0, 2, .4], [.5, 4, .4], [1.5, 3, .4], [2.5, 2, .5], [3, 1, .6]], [[0, 1, .45], [1, 2, .45], [2, 3, .45], [3, 2, .65]]] },
  // 深情抒情舞 (lyrical): sweeping 96 BPM Celtic-orchestral ballad (E–B–A–B), gentle ballad drums, harp arpeggios, warm piano chords & soaring bell flute melody.
  lyrical: { chords: [[64, 68, 71], [59, 63, 66], [57, 61, 64], [59, 63, 66]], kick: [0, 2.5], snare: [2], shaker: [0, 1, 2, 3], bass: [[0, 0, 1.8], [2, 7, 1.8]], comp: ['piano', [0, 1, 2, 3], .85], arp: [0, 1, 2, 3, 2, 1, 2, 3], lead: 'bell', up: 12,
    tune: [[[0, 2, 1.4], [1.5, 3, .6], [2.5, 2, 1.4]], [[0, 1, 1.4], [1.5, 2, .6], [2.5, 3, 1.4]], [[0, 3, 1.4], [1.5, 4, .6], [2.5, 2, 1.4]], [[0, 2, 1.2], [1.5, 1, .8], [2.5, 0, 1.4]]] },
});

/** The notes of a dance's music, as plain data: [{ at, kind, ... }]; at is seconds from the start. */
export function cheerScore(style, seconds) {
  const time = danceTime(style, seconds), band = BANDS[style]; if (!time || !band) return [];
  const out = [], end = seconds - .05, { beat } = time, late = b => (Math.abs(b % 1 - .5) < .01 ? (band.swing || 0) : 0), chordAt = bar => band.chords[bar % band.chords.length];
  const push = (b, kind, extra = {}) => { const at = (b + late(b)) * beat; if (at >= 0 && at < end) out.push({ at, kind, ...extra }); }, note = (n, len, more = {}) => ({ note: n, length: len * beat, ...more });
  for (const b of [0, .25, .5, .75]) push(b, 'snare', { gain: .35 + b * .6 }); // the pick-up
  let bar = 0;
  for (const part of time.parts) {
    const from = part.at, chord = chordAt(bar), tone = i => chord[i % chord.length] + 12 * Math.floor(i / chord.length);
    if (part.name === 'end') {
      const last = band.chords[0]; for (const n of [...last, last[0] + 12]) push(from, 'stab', note(n, 1.5)); push(from, band.tuba ? 'tuba' : 'bass', note(last[0] - (band.tuba ? 12 : 24), 1.4)); push(from, 'kick'); push(from, 'snare'); if (style === 'strikeout') { push(from + 1, 'block'); push(from + 1.5, 'block'); }
      continue;
    }
    const inBar = b => b < part.counts, fills = part.name === 'fill';
    for (const kind of ['kick', 'snare', 'hat', 'shaker', 'cowbell', 'block', 'clave']) for (const b of band[kind] || []) if (inBar(b)) push(from + b, kind, kind === 'cowbell' && b % 2 ? { gain: .6 } : {});
    for (const [b, how] of band.conga || []) if (inBar(b)) push(from + b, 'conga', { how });
    for (const [b, up, len] of band.bass || []) if (inBar(b)) push(from + b, 'bass', note(chord[0] - 24 + up, len));
    for (const [b, up, len] of band.tuba || []) if (inBar(b)) push(from + b, 'tuba', note(chord[0] - 12 - (chord[0] > 60 ? 12 : 0) + up, len));
    if (band.comp) for (const b of band.comp[1]) if (inBar(b)) for (const n of chord) push(from + b, band.comp[0], note(n, Math.min(band.comp[2], part.counts - b)));
    if (band.arp) band.arp.forEach((i, k) => { if (inBar(k / 2)) push(from + k / 2, 'pluck', note(tone(i) + 12, .4, { gain: .55 })); });
    if (fills) { for (const b of [1, 1.25, 1.5, 1.75]) push(from + b, 'snare', { gain: .4 + (b - 1) * .6 }); continue; }
    for (const [b, i, len] of band.tune[bar % band.tune.length]) push(from + b, band.lead, note(tone(i) + band.up, len));
    bar++;
  }
  for (const { at, sound } of danceHits(style, seconds)) { if (at >= end) continue; if (sound === 'stab') { const part = time.parts.filter(p => p.at * beat <= at + 1e-6 && p.counts === 4).length; if (time.parts.at(-1).at * beat <= at + 1e-6) continue; for (const n of chordAt(Math.max(0, part - 1))) out.push({ at, kind: 'stab', note: n + 12, length: .3 * beat }); } else out.push({ at, kind: sound }); }
  return out.sort((a, b) => a.at - b.at);
}

// One sound, starting at t (s) on ctx's clock, into out. noise: a second of it, made once. Returns what has to be stopped.
function sound(ctx, noise, out, n, t) {
  const env = (g, peak, attack, decay) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * (n.gain ?? 1), t + attack); g.gain.exponentialRampToValueAtTime(.001, t + attack + decay); };
  const node = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); return o; }, filter = (type, freq) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); return f; };
  const hiss = (filterType, freq, peak, decay, to = null, attack = .002) => {
    const s = ctx.createBufferSource(); s.buffer = noise; const f = filter(filterType, freq); if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = ctx.createGain(); env(g, peak, attack, decay); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + attack + decay + .05); return s;
  };
  const ping = (type, freq, peak, decay, to = null) => { const o = node(type, freq); if (to) o.frequency.exponentialRampToValueAtTime(to, t + Math.min(.12, decay)); const g = ctx.createGain(); env(g, peak, .002, decay); o.connect(g).connect(out); o.start(t); o.stop(t + decay + .05); return o; };
  // A held note: how bright it opens and closes, how it starts.
  const tone = (type, freq, peak, open, close, attack = .015, release = .06) => { const o = node(type, freq), f = filter('lowpass', open * .6), g = ctx.createGain(), long = Math.max(attack + .02, n.length), p = peak * (n.gain ?? 1); f.frequency.linearRampToValueAtTime(open, t + attack * 2); f.frequency.linearRampToValueAtTime(close, t + long);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p, t + attack); g.gain.setValueAtTime(p * .85, t + Math.max(attack + .01, long - release)); g.gain.linearRampToValueAtTime(0, t + long); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + long + .02); return o; };
  const f = n.note ? NOTE(n.note) : 0;
  switch (n.kind) {
    case 'kick': return [ping('sine', 150, .95, .24, 48), ping('triangle', 320, .18, .05, 120)];
    case 'snare': return [hiss('highpass', 1400, .4, .13), ping('triangle', 210, .16, .08, 160)];
    case 'clap': return [hiss('bandpass', 1500, .75, .09), hiss('bandpass', 1700, .55, .13)];
    case 'hat': return [hiss('highpass', 7500, .15, .045)];
    case 'shaker': return [hiss('bandpass', 6200, .09, .05, null, .012)];
    case 'crash': return [hiss('highpass', 4200, .36, 1.3), ping('sine', 150, .8, .26, 48)];
    case 'block': return [ping('triangle', 1100, .4, .055)];
    case 'clave': return [ping('triangle', 2350, .3, .05), ping('sine', 2350, .2, .06)];
    case 'cowbell': return [ping('square', 562, .07, .11), ping('square', 845, .06, .11)];
    case 'conga': return n.how === 'slap' ? [hiss('bandpass', 1900, .3, .05), ping('sine', 330, .25, .07)] : [ping('sine', n.how === 'low' ? 205 : 290, .42, .17, n.how === 'low' ? 178 : 262)];
    case 'snap': return [hiss('bandpass', 2600, .8, .045), ping('triangle', 1750, .14, .035)];
    case 'pop': return [ping('sine', 420, .34, .09, 900)];
    case 'sweep': return [hiss('bandpass', 700, .2, .55, 5200, .18)];
    case 'whoosh': return [hiss('bandpass', 2600, .32, .22, 600, .06)];
    case 'crack': return [hiss('highpass', 900, .9, .07), ping('triangle', 900, .5, .09, 420)];
    case 'bass': return [tone('sawtooth', f, .26, 900, 300, .008), ping('sine', f, .35, Math.max(.08, n.length))];
    case 'tuba': return [tone('square', f, .3, 620, 380, .02), ping('sine', f, .25, Math.max(.08, n.length))];
    case 'keys': return [tone('triangle', f, .13, 3000, 1200, .005)];
    case 'piano': return [ping('triangle', f, .15, .26), ping('sine', f * 2, .05, .16)];
    case 'pad': { const a = tone('sawtooth', f, .05, 1100, 700, .22, .3), b = tone('sawtooth', f * 1.006, .05, 1100, 700, .22, .3); return [a, b]; }
    case 'pluck': return [tone('sawtooth', f, .12, 3200, 700, .004), ping('triangle', f, .12, .2)];
    case 'bell': return [ping('sine', f, .17, Math.min(1.4, n.length + .3)), ping('sine', f * 3, .04, .25)];
    case 'reed': return [tone('square', f, .1, 1500, 1100, .025)];
    case 'trumpet': return [tone('sawtooth', f, .13, 3400, 2200, .03), tone('sawtooth', f * 1.003, .06, 2600, 1800, .04)];
    case 'brass': return [tone('sawtooth', f, .085, 2600, 1500, .02)];
    case 'stab': return [tone('sawtooth', f, .11, 3600, 900, .008)];
    default: return [];
  }
}
const makeNoise = ctx => { const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; return noise; };
/** The whole score into any audio context at once (scripts/dance-sheet.mjs makes a dance's film with it); as loud as the app plays it. */
export function playScore(ctx, out, score, { volume = VOLUME } = {}) { const noise = makeNoise(ctx), g = ctx.createGain(), squash = ctx.createDynamicsCompressor(); g.gain.value = volume; g.connect(squash).connect(out); for (const n of score) sound(ctx, noise, g, n, n.at + .001); }
const VOLUME = .42, AHEAD = 6 /* s of music laid on the clock */, FEED = 2000 /* ms between two looks */;

/** Plays cheers; start(style, seconds) → stops what was playing first. */
/** shared(): the page's one audio clock (devices/sound-out/music.js); without it (a test) it makes its own. */
export function createCheerMusic({ AudioContextImpl = globalThis.AudioContext || globalThis.webkitAudioContext, volume = VOLUME, shared = null, wake = null /* the page's one clock is started by its owner */ } = {}) {
  let ctx = null, master = null, playing = null, noise = null, muted = false, held = null;
  function context() {
    if (!shared && !AudioContextImpl) return null;
    if (!ctx || (shared && !playing && ctx !== shared())) { // or the page's clock is another one since (music.js renew)
      // Not navigator.audioSession.type = 'playback' (it would make the silent switch not mute this):
      // on iPhone it is the whole page's audio, and 'playback' stops the microphone.
      ctx = shared ? shared() : new AudioContextImpl();
      if (!ctx) return null;
      const squash = ctx.createDynamicsCompressor(); squash.connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = muted ? 0 : volume; master.connect(squash);
      noise = makeNoise(ctx);
    }
    if (!['running', 'closed'].includes(ctx.state)) { if (wake) wake(); else ctx.resume().catch(() => {}); }
    return ctx;
  }
  function stop() {
    if (!playing || !ctx) { playing = null; return; }
    const { out, sources, timer } = playing, now = ctx.currentTime; clearInterval(timer);
    out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(out.gain.value, now); out.gain.linearRampToValueAtTime(0, now + .15);
    for (const s of sources) { try { s.stop(now + .2); } catch { /* already stopped */ } }
    setTimeout(() => out.disconnect(), 400);
    playing = null;
  }
  function start(style, seconds, { from = 0 } = {}) {
    stop();
    held = null; // a new cheer: nothing waits to go on
    if (muted) return false;
    const score = cheerScore(style, seconds).filter(n => n.at >= from);
    if (!score.length || !context()) return false;
    const out = ctx.createGain(); out.connect(master);
    const t0 = ctx.currentTime + .03 - from; const sources = []; let next = 0;
    // A long dance has a thousand notes: not all at once, but always the next AHEAD seconds.
    const feed = () => { for (; next < score.length && t0 + score[next].at < ctx.currentTime + AHEAD; next++) sources.push(...sound(ctx, noise, out, score[next], Math.max(ctx.currentTime, t0 + score[next].at))); if (next >= score.length) clearInterval(playing?.timer); };
    feed(); playing = { style, seconds, out, sources, began: ctx.currentTime - from, since: performance.now() - from * 1000, timer: null };
    if (next < score.length) { playing.timer = setInterval(feed, FEED); playing.timer?.unref?.(); }
    wake?.(); // now that there is something to play (floor.js: a clock that runs is left alone)
    return true;
  }
  // A tap: make and wake the audio clock inside it (issue 227). iPhone starts an AudioContext only in a
  // tap; a dance started by voice made it outside one, and the cheer music stayed silent.
  function prime() { const c = context(); return Boolean(c && c.state === 'running'); }
  // The sound wish (media-wish.js): off silences at once; resume() wakes a clock the system suspended.
  function setMuted(on) { muted = Boolean(on); if (muted) { held = null; stop(); } if (master && ctx) master.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime); }
  function resume() {
    if (held) { const h = held; held = null; start(h.style, h.seconds, { from: h.at }); return null; }
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') return wake ? wake() : ctx.resume().catch(() => {});
    return null;
  }
  // The page's clock runs again after a call stopped it, or is another one (music.js onClock): she danced on meanwhile, so the music goes on where she is now.
  function sync() {
    if (!playing || !shared) return; const { style, seconds, since, began } = playing, at = (performance.now() - since) / 1000;
    if (ctx === shared() && Math.abs(ctx.currentTime - began - at) < .3) return;
    stop(); if (at < seconds) start(style, seconds, { from: at });
  }
  // Everything is paused (pause.js): the music stops where it is and goes on from there. On the shared clock it
  // stops its own notes and remembers the place (stopping the clock would stop a show's music with it, and the
  // clock's keeper would start it again at once); on a clock of its own it stops the clock.
  function suspend() {
    if (shared) { if (playing && ctx) { held = { style: playing.style, seconds: playing.seconds, at: Math.max(0, ctx.currentTime - playing.began) }; stop(); } return null; }
    if (ctx && ctx.state === 'running') return ctx.suspend().catch(() => {});
    return null;
  }
  return { start, stop() { held = null; stop(); } /* also what waits for the end of a pause */, prime, sync, setMuted, resume, suspend, get muted() { return muted; },
    /** A cheer is on: the clock must run for it. */ get wants() { return Boolean(held || (playing && ctx && ctx.currentTime - playing.began < playing.seconds)); },
    get state() { return ctx?.state || 'none'; }, get playing() { return playing?.style || null; }, get held() { return held?.style || null; } };
}
