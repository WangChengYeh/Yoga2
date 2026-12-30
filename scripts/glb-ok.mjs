import { releaseLegs } from '../tools/coach-glb/leg-release/gate.mjs';
// Is this coach GLB OK?  node scripts/glb-ok.mjs [path/to.glb]   (default: public/models/luna-v2.glb)
// Prints every rule of docs/COACH_GLB_OK.md with what was measured; exits 1 if any rule is not met.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadCharacter } from '../tests/helpers/character.js';
import { coachOk } from '../tests/helpers/coach-ok.js';
import { skinCheck, skinBad } from '../tests/helpers/skin-check.js';
import { backFlaps } from '../tests/helpers/back-top.js';
import { BENT_HEAD, bentBody, bentCells, waitingFor, whose, whoseText, worseText } from '../tests/helpers/bent-body.js';
import { FACE_HEAD, faceCells, faceDepth, faceWaiting } from '../tests/helpers/face-depth.js';
import { worseThanNow } from '../tests/helpers/luna-now.js';
import { cells, comparable, HEAD, realBody } from '../tests/helpers/real-body.js';

const path = process.argv[2] || 'public/models/luna-v2.glb';
const file = readFileSync(path);
const rows = coachOk(await loadCharacter(path), file);
const holds = await skinCheck(path);
const problems = skinBad(holds);
rows.push({ id: 'skin', value: holds.length + ' holds', limit: 'no hip, knee or ankle failures', ok: holds.length > 0 && problems.length === 0, what: problems.join('\n  ') || 'skin in every distinct lesson hold (#2060)' });
// the clothes are painted on the texture: Node has no JPEG decoder, so these two run only where jpeg-js is installed
// (the release test measures them in Chrome)
const jpeg = await import('jpeg-js').then(m => m.default || m, () => null);
if (jpeg) {
  const t = await backFlaps(file, d => jpeg.decode(d, { maxMemoryUsageInMB: 1024 }));
  rows.push({ id: 'top-back', what: 'top: share of the back\'s sides painted as the top (racerback)', value: t.topShare, limit: '< 0.15', ok: t.topShare < 0.15 });
  rows.push({ id: 'top-hem', what: 'top: hem height front / back, m', value: `${t.hemFront} / ${t.hemBack}`, limit: 'both < 1.073, within 0.005', ok: t.hemFront < 1.073 && t.hemBack < 1.073 && Math.abs(t.hemFront - t.hemBack) < 0.005 });
} else rows.push({ id: 'top', what: 'top: racerback and level hem', value: 'not measured here (needs jpeg-js; the release test measures it in Chrome)', limit: '', ok: true });
const pad = (s, n) => String(s).padEnd(n);
console.log(path);
for (const r of rows) console.log(`${r.ok ? ' ok ' : 'FAIL'}  ${pad(r.id, 18)} ${pad(r.value, 14)} ${pad(r.limit, 38)} ${r.what}`);
// every part beside real women (docs/REAL_BODY.md): outside the range and not one already known on Luna is a rule not met
const real = comparable(path) ? realBody(await loadCharacter(path), file, jpeg && (d => jpeg.decode(d, { maxMemoryUsageInMB: 1024 }))) : [];
console.log(real.length ? `\n和真人比，毫米：${HEAD.join(' ｜ ')}` : '\n和真人比：不比，真人數字都是女性的');
for (const r of real) console.log(`${{ ok: ' ok ', FAIL: 'FAIL', wait: 'wait' }[r.state] || ' -- '}  ${pad(r.id, 18)} ${cells(r).join(' ｜ ').replaceAll('**', '')}`);
// the outline of the knees, calves and seat, standing and at every hold
const places = {}, bent = comparable(path) ? bentBody(await loadCharacter(path), { waiting: waitingFor(file), places }) : [];
if (bent.length) console.log(`\n站著、彎著的外形：${BENT_HEAD.slice(0, 6).join(' ｜ ')}`);
for (const r of bent) console.log(`${{ ok: ' ok ', FAIL: 'FAIL', wait: 'wait' }[r.state] || ' -- '}  ${pad(r.id, 18)} ${bentCells(r).slice(0, 6).join(' ｜ ')}`);
if (bent.some((r) => r.state === 'FAIL' || r.state === 'wait')) for (const w of whose(bent, bentBody(await loadCharacter(path), { easeSkin: false }))) console.log(`      ${whoseText(w)}`);
// every place at every hold beside the Luna of today: clearly worse is a rule not met, inside the range of real women or not
const luna = bent.length && !/[\\/]coaches[\\/]/.test(path), worse = luna ? worseThanNow(createHash('sha256').update(file).digest('hex'), places) : [];
if (luna) console.log(worse.length ? '\n比現在的 Luna 明顯變差：' : '\n跟現在的 Luna 比：沒有明顯變差的地方');
for (const w of worse) console.log(`FAIL  ${worseText(w)}`);
// how deep her face is, and whether the light can show it
const face = faceDepth(await loadCharacter(path), faceWaiting(file));
if (face.length) console.log(`\n${FACE_HEAD.join(' ｜ ')}`);
for (const r of face) console.log(`${{ ok: ' ok ', FAIL: 'FAIL', wait: 'wait' }[r.state]}  ${pad(r.id, 18)} ${faceCells(r).join(' ｜ ')}`);
const waits = [...real, ...bent, ...face].filter(r => r.state === 'wait').length;
if (waits) console.log(`${waits} part(s) known to be outside the range, waiting for the fix`);
// Release checks use the shipping pose code, never the Body Lab preview.
const legs = await releaseLegs(path, 'test-results/leg-release');
console.log('Leg profile', legs.status, legs.frames, 'frames,', legs.meshChecks, 'mesh records,', legs.issues.length, 'review items. See test-results/leg-release/leg-release.json');
const bad = Number(legs.status !== 'PASS') + rows.filter(r => !r.ok).length + [...real, ...bent, ...face].filter(r => r.state === 'FAIL').length + worse.length;
console.log(bad ? `${bad} rule(s) not met` : 'the coach\'s GLB is OK');
process.exit(bad ? 1 : 0);
