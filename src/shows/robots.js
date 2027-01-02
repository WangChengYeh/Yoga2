// 機器人訓練館's show, 30 seconds (issue 845: 「機器人在拿雞蛋從左邊蛋架放到右邊蛋架，有時候會太大力，就會壓爆，有時候就剛好」).
// The robot takes eggs from the left rack to the right one: too hard, right, too hard again; Luna shows it a soft hand, and then
// it can do it. Everything that moves is worked out from the second alone.
import { story, at } from '../show-kit/story.js?v=0.21.38';
import { POSES, AXES } from '../show-kit/poses.js?v=0.21.38';

const MID = .36, BACK = -1.28, TABLE = -.78, TOP = .84, LEFT = .03, RIGHT = .7, EGG = .062;
const slot = (rack, i) => [rack + (i % 3 - 1) * .135, TOP + .045 + EGG * 1.25, TABLE + (i < 3 ? .075 : -.075)];
// Each time it takes an egg: when, how long, from and to which place; breaks: how far along it presses too hard.
const TAKES = [{ t: 3.4, long: 3.6, from: 1, breaks: .46 }, { t: 7.8, long: 4, from: 2, to: 0 }, { t: 12.4, long: 3.4, from: 4, breaks: .6 }, { t: 20.2, long: 3.4, from: 5, to: 1 }, { t: 23.8, long: 3.1, from: 3, to: 2 }];
export const BREAKS = TAKES.filter(k => k.breaks).map(k => k.t + k.breaks * k.long), LANDS = TAKES.filter(k => !k.breaks).map(k => k.t + .84 * k.long);
const HERS = 0, TAKEN = 17, REST = [MID, 1.24, TABLE + .02];
const clamp = v => Math.max(0, Math.min(1, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// Where its hand is (the egg's middle), how closed (0 open, 1 round an egg, more: through it), how hard it presses (0 to 1).
function handAt(second) {
  const take = TAKES.find(k => second >= k.t && second < k.t + k.long); if (!take) return { hand: REST, shut: 0, force: 0 };
  const u = (second - take.t) / take.long, from = slot(LEFT, take.from), to = take.breaks ? [MID, 1.2, TABLE] : slot(RIGHT, take.to), over = p => [p[0], 1.2, p[2]];
  let hand = mix(REST, over(from), ease(u / .16)); hand = mix(hand, from, ease((u - .16) / .12)); hand = mix(hand, over(from), ease((u - .37) / .1));
  hand = mix(hand, over(to), ease((u - .46) / .26)); if (!take.breaks) hand = mix(hand, to, ease((u - .72) / .11)); hand = mix(hand, REST, ease((u - .9) / .1));
  const hold = ease((u - .28) / .08), open = take.breaks ? 0 : ease((u - .84) / .05), gone = take.breaks ? ease((u - .86) / .1) : 0, hard = take.breaks ? ease((u - take.breaks + .07) / .07) : 0;
  return { hand, shut: (hold + hard * .8) * (1 - open) * (1 - gone), force: (hold * .5 + hard * .46) * (1 - open) * (1 - gone) };
}
// Egg i of the left rack at that second: where, and whether it is whole.
function eggAt(i, second) {
  const take = TAKES.find(k => k.from === i), home = slot(LEFT, i); if (!take || second < take.t + .36 * take.long) return { at: home, whole: true };
  const u = (second - take.t) / take.long; if (take.breaks) return { at: handAt(Math.min(second, take.t + take.breaks * take.long)).hand, whole: u < take.breaks };
  return { at: u < .84 ? handAt(second).hand : slot(RIGHT, take.to), whole: true };
}

const { X, Y, Z } = AXES;
const oh = { LeftArm: [[Z, -35], [Y, -62]], RightArm: [[Z, 35], [Y, 62]], LeftForeArm: [[X, -112]], RightForeArm: [[X, -112]], Neck: [[X, -5]] };
const take = { ...POSES.stand, LeftArm: [[Y, -90], [X, 9]], Spine: [[X, 22]] };                 // her left hand to the rack
const cup = { LeftArm: [[Z, -78], [X, -8], [Y, -20]], RightArm: [[Z, 78], [X, -8], [Y, 20]], LeftForeArm: [[Y, -90]], RightForeArm: [[Y, 90]] }; // the egg between two soft hands
const high = { LeftArm: [[Y, -90], [X, -82]], RightArm: [[Y, 90], [X, -82]] };
// An upright phone is narrow: she stands in front on the left, the robot and its table behind her on the right.
const wide = { at: [.1, 1.55, 3.9], look: [.02, 1.14, -.5] }; // one place for all of it: half a metre nearer and back again at every sentence was a jerk (issue 2656)
export default story({
  id: 'robots', venue: 'robots', name: '機器人訓練館',
  keys: [
    at(0, 'stand', { x: -.72, z: .2, face: 60 }), at(1.5, 'stand', { x: -.5, z: .3, face: 20 }), at(2, 'show'), at(3.2, 'show'), at(3.9, 'stand', { face: 60 }),
    at(BREAKS[0], 'stand'), at(BREAKS[0] + .35, 'oh', { face: 20 }), at(6.9, 'oh'), at(7.6, 'stand', { face: 60 }),
    at(LANDS[0] - .2, 'stand'), at(LANDS[0] + .3, 'clapOpen', { face: 25 }), at(LANDS[0] + .55, 'clap'), at(LANDS[0] + .8, 'clapOpen'), at(12.3, 'stand', { face: 60 }),
    at(BREAKS[1], 'stand'), at(BREAKS[1] + .35, 'oh', { face: 20 }), at(15.5, 'oh'), at(16.5, 'stand', { x: -.64, z: -.53, face: 100 }),
    at(TAKEN, 'take'), at(17.3, 'take'), at(18.1, 'cup', { x: -.55, z: -.4, face: 15 }), at(20.4, 'cup'), at(21.1, 'cup', { x: -.5, z: .1, face: 50 }), at(26.6, 'cup', { face: 20 }),
    at(27.2, 'high', { face: 5 }), at(28.6, 'high'), at(29.2, 'cup'), at(30, 'cup'),
  ],
  poses: { oh, take, cup, high },
  parts: [
    { from: 0, caption: '機器人要學拿雞蛋', say: '今天，機器人要學拿雞蛋', camera: wide },
    { from: 3.4, caption: '左邊拿，放到右邊', camera: wide },
    { from: BREAKS[0], caption: '太大力，蛋破了！', say: '哎呀，太大力了', camera: wide },
    { from: 7.8, caption: '輕一點，再一次', camera: wide },
    { from: LANDS[0], caption: '這次剛剛好！', say: '這次剛剛好', camera: wide },
    { from: 12.4, caption: '再拿一顆', camera: wide },
    { from: BREAKS[1], caption: '又太大力了', say: '又太大力了', camera: wide },
    { from: 16.2, caption: '看我，手放鬆', say: '看我，手放鬆，輕輕的', camera: { at: [.1, 1.5, 2.9], look: [0, 1.16, -.6] } },
    { from: 20.2, caption: '輕輕拿，輕輕放', say: '輕輕拿，輕輕放', camera: wide },
    { from: 26.9, caption: '學會了！', say: '學會了，你好棒', camera: wide },
  ],
  props({ THREE, group, hand, grip }) {
    const paint = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: .45, ...more });
    const WHITE = paint(0xfafcfd), TEAL = paint(0x2d9aa8), GREY = paint(0x9fb2bd, { metalness: .3 }), DARK = paint(0x22343d), SHELL = paint(0xf6e3c5, { roughness: .6 }), YOLK = paint(0xf9b233, { roughness: .2 }), CLEAR = paint(0xfffdf0, { roughness: .15, transparent: true, opacity: .75 });
    const glow = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .9 }), EYES = glow(0x6ff0e8), SAD = glow(0xff9a4d), GREEN = glow(0x4fc46a), RED = glow(0xee4a3a);
    const mesh = (geometry, material, where = [0, 0, 0], into = group) => { const m = new THREE.Mesh(geometry, material); m.position.set(...where); m.castShadow = true; m.receiveShadow = true; into.add(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (r, h) => new THREE.CylinderGeometry(r, r, h, 18), ball = r => new THREE.SphereGeometry(r, 20, 14);
    // The table and its two racks.
    mesh(box(1.24, .06, .52), WHITE, [MID, TOP - .03, TABLE]); mesh(box(1.26, .035, .54), TEAL, [MID, TOP - .075, TABLE]);
    for (const x of [-.55, .55]) for (const z of [-.2, .2]) mesh(tube(.025, TOP - .08), GREY, [MID + x, (TOP - .08) / 2, TABLE + z]);
    for (const x of [LEFT, RIGHT]) { mesh(box(.44, .05, .3), x === LEFT ? TEAL : GREEN, [x, TOP + .025, TABLE]); for (let i = 0; i < 6; i++) { const [a, , c] = slot(x, i), cup = mesh(new THREE.TorusGeometry(.048, .012, 8, 18).rotateX(Math.PI / 2), DARK, [a, TOP + .055, c]); cup.castShadow = false; } }
    const eggs = Array.from({ length: 6 }, () => mesh(ball(EGG).scale(1, 1.3, 1), SHELL)); eggs[HERS].name = 'Yoga2EggHers';
    // What a broken one leaves: bits of shell, a yolk that falls and lies there.
    const broken = TAKES.filter(k => k.breaks).map(k => {
      const when = k.t + k.breaks * k.long, from = handAt(when).hand, floor = Math.abs(from[0] - LEFT) < .24 ? TOP + .06 : TOP + .004;
      return { when, from, floor, bits: Array.from({ length: 9 }, (_, i) => { const a = i * 2.4; return { go: [Math.cos(a) * (.35 + i % 3 * .16), .9 + i % 4 * .22, Math.sin(a) * .22 + .12], m: mesh(new THREE.SphereGeometry(.034, 8, 5, 0, 2.2, 0, 1.1), SHELL) }; }), yolk: mesh(ball(.04), YOLK), white: mesh(tube(.11, .006), CLEAR) };
    });
    // The robot. body turns with its reach; the arm bends at the elbow to where the hand is.
    const robot = new THREE.Group(); robot.position.set(MID, 0, BACK); group.add(robot);
    mesh(tube(.3, .12), DARK, [0, .06, 0], robot); mesh(tube(.1, .72), GREY, [0, .48, 0], robot);
    const body = new THREE.Group(); body.position.y = .84; robot.add(body);
    mesh(box(.5, .56, .3), WHITE, [0, .28, 0], body); mesh(box(.52, .08, .32), TEAL, [0, .06, 0], body); mesh(tube(.07, .1), GREY, [0, .6, 0], body);
    const heart = mesh(ball(.05), EYES, [0, .36, .14], body); heart.scale.z = .4;
    const head = new THREE.Group(); head.position.y = .64; body.add(head);
    mesh(box(.46, .34, .32), WHITE, [0, .18, 0], head); mesh(box(.38, .22, .02), DARK, [0, .18, .165], head); for (const s of [-1, 1]) mesh(tube(.06, .05).rotateZ(Math.PI / 2), TEAL, [s * .25, .18, 0], head);
    mesh(tube(.012, .14), GREY, [0, .42, 0], head); const bulb = mesh(ball(.036), EYES, [0, .5, 0], head);
    const face = (make, material) => [-1, 1].map(s => { const m = mesh(make(s), material, [s * .095, .19, .18], head); m.castShadow = false; return m; });
    const looks = { calm: face(() => new THREE.CircleGeometry(.04, 20), EYES), sad: face(s => box(.085, .02, .006).rotateZ(-s * .45), SAD), glad: face(() => new THREE.TorusGeometry(.035, .011, 8, 16, Math.PI), EYES) };
    // Its other arm rests at its side.
    mesh(ball(.085), TEAL, [.32, .46, 0], body); const idle = mesh(tube(.045, .34), GREY, [.35, .28, .04], body); idle.rotation.z = .12; mesh(ball(.055), TEAL, [.38, .1, .05], body); const lower = mesh(tube(.04, .3), GREY, [.37, .06, .18], body); lower.rotation.x = 1.25;
    const shoulder = mesh(ball(.085), TEAL), elbow = mesh(ball(.07), TEAL), upper = mesh(tube(.05, 1), GREY), fore = mesh(tube(.042, 1), GREY), palm = mesh(box(.16, .05, .09), TEAL), fingers = [-1, 1].map(() => mesh(box(.022, .15, .06), DARK));
    const UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), H = new THREE.Vector3(), E = new THREE.Vector3(), v = new THREE.Vector3(), out = new THREE.Vector3(), A = .5, F = .52;
    const between = (m, p, q) => { m.position.copy(p).add(q).multiplyScalar(.5); v.copy(q).sub(p); m.scale.y = v.length(); m.quaternion.setFromUnitVectors(UP, v.normalize()); };
    // How hard it presses, for all to see: a board over its head, green in the middle.
    const board = new THREE.Group(); board.position.set(MID, 2.12, BACK - .12); group.add(board);
    mesh(tube(.02, .5), GREY, [0, -.36, -.06], board); mesh(box(1.1, .3, .05), DARK, [0, 0, 0], board); mesh(box(.98, .09, .02), WHITE, [0, -.05, .03], board); mesh(box(.3, .09, .022), GREEN, [0, -.05, .031], board); mesh(box(.2, .09, .022), RED, [.39, -.05, .031], board);
    const needle = mesh(box(.035, .17, .03), DARK, [0, -.05, .05], board), tip = mesh(ball(.035), EYES, [0, .055, .05], board);
    // Over the green a whole egg, over the red one in two.
    mesh(ball(.034).scale(1, 1.3, .6), SHELL, [0, .075, .04], board); for (const h of [-1, 1]) { const half = mesh(new THREE.SphereGeometry(.034, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, .6), SHELL, [.39 + h * .03, .075, .04], board); half.rotation.z = -h * 1.3; }

    const update = second => {
      const now = handAt(second), wrong = BREAKS.find(t => second >= t && second < t + 2.2), right = LANDS.some(t => second >= t && second < t + 1.4) || second > 26.9, watch = second > 16.2 && second < 20;
      const bob = second > 26.9 ? Math.abs(Math.sin((second - 26.9) * 5)) * .05 : 0, yaw = Math.max(-.5, Math.min(.5, (now.hand[0] - MID) * .75)); robot.position.y = bob; body.rotation.y = yaw;
      head.rotation.set(wrong ? .28 * ease((second - wrong) / .4) : .12, (watch ? -.75 * ease((second - 16.2) / .5) * ease((20 - second) / .5) : 0) - yaw * .3, right ? Math.sin(second * 7) * .1 : 0);
      for (const [name, pair] of Object.entries(looks)) for (const m of pair) m.visible = name === (wrong ? 'sad' : right ? 'glad' : 'calm');
      bulb.material = heart.material = wrong ? SAD : EYES;
      // The arm: from the shoulder to just over the hand, the elbow out and down.
      S.set(-.32, .46, 0).applyAxisAngle(UP, yaw).add(v.set(MID, .84 + bob, BACK)); H.set(...now.hand); H.y += .16 + bob; out.copy(H).sub(S); const far = Math.min(out.length(), A + F - .004), along = (A * A - F * F + far * far) / (2 * far); out.normalize(); H.copy(S).addScaledVector(out, far);
      E.set(-.75, -.5, .1).addScaledVector(out, -E.dot(out)).normalize(); E.multiplyScalar(Math.sqrt(Math.max(0, A * A - along * along))).add(S).addScaledVector(out, along);
      shoulder.position.copy(S); elbow.position.copy(E); between(upper, S, E); between(fore, E, H); palm.position.copy(H).y -= .02; const gap = .105 - .032 * Math.min(1, now.shut) - .05 * Math.max(0, now.shut - 1);
      fingers.forEach((f, i) => { const s = i ? 1 : -1; f.position.set(H.x + s * gap, H.y - .11, H.z); f.rotation.z = s * .12 * (1 - Math.min(1, now.shut)); });
      const press = now.force + (now.force ? Math.sin(second * 23) * .012 : 0); needle.position.x = tip.position.x = -.47 + .94 * press; tip.material = press > .7 ? RED : press > .35 ? GREEN : EYES;
      eggs.forEach((egg, i) => {
        if (i === HERS) { egg.position.set(...slot(LEFT, i)); if (second > TAKEN) { const k = ease((second - 17.5) / .45), p = grip.palm('left'), lies = p ? p.at.addScaledVector(p.facing, EGG + .012) : hand('left'); if (!k) { egg.position.lerp(lies, ease((second - TAKEN) / .25)); } else { egg.position.copy(grip.clearOfHead(lies.lerp(hand(), k), EGG)); grip.both(egg.position, EGG, k, true); } } return; }
        const { at: where, whole } = eggAt(i, second); egg.position.set(...where); egg.visible = whole;
      });
      for (const { when, from, floor, bits, yolk, white } of broken) {
        const since = second - when, on = since >= 0, down = Math.sqrt(2 * (from[1] - floor) / 6), lies = ease((since - down) / .25);
        bits.forEach(({ m, go }, i) => { m.visible = on; const land = (go[1] + Math.sqrt(go[1] * go[1] + 2 * 6 * (from[1] - floor))) / 6, t = Math.min(Math.max(0, since), land); m.position.set(from[0] + go[0] * t * .55, from[1] + go[1] * t - 3 * t * t, from[2] + go[2] * t * .6); m.rotation.set(i + t * 9, t * 7, i * 2); });
        yolk.visible = on; yolk.position.set(from[0], Math.max(floor + .012, from[1] - 3 * Math.max(0, since) ** 2), from[2] + .03); yolk.scale.set(1 + lies * .5, 1 - lies * .62, 1 + lies * .5);
        white.visible = since > down; white.position.set(from[0], floor + .004, from[2] + .03); white.scale.set(.3 + lies * .9, 1, .3 + lies * .7);
      }
    };
    update(0); // its place and its one face, also in the picture before the show begins
    return { update };
  },
  music: { mood: 'bright', hits: [...BREAKS.flatMap(t => [[t, 'pop'], [t + .35, 'splash']]), ...LANDS.map(t => [t, 'sparkle']), [27.2, 'cheer'], [29.2, 'bell']] },
});
