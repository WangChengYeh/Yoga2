import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
test('issue 2656: the wrestler and her foe stand still until each cut, not flown to the next place in the picture before it', async () => {
  const { KA, KB, E, moment } = await import('../src/shows/wrestle/timeline.js');
  const at = (keys, t) => { const [p, n, lin, u] = moment(keys, t), k = n[2].snap ? u : u; return ['x', 'z'].map(a => p[2][a] + (n[2][a] - p[2][a]) * k); }, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const cut of [21.2, E.win]) for (const keys of [KA, KB]) for (let t = cut - .2; t < cut - .002; t += 1 / 120) assert.ok(far(at(keys, t), at(keys, t + 1 / 120 < cut - .001 ? t + 1 / 120 : t)) < .06, `${cut}: ${t}`);
});
test('issue 2656: 沙灘排球 counts what was played here: 1, then 2; the rally that is cut out is not in the score', async () => {
  const { POINTS, CUTS } = await import('../src/shows/beach/timeline.js'); assert.equal(POINTS.filter(p => CUTS.some(([a, b]) => p >= a && p < b)).length, 2); assert.match(read('shows/beach.js'), /POINTS\.filter\(\(p\) => t > p \+ \.2 && CUTS\.some/);
});
test('issue 2656: 夜市格鬥 begins with the two of them and has one cut at 15.9 s; the robots\' camera stays; the street has a town round it in every quality', async () => {
  const fight = read('shows/fighter.js'), shots = [...fight.slice(fight.indexOf('const SHOTS = ['), fight.indexOf('let upright')).matchAll(/^ {2}\[([\d.]+)(?: -|,)/gm)].map(m => Number(m[1])), { timeline, SECONDS } = await import('../src/shows/fighter/timeline.js');
  assert.match(fight, /const SHOTS = \[\n {2}\[0, null\]/); const seen = []; for (let s = 0; s < SECONDS; s += 1 / 60) { const t = timeline(s); let i = 0; while (i < shots.length - 1 && t >= shots[i + 1]) i++; if (seen.at(-1)?.i !== i) seen.push({ i, s }); }
  for (let k = 1; k < seen.length; k++) assert.ok(seen[k].s - seen[k - 1].s > .5, `two cuts at ${seen[k].s.toFixed(2)} s`);
  assert.equal(new Set([...read('shows/robots.js').matchAll(/camera: (\w+|\{[^}]*\})/g)].map(m => m[1])).size, 2); const street = read('venues/street.js'); assert.match(street, /Yoga2StreetTown/); assert.ok(street.indexOf('Yoga2StreetTown') < street.indexOf('if (!low)'));
});
test('issue 2150: 沙灘排球\'s sunset is one shot: no second one 0.4 s after the cut', async () => {
  const { END, SECONDS, cutAt } = await import('../src/shows/beach/timeline.js'), beach = read('shows/beach.js'), shots = [...beach.slice(beach.indexOf('const SHOTS = ['), beach.indexOf('const camAt')).matchAll(/\[(END \+ [\d.]+|[\d.]+), (?:\(s|wide|\(\) =>)/g)].map(m => (m[1].startsWith('END') ? END + Number(m[1].slice(6)) : Number(m[1])));
  assert.ok(shots.length > 10); const seen = []; for (let s = 0; s < SECONDS; s += 1 / 60) { const t = cutAt(s); let i = 0; while (i < shots.length - 1 && t >= shots[i + 1]) i++; if (seen.at(-1)?.i !== i) seen.push({ i, s }); }
  assert.ok(seen.at(-1).s - seen.at(-2).s > .5 && SECONDS - seen.at(-1).s > 3, `the last shot from ${seen.at(-1).s.toFixed(2)} of ${SECONDS} s`);
});
