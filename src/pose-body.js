// Camera checks for the standing poses beyond arms and side bends (course packs: fold, twist,
// squat, lunge). The camera's 3D joints (MediaPipe worldLandmarks: metres around the hips,
// x toward the person's left, y down, z away from the camera) give angles a front camera cannot
// see in the flat picture. The target comes from the same pose numbers the coach follows
// (motion), so any course in a pack gets these checks without writing anything more.
// Only "not far enough" is said, never "go deeper than you are"; the tolerances are wide.
const deg = 180 / Math.PI;
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const angle = (u, v) => { const l = Math.hypot(...u) * Math.hypot(...v); return l > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / l))) * deg : null; };
// Joint angle at b (180 = straight).
const joint = (a, b, c) => angle(sub(a, b), sub(c, b));
// A line's turn about the vertical, 0 when square to the camera; + when the person's right end
// comes toward the camera (a turn to the person's left).
const facing = (left, right) => Math.atan2(left.z - right.z, left.x - right.x) * deg;
const usable = (p) => p && [p.x, p.y, p.z].every(Number.isFinite) && (p.visibility === undefined || p.visibility >= .5);
const NEEDED = [11, 12, 23, 24, 25, 26, 27, 28];

// The coach's front thigh in a lunge (as src/rig.js: thigh and shin about the same length, shin upright).
const lungeThigh = (stride) => Math.acos(Math.max(-1, Math.min(1, 2 * Math.cos(stride) - 1)));
export function bodyTarget(motion) {
  const fold = motion.fold || 0, knee = motion.knee || 0, twist = motion.twist || 0, stride = motion.lunge?.stride || 0;
  const target = { fold: null, knee: null, frontKnee: null, twist: null };
  if (stride > .1) target.frontKnee = { side: motion.lunge.front, angle: 180 - lungeThigh(stride) * deg };
  else if (knee > .2) target.knee = 180 - (knee + (motion.shin ?? knee * .45)) * deg;
  else if (fold > .3) target.fold = fold * deg;
  if (Math.abs(twist) > .2) target.twist = twist * deg;
  // Arms in the flat picture mean little when the body bends forward or turns, or the hands
  // point at the camera: those checks rest while this pose is held.
  target.armsInPicture = fold <= .3 && Math.abs(twist) <= .2 && knee <= .2 && Math.max(motion.left?.depth ?? 0, motion.right?.depth ?? 0) <= 1;
  return target;
}

export function bodyMetrics(world) {
  if (!Array.isArray(world) || !NEEDED.every((i) => usable(world[i]))) return null;
  const p = (i) => world[i], shoulder = mid(p(11), p(12)), hip = mid(p(23), p(24)), ankle = mid(p(27), p(28));
  return {
    fold: angle(sub(shoulder, hip), sub(hip, ankle)),
    leftKnee: joint(p(23), p(25), p(27)), rightKnee: joint(p(24), p(26), p(28)),
    twist: facing(p(11), p(12)) - facing(p(23), p(24)),
  };
}

// Hints in the shape pose-evaluation.js uses: [code, joint, measured, target, error, enter, exit, message].
export function bodyChecks(target, metrics) {
  if (!metrics) return [];
  const out = [];
  if (target.fold !== null) out.push(['fold-more', 'hips', metrics.fold, target.fold, Math.max(0, target.fold - metrics.fold), 25, 18, '從髖部再往前彎一些，背保持長，膝蓋可以微彎。']);
  if (target.knee !== null) {
    const knee = (metrics.leftKnee + metrics.rightKnee) / 2;
    out.push(['squat-deeper', 'knees', knee, target.knee, Math.max(0, knee - target.knee), 35, 25, '再往下蹲一些，臀部往後坐，膝蓋朝腳尖。']);
  }
  if (target.frontKnee) {
    const side = target.frontKnee.side, knee = metrics[`${side}Knee`];
    out.push([`${side}-knee-bend`, `${side}Knee`, knee, target.frontKnee.angle, Math.max(0, knee - target.frontKnee.angle), 30, 22, `前面的${side === 'left' ? '左' : '右'}腳膝蓋再彎一些，膝蓋在腳踝上方。`]);
  }
  if (target.twist !== null) {
    const toward = Math.sign(target.twist), side = toward > 0 ? '左' : '右';
    out.push(['twist-direction', 'shoulders', metrics.twist, target.twist, Math.max(0, Math.abs(target.twist) - metrics.twist * toward), 30, 22, `從胸口往你的${side}邊轉，骨盆保持朝前。`]);
  }
  return out;
}
