import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { sweep } from './sweep.mjs';
import { kneeContacts } from './contact.mjs';
const digest = (v) => createHash('sha256').update(v).digest('hex');
const round = (x) => Math.round(x * 100) / 100;
// Width and depth in bone-local coordinates. Reject clipped cross sections.
// Only the middle span is comparable across all flexion angles.
export function measure(part, raw) {
  const lo = part === 'thigh' ? 35 : 18,
    hi = part === 'thigh' ? 85 : 69;
  const q = raw.slice(lo - 10, hi - 9);
  if (
    q.length !== hi - lo + 1 ||
    q.some((r) => !r || r.length !== 4 || !r.every(Number.isFinite) || r[1] <= r[0] || r[3] <= r[2])
  )
    throw Error('Incomplete ' + part + ' section');
  const sm = q.map((r, i) =>
    r.map((_, k) => {
      let n = 0,
        d = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(q.length - 1, i + 4); j++) {
        const w = Math.exp(-0.5 * ((i - j) / 1.5) ** 2);
        n += w * q[j][k];
        d += w;
      }
      return n / d;
    }),
  );
  const diameter = sm.map(([x, X, z, Z]) => Math.sqrt((X - x) * (Z - z)));
  const peak = diameter.indexOf(Math.max(...diameter));
  let min = Infinity,
    rise = 0,
    bow = 0,
    where = 0;
  for (let i = peak; i < diameter.length; i++) {
    min = Math.min(min, diameter[i]);
    rise = Math.max(rise, diameter[i] - min);
  }
  for (let i = 6; i < sm.length - 6; i++)
    for (let k = 0; k < 4; k++) {
      const d = Math.abs(sm[i][k] - (sm[i - 6][k] + sm[i + 6][k]) / 2);
      if (d > bow) {
        bow = d;
        where = lo + i;
      }
    }
  const mid = sm[50 - lo];
  return {
    peak: lo + peak,
    bow: round(bow),
    where,
    rise: round(rise),
    width: round(mid[1] - mid[0]),
    depth: round(mid[3] - mid[2]),
    taper: round((100 * diameter[hi - lo]) / diameter[50 - lo]),
  };
}
export function collect() {
  const totals = {},
    rows = [];
  return {
    totals,
    rows,
    inspect(id, t, legs) {
      if (legs.length !== 4 || new Set(legs.map(([s, p]) => s + p)).size !== 4)
        throw Error('Missing leg');
      for (const [side, part, bend, ring] of legs) {
        if (!Number.isFinite(bend)) throw Error('Missing bend');
        const m = measure(part, ring);
        rows.push({ id, t, side, part, bend, ...m });
        const key = [id, side, part].join('/');
        const r = (totals[key] ??= { count: 0, bow: 0, rise: 0, depth: 0, width: 0, bend: 0, taper: 0 });
        r.count++;
        for (const k of ['bow', 'rise', 'depth', 'width', 'taper']) r[k] = Math.max(r[k], m[k]);
        r.bend = Math.max(r.bend, bend);
      }
    },
  };
}
// Regression triggers against the C5 trial, not anthropometric recommendations.
export function compare(reference, trial) {
  const review = [];
  for (const key of new Set([...Object.keys(reference), ...Object.keys(trial)])) {
    const a = reference[key],
      b = trial[key];
    if (!a || !b || a.count !== b.count) {
      review.push(key + ' coverage');
      continue;
    }
    for (const [k, limit] of Object.entries({ bow: 2, rise: 2, taper: 5 })) {
      if (b[k] - a[k] >= limit) review.push(key + ' ' + k + ' ' + a[k] + ' -> ' + b[k]);
    }
    for (const k of ['width', 'depth'])
      if (Math.abs(b[k] / a[k] - 1) > 0.05) review.push(key + ' ' + k + ' ' + a[k] + ' -> ' + b[k]);
    if (Math.abs(b.bend - a.bend) > 2) review.push(key + ' angle');
  }
  return review;
}
export async function releaseLegs(file, out) {
  const bucket = collect();
  const photos = await sweep(file, bucket.inspect);
  const json = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)));
  const {
    rows: knees,
    mesh,
    issues,
  } = await kneeContacts(file, json('samples.json'), json('mesh-target.json'));
  const ref = JSON.parse(readFileSync(new URL('target.json', import.meta.url)));
  const review = compare(ref.totals, bucket.totals).concat(issues);
  if (knees.length !== 8 || !bucket.rows.length) throw Error('Incomplete knee audit');
  const failures = knees.filter((k) => k.pairs > 0 || !Number.isFinite(k.fold));
  for (const [i, k] of knees.entries())
    if (k.fold >= ref.knees[i].fold + 10) review.push(k.id + ' ' + k.t + ' ' + k.side + ' fold');
  const model = digest(readFileSync(file));
  const fingerprint = digest(JSON.stringify([model, bucket.rows, mesh, knees, photos, review, ref]));
  const record = JSON.parse(readFileSync(new URL('reviews.json', import.meta.url)))[fingerprint];
  const signed = !!(
    record?.reviewer?.trim() &&
    record?.evidence?.trim() &&
    ['highFlexion', 'realPhotos', 'standing', 'transitions', 'regressions'].every(
      (key) => record[key] === true,
    )
  );
  const status = failures.length ? 'FAIL' : signed ? 'PASS' : 'REVIEW';
  const summary = {
    model,
    fingerprint,
    status,
    meshChecks: mesh.length,
    frames: bucket.rows.length / 4,
    issues: review,
    knees,
    photos,
    reviewer: record?.reviewer,
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, 'mesh.csv'),
    'pose,time_s,region,fold_deg,compressed,stretched,cross_pairs\n' +
      mesh.map((a) => a.join(',')).join('\n') +
      '\n',
  );
  writeFileSync(join(out, 'leg-release.json'), JSON.stringify(summary, null, 2));
  const keys = Object.keys(bucket.rows[0]);
  writeFileSync(
    join(out, 'leg-release.csv'),
    [keys.join(','), ...bucket.rows.map((r) => keys.map((k) => r[k]).join(','))].join('\n') + '\n',
  );
  return summary;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = await releaseLegs(
    process.argv[2] || 'public/models/luna-v2.glb',
    process.argv[3] || 'test-results/leg-release',
  );
  console.log(JSON.stringify(r, null, 2));
  process.exitCode = r.status === 'PASS' ? 0 : r.status === 'FAIL' ? 1 : 2;
}
