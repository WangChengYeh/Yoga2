// When a body joint counts as seen: one rule for the 在鏡頭 number, the 像教練 score, the framing hint and the
// pose checks (#1505 「相機…數跟骨骼偵測分數要一致」, 2026-12-21: the number and the hint used two rules, and a
// joint just outside the picture counted for one and not the other). Inside the picture, the model sure of it
// (visibility .65) and of the person (presence .6, when it says).
export const usableJoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
  && Number.isFinite(p.visibility) && p.visibility >= .65 && (p.presence === undefined || (Number.isFinite(p.presence) && p.presence >= .6));

/** A joint that her own pose hides (pose-body.js hiddenIn): in the picture, and the model finds it at all. */
export const seenHidden = p => usableJoint(p && { ...p, visibility: p.visibility >= HIDDEN ? 1 : p.visibility });
const HIDDEN = .2; // 樹式, the lifted foot against the thigh: .27 to .29 on the coaches' own pictures, and the whole hold had no score

// Who is in the picture (issue 1797: one person close to the phone was 「畫面中請只留一位練習者」): the model looks for two people
// (pose-core.js numPoses 2) and, with a face filling the picture, found the same person twice or a ghost of a few joints.
// A second person counts only with at least MIN_JOINTS joints seen, and only where they do not overlap the one already found
// (their seen joints' boxes overlapping by more than SAME_PERSON of the smaller: the same person). → the indices kept, biggest first.
export const MIN_JOINTS = 6, SAME_PERSON = .5;
export function people(poses = []) {
  const box = pts => { const s = (pts || []).filter(usableJoint); if (!s.length) return null; const xs = s.map(p => p.x), ys = s.map(p => p.y);
    return { n: s.length, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const area = b => Math.max(1e-6, (b.x1 - b.x0) * (b.y1 - b.y0));
  const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) / Math.min(area(a), area(b));
  const found = (poses || []).map((p, i) => ({ i, b: box(p) })).sort((a, b) => (b.b?.n || 0) - (a.b?.n || 0)), kept = [];
  for (const f of found) {
    if (!kept.length) { kept.push(f); continue; } // the first: whatever it is, the pose rules say what is missing
    if (!f.b || f.b.n < MIN_JOINTS) continue;
    if (kept.some(k => k.b && overlap(k.b, f.b) > SAME_PERSON)) continue;
    kept.push(f);
  }
  return kept.map(k => k.i);
}

// A ghost comes for a frame or two, a person stays (issue 1797): a second one is somebody only when found in every reading for
// COMPANY.ms, COMPANY.frames of them or more. Until then the first one is the person, and the judging goes on.
export const COMPANY = Object.freeze({ ms: 1000, frames: 3 });
export function createCompany({ ms = COMPANY.ms, frames = COMPANY.frames } = {}) {
  let since = null, row = 0; const count = { readings: 0, foundTwo: 0, countedTwo: 0, together: 0, last: null };
  return {
    /** One reading (landmarks, worldLandmarks already past people(); found: how many the model gave) → the same with who counts. */
    of(data, now) {
      const poses = data.landmarks || [], more = poses.length > 1;
      count.readings++; if ((data.found ?? poses.length) > 1) count.foundTwo++; if (more) count.countedTwo++;
      count.last = { found: data.found ?? poses.length, kept: poses.length, joints: poses.map(p => (p || []).filter(usableJoint).length) };
      if (!more) { since = null; row = 0; return data; }
      since ??= now; row++;
      if (row >= frames && now - since >= ms) { count.together++; return data; }
      return { ...data, landmarks: poses.slice(0, 1), worldLandmarks: data.worldLandmarks?.slice(0, 1) };
    },
    reset() { since = null; row = 0; },
    get diagnostics() { return { ...count }; },
  };
}
