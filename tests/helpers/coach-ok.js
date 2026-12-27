import { inspectGLBBytes } from '../../src/coach/model/glb-file.js';
import { wristNotches } from './wrist.js';
import { bellyDepth } from './belly.js';
import { slimness } from './slim.js';
import { earSpread } from './ears.js';
import { armBumps, elbowBlend, jointBlend, armSection, armCorners } from './arms.js';
import { CHIN_TURN, chinPatches, faceNormalRoughness } from './face-light.js';

// #2116: keep download size and the mesh processed every frame at or below the
// shipped, reduced Luna. These are production checks, not limits on personal imports.
export const COACH_LIMITS = Object.freeze({ bytes: 12471000, triangles: 190259 });

export function coachBudget(bytes, triangles) {
  return [
    { id: 'bytes', what: 'GLB file size (' + (bytes / 1e6).toFixed(2) + ' MB)', value: bytes, limit: '<= ' + COACH_LIMITS.bytes, ok: bytes <= COACH_LIMITS.bytes },
    { id: 'triangles', what: 'triangles in all mesh primitives', value: triangles, limit: '<= ' + COACH_LIMITS.triangles, ok: triangles <= COACH_LIMITS.triangles },
  ];
}

// "The coach's GLB is OK": every rule a coach model must meet before it is released, measured on the model's own
// mesh and skin (no rendering). One list, used by tests/coach-ok.test.js, scripts/glb-ok.mjs and the release test;
// docs/COACH_GLB_OK.md says what each rule is for. A rule is { id, what, value, limit, ok }.
export function coachOk(model, file) {
  const data = file.byteLength === file.buffer.byteLength ? file.buffer : file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const rows = coachBudget(file.byteLength, inspectGLBBytes(data).triangles);
  const add = (id, what, value, limit, ok) => rows.push({ id, what, value, limit, ok: !!ok });
  const w = wristNotches(model), s = slimness(model), a = armBumps(model), e = elbowBlend(model), c = armSection(model);
  const belly = bellyDepth(model), ear = earSpread(model);
  const k4 = armCorners(model), face = faceNormalRoughness(model);
  add('face-light', 'lower face: mean angle between neighbouring normals, degrees (no creases under a side light)', face, '< 3', face < 3);
  const chin = chinPatches(model);
  if (chin !== null) add('chin-light', `under the chin: edges whose normals turn more than ${CHIN_TURN} degrees a millimetre (no ragged patch under a side light)`, chin, '0', chin === 0);
  for (const k of ['Left', 'Right']) add(`wrist-${k}`, `${k} wrist: deepest notch in the outline, mm`, w[k].mm, '< 4', w[k].mm < 4);
  add('bust', 'bust: height of its most forward point, share of her height (lifted, not drooping)', s.bust, '> 0.697', s.bust > 0.697);
  add('belly', 'belly: front to back at the waist, share of her height', belly, '< 0.115', belly < 0.115);
  add('crotch', 'crotch: its height, share of her height (not a long trunk on short legs)', s.crotch, '> 0.45', s.crotch > 0.45);
  add('hips', 'hips: widest from side to side, share of her height', s.hips, '< 0.215', s.hips < 0.215);
  add('calf', 'calf: one leg\'s width at 18 % of her height, share of her height', s.calf, '< 0.053', s.calf < 0.053);
  add('back', 'upper back behind the small of the back, share of her height', s.back, '< 0.015', s.back < 0.015);
  add('ears', 'ears: width over the ears / width of the face in front', ear, '< 1.13', ear < 1.13);
  const knee = jointBlend(model, 'UpLeg', 'Leg', 'Foot');
  for (const k of ['Left', 'Right']) add(`knee-${k}`, `${k} knee: shin's share of the skin 2 cm before / past the joint`, `${knee[k].before} / ${knee[k].after}`, 'past > 0.7, the two sum to 1 ± 0.1', knee[k].after > 0.7 && Math.abs(knee[k].before + knee[k].after - 1) < 0.1);
  for (const k of ['Left', 'Right']) {
    add(`arm-round-${k}`, `${k} upper arm: section, front-to-back / up-and-down`, c[k].ratio, '0.87 – 1.15', c[k].ratio > 0.87 && c[k].ratio < 1.15);
    add(`arm-corners-${k}`, `${k} upper arm: outline's furthest / nearest distance from the section's middle (no corners)`, k4[k], '< 1.3', k4[k] < 1.3);
    add(`arm-girth-${k}`, `${k} upper arm: girth of the section, cm (not a stick, not heavy)`, +(Math.PI * (c[k].thick_cm + c[k].deep_cm) / 2).toFixed(1), '23 – 26.5', Math.PI * (c[k].thick_cm + c[k].deep_cm) / 2 > 23 && Math.PI * (c[k].thick_cm + c[k].deep_cm) / 2 < 26.5);
    add(`forearm-${k}`, `${k} forearm's outline / upper arm's`, a[k].forearm, '< 0.89', a[k].forearm < 0.89);
    add(`arm-even-${k}`, `${k} arm: largest bump along the arm, mm`, a[k].mm, '< 5.5', a[k].mm < 5.5);
    add(`elbow-${k}`, `${k} elbow: forearm's share of the skin 2 cm before / past the joint`, `${e[k].before} / ${e[k].after}`, 'past < 0.88, the two sum to 1 ± 0.08', e[k].after < 0.88 && Math.abs(e[k].before + e[k].after - 1) < 0.08);
  }
  return rows;
}
