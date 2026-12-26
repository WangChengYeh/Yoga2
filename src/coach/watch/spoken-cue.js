// 姿勢比對：糾正說出來的那一句 (the person, 2026-12-23: 「改短」): what to do about the joint most off, in about two seconds, so that it fits
// between the course's own words in a short hold too. The words on the screen are the same (pose-compare.js spokenPart), a part of the whole body's its own longer ones.
// The angle says how far; which way comes from the two pictures: the person's limb and hers. When the trunk leans more than the limb is
// off, the trunk is what to move.

const PART = { lsh: '左手', rsh: '右手', lel: '左手肘', rel: '右手肘', lwr: '左手腕', rwr: '右手腕', lhip: '左髖', rhip: '右髖', lknee: '左膝', rknee: '右膝', lank: '左腳', rank: '右腳' };
/** Degrees. Leaning less than STANDS, an arm further from the side is an arm higher, unless one of the two is OVER the head; a leg STRAIGHT at the
 *  knee is moved by its foot; a knee this far OFF is told before the hip above it: the hip follows. */
const STANDS = 35, OVER = 185, STRAIGHT = 150, OFF = 8, DEG = 180 / Math.PI;
const middle = (p, a, b) => (p?.[a] && p[b] ? [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2] : p?.[a] || p?.[b] || null);
/** How far the hips stand above both the shoulders and the ankles, in trunks (y down). */
const peak = p => { const h = middle(p, 23, 24), s = middle(p, 11, 12), a = middle(p, 27, 28); return h && s && a ? (Math.min(s[1], a[1]) - h[1]) / Math.max(1e-6, Math.hypot(s[0] - h[0], s[1] - h[1])) : -1; };
/** How far the hips stand above the ankles, in trunks. */
const raised = p => { const h = middle(p, 23, 24), s = middle(p, 11, 12), a = middle(p, 27, 28); return h && s && a ? (a[1] - h[1]) / Math.max(1e-6, Math.hypot(s[0] - h[0], s[1] - h[1])) : 0; };
/** How far the hips are ahead of the knees, toward the head, in trunks; on hands and knees: her hips over her knees. */
const over = (p, part) => { const h = p?.[part === 'r' ? 24 : 23] ?? null, k = p?.[part === 'r' ? 26 : 25] ?? null /* the leg that is judged: the other one is behind the body, and at times read on the arm */, s = middle(p, 11, 12); return h && k && s ? (h[0] - k[0]) * Math.sign(s[0] - h[0]) / Math.max(1e-6, Math.hypot(s[0] - h[0], s[1] - h[1])) : 0; };
const kneels = p => { const h = middle(p, 23, 24), k = middle(p, 25, 26), a = middle(p, 27, 28); return Boolean(h && k && a) && Math.abs(over(p)) < .25 && k[1] - h[1] > Math.abs(k[1] - a[1]) * 3; };
/** The chest above the hips, as an angle. */
const lift = p => { const h = middle(p, 23, 24), s = middle(p, 11, 12); return h && s ? Math.atan2(h[1] - s[1], Math.abs(s[0] - h[0])) : 0; };
/** On the feet: the trunk upright, the hips a leg's length over the ankles (kneeling upright they are .9 of a trunk). */
const stands = p => raised(p) > 1.2 && lift(p) > 60 / DEG;
/** Sitting on the heels: the hips by the ankles. */
const onHeels = p => { const h = middle(p, 23, 24), s = middle(p, 11, 12), a = middle(p, 27, 28); return Boolean(h && s && a) && Math.hypot(a[0] - h[0], a[1] - h[1]) < Math.hypot(s[0] - h[0], s[1] - h[1]) * .7; };
/** Not down on the mat yet, though the trunk is still up: standing, or on the knees, on the heels, on a chair. She is on hands and knees, or lies: those begin with
 *  the hands. 嬰兒式 (seat) is reached from the knees, the hips to the heels; in 眼鏡蛇式 a trunk up with the hips low is that pose, too high. */
const upright = (p, coach, seat) => stands(p) || !seat && lift(p) > 60 / DEG && lift(coach) < 60 / DEG && (raised(p) > .6 || onHeels(p));
/** On the feet, however far bent over: the shins stand, and on hands and knees, on the heels or lying they are on the mat. */
const onFeet = p => { const h = middle(p, 23, 24), k = middle(p, 25, 26), a = middle(p, 27, 28); return Boolean(h && k && a) && raised(p) > .9 && a[1] - k[1] > (a[1] - h[1]) * .4; };
/** A floor lesson, and the person is not down yet: first the way down, in the lesson's own words, not a hip a little forward or down. Upright on the knees the hips are over
 *  them, and 「臀部往後一點」 and 「往前一點」 followed each other to the lesson's end; bent over on straight legs (to read the phone) every angle of 眼鏡蛇式 was right. → the words, or null. */
export const offMat = (user, coach, { seat = false, lower = false } = {}) => !stands(coach) && (upright(user, coach, seat) || onFeet(user) && !onFeet(coach)) ? (lower ? '先趴到墊子上' : '先雙手雙膝跪地') : null;
/** 嬰兒式: the hips well above the heels. */
export const seatUp = (user, coach) => raised(user) > raised(coach) + .15;
const from = (a, b) => (a && b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : null);
const trunkOf = p => from(middle(p, 23, 24), middle(p, 11, 12));
const apart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Which way across the picture. From the front its right is the person's left; from her side (a floor lesson) 前 is where the head is. */
const sideways = (across, side, trunk) => (side ? (across * Math.cos(trunk) > 0 ? '往前' : '往後') : across > 0 ? '往左' : '往右');

/** row: { j, tgt, cur } (pose-compare.js evaluate); user, coach: their points; side: filmed from the side; folding: the lesson
 *  bends forward, and the hips go by the measured fold; lunge: one foot far in front, which the picture does not show; tucked: 前臂外轉, her elbows stay at her sides; knee: the row of
 *  the knee on that side; seat: 嬰兒式, sitting on the heels. → 「左手抬高一點」 */
export function spokenCue(row, user, coach, { side = false, folding = false, lunge = false, knee = null, seat = false, lower = false, tucked = false } = {}) {
  if (row?.j?.say) return row.j.say;
  const key = row?.j?.key, part = PART[key]; if (!part || row.tgt == null || row.cur == null) return row?.j?.cue ?? '';
  const joint = key.slice(1), wider = row.tgt > row.cur; // hers is the wider angle
  const off = side && offMat(user, coach, { seat, lower }); if (off) return off;
  // 下犬式: her hips are the highest part, the person's lower: that is what to move, not the chest or a leg.
  if (side && /sh|hip/.test(joint) && peak(coach) > .3 && peak(user) < peak(coach) - .2) return '臀部往上推一點';
  // …and as high as hers, but folded too close, the feet and the hands near each other: 「右髖伸直一點」 told nobody that the feet go back.
  if (side && !lower && !seat && joint === 'hip' && wider && peak(coach) > .3 && !(knee?.diff > OFF)) return '雙腳往後退一點';
  if (seat && /sh|el|hip|knee/.test(joint) && seatUp(user, coach)) return '臀部往後坐一點';
  // …and seated, the hands on the mat, the chest still up: it is the chest that goes down, not an arm that goes up.
  if (seat && joint === 'sh' && wider && row.cur > 45 /* not along the body */ && lift(user) > lift(coach) + .06) return '上半身再低一點';
  // On hands and knees (貓牛式): the knees stay on the mat, so the hips go over them, not one knee straighter.
  if (side && !seat && /hip|knee/.test(joint) && row.j && kneels(coach)) return `臀部往${over(user, key[0]) < over(coach, key[0]) ? '前' : '後'}一點`;
  // 眼鏡蛇式, pushed up on the arms: the hips are off the mat; that is what to put right, not a knee.
  if (side && lower && /sh|hip|knee/.test(joint) && raised(user) > raised(coach) + .2) return '骨盆放低一點';
  // 眼鏡蛇式: the chest hardly up is the chest to lift with the back, not an elbow to push straight.
  if (side && lower && /sh|el|hip/.test(joint) && wider && lift(user) < lift(coach) / 3) return '上半身抬高一點';
  // 前臂外轉: 「左手放低」 lowers the forearm, and the elbow stays out.
  if (tucked && joint === 'sh' && !wider) return `${part}肘靠近身體`;
  if (joint === 'el' || joint === 'knee') return wider ? `${part}伸直一點` : `${part}彎一點`;
  if (joint === 'hip' && !folding && knee?.diff > OFF) return spokenCue(knee, user, coach, { side });
  if (joint === 'hip' && folding) return wider ? '身體抬高一點' : '身體再往前彎';
  // The shoulder and the hip: the limb against the trunk. The limb's far end and the joint itself: the elbow and the shoulder, the knee and the hip.
  const [far, at] = joint === 'sh' ? [row.j.a, row.j.b] : [row.j.c, row.j.b], plain = joint === 'sh' ? (wider ? `${part}抬高一點` : `${part}放低一點`) : wider ? `${part}伸直一點` : `${part}再彎一點`;
  const limb = from(user[at], user[far]), hers = from(coach[at], coach[far]), trunk = trunkOf(user), herTrunk = trunkOf(coach);
  if ([limb, hers, trunk, herTrunk].some(v => v == null)) return plain;
  const lean = apart(herTrunk, trunk);
  if (Math.abs(lean) > Math.abs(apart(hers, limb))) {
    const across = Math.cos(herTrunk) - Math.cos(trunk), down = Math.sin(herTrunk) - Math.sin(trunk);
    return side /* on the floor the chest goes up or down from the hips */ || Math.abs(down) > Math.abs(across) ? `上半身${down < 0 ? '抬高' : '再低'}一點` : `上半身${sideways(across, side, trunk)}一點`;
  }
  const goal = hers - lean, across = Math.cos(goal) - Math.cos(limb), down = Math.sin(goal) - Math.sin(limb), flat = Math.abs(across) > Math.abs(down);
  if (joint === 'hip') return flat && !side && !lunge ? `${knee?.tgt > STRAIGHT ? part.replace('髖', '腳') : part.replace('髖', '膝')}${sideways(across, side, trunk)}一點` : plain;
  // Standing: how high the arm is, from hanging (0) out to the side (90) and up (180) to over the head.
  const high = v => { const d = Math.atan2(Math.cos(v) * (key[0] === 'l' ? 1 : -1), Math.sin(v)) * DEG; return d < -90 ? d + 360 : d; };
  if (!side && Math.abs(apart(trunk, -Math.PI / 2)) * DEG < STANDS && Math.max(high(limb), high(goal)) < OVER) return plain;
  return `${part}${flat ? sideways(across, side, trunk) : down < 0 ? '抬高' : '放低'}一點`;
}
