// What the sound check on the phone may not call a fault (0.20.15 on the OnePlus, 2026-12-23), and what it still must.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, coveredByHer, onlyBass, silentGaps, voicedSeconds, volumeByHand } from '../scripts/sound-check.mjs';

const show = (...lost) => { const blocks = Array.from({ length: 60 }, (_, i) => ({ at: i / 2, loud: true, found: !lost.includes(i / 2) })); return { blocks, missing: lost }; };
test('issue 1636 the half second of music her line begins over (第 11 關, 22 s) is not a gap; one with no line of hers is', () => {
  const her = [{ start: 22.15, end: 24.4 }];
  assert.deepEqual(coveredByHer(show(22), her), { missing: [], covered: [22] });
  assert.deepEqual(coveredByHer(show(22), []), { missing: [22], covered: [] });
  assert.deepEqual(coveredByHer(show(10), her), { missing: [10], covered: [] });
});
test('issue 1636 music gone for a second or more is a gap, her voice there or not', () => {
  assert.deepEqual(coveredByHer(show(22, 22.5), [{ start: 22, end: 25 }]).missing, [22, 22.5]);
  assert.deepEqual(coveredByHer(show(0, 29.5), [{ start: 0, end: 30 }]).missing, [0, 29.5]); // nothing before or after to tell by
});
test('issue 1636 a pause at a comma is part of her line; a line that breaks off is short', () => {
  const v = n => Array(n).fill(-30), quiet = n => Array(n).fill(-70);
  assert.equal(voicedSeconds([...quiet(3), ...v(7), ...quiet(5), ...v(8), ...quiet(9)], -56), 2);
  assert.equal(voicedSeconds([...quiet(3), ...v(7), ...quiet(22)], -56), .7);
  assert.equal(voicedSeconds([...v(5), ...quiet(12), ...v(5)], -56), 1); // 1.2 s of nothing in it is not a comma
  assert.equal(voicedSeconds(quiet(30), -56), 0);
});
test('issue 1636 a half second of the song that is almost only bass (第 6 關, 24 s) is not a gap; any other, or two in a row, is', () => {
  const song = (faint, ...lost) => { const s = show(...lost); for (const b of s.blocks) b.faint = faint.includes(b.at); return s; };
  assert.deepEqual(onlyBass(song([24, 24.5], 24)), { missing: [], faint: [24] });
  assert.deepEqual(onlyBass(song([], 24)), { missing: [24], faint: [] });
  assert.deepEqual(onlyBass(song([24, 24.5], 24, 24.5)).missing, [24, 24.5]);
  assert.deepEqual(onlyBass(song([29.5], 29.5)).missing, [29.5]); // nothing after it to tell by
});
test('issue 1636 the song tells which half seconds are almost only bass', () => {
  const RATE = 16000; let seed = 1; const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
  // 4 s of music, its third second a 200 Hz tone alone, just as loud.
  const s = Float32Array.from({ length: 4 * RATE }, (_, i) => i >= 2 * RATE && i < 3 * RATE ? .4 * Math.sin(2 * Math.PI * 200 * i / RATE) : .4 * noise());
  const { blocks } = compare(s, s); assert.deepEqual(blocks.filter(b => b.faint).map(b => b.at), [2]); // 2.5 s: its last frame already holds the music after
  assert.ok(blocks.every(b => b.loud));
});
test('issue 1636 a gap of 1 s in the music is reported, wherever it is; the song\'s own pauses are not; a take too quiet says so', () => {
  const RATE = 16000; let seed = 1; const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
  // 12 s of music: a beat every half second, .15 s long, soft between; from 8 s to 9 s the song itself is silent.
  const song = Float32Array.from({ length: 12 * RATE }, (_, i) => { const t = i / RATE; return noise() * (t >= 8 && t < 9 ? 0 : t % .5 < .15 ? .5 : .02); });
  const take = (cutAt, level = .2) => Float32Array.from({ length: 16 * RATE }, (_, i) => { const t = i / RATE - 2; return noise() * .001 + (t >= 0 && t < 12 && !(t >= cutAt && t < cutAt + 1) ? song[Math.round(t * RATE)] * level : 0); });
  assert.deepEqual(silentGaps(song, take(-9), 2).gaps, []);
  for (const at of [1, 3.3, 5.6, 10.2]) { const { gaps } = silentGaps(song, take(at), 2); assert.equal(gaps.length, 1, `cut at ${at} s`); assert.ok(gaps[0].at < at + 1 && gaps[0].at + gaps[0].long > at + .8, JSON.stringify(gaps)); }
  assert.ok(silentGaps(song, take(-9), 2).overRoom > 15); assert.ok(silentGaps(song, take(-9, .003), 2).overRoom < 15);
});

test('issue 1636 the volume turned by hand during the run is said, not taken for faint music; one not read says nothing', () => {
  const at = now => ({ now, most: 25 });
  assert.equal(volumeByHand(at(12), at(4)), '12 to 4 of 25');
  assert.equal(volumeByHand(at(12), at(12)), null);
  assert.equal(volumeByHand(null, at(4)), null);
  assert.equal(volumeByHand(at(12), null), null);
});
