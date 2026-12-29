// 娛樂模式: the coach leaves the mat and walks, turns, jumps and dances on an open map when the
// person asks (voice: 「打開娛樂模式」, then 「向左轉九十度」「往前走一公尺」…, or the button).
// The course pauses; the practice AI is unchanged. The same tools are on the page as
// window.__yoga2Tools (list / call), in the MCP tool shape, for any AI that drives the page.
import * as THREE from 'three';
import { COACH_TOOLS, LEVEL_TOOLS, checkTool, describeTool } from '../talk/coach-tools.js?v=0.20.140';
import { createPlayCoach, crouched } from './play-motion.js?v=0.20.140';
import { CHEERS } from '../../devices/sound-out/index.js?v=0.20.140';
import { COACHES, coachCalled } from '../model/coaches.js?v=0.20.140';
import { createPlayWorld } from './play-world.js?v=0.20.140';
import { createCar, CAR_LOOP } from './play-car.js?v=0.20.140';
const TAXIS = 3;
import { STOPS, ROUND, createTaxiStops } from './taxi-stops.js?v=0.20.140';
import { onHill, groundAt, offMat, TOWN_EXTENT } from './hill.js?v=0.20.140';
import { townView, EXIT } from '../../devices/stage-camera/map-view.js?v=0.20.140';
import { groundOut, inCity, sideOf } from './mountains.js?v=0.20.140';
import { createWayBack } from '../show/way-back.js?v=0.20.140';
const TOWN_WIDE = 90; // m round the town's middle the camera's walls are known: the town, the west block and the slopes (beyond: open)
import { createTaxiRide, RIDE } from './taxi-ride.js?v=0.20.140';
import { createTownKittens, besideKitten } from './play-kittens.js?v=0.20.140';
import { createPetFollow, findSeat, SEATS, SHOW_SEATS } from './pet-follow.js?v=0.20.140';
import { routeTo, walkLength, onWay, HOUSE_EXTENT as HOUSES } from './level-layout.js?v=0.20.140';
import { ROAD } from './road.js?v=0.20.140';
// The town with its car's road, in metres: how far the map's camera goes to fill the screen with it (map-view.js townFit).
const TOWN_SIZE = TOWN_EXTENT; // the town, its road and the tower's hill (hill.js, issue 1400)
import { streetShot, EYE_Y, CLOSE_TURNS, nearness, PLAY_FOV, REACH, closeShot, danceShot, rideShot, rowShot, shotForSteps, onShot, createStageCamera, changeTo, seen } from '../../devices/stage-camera/index.js?v=0.20.140';
import { solids, seesHer } from '../../show-kit/sight.js?v=0.20.140';
import { rest } from '../../devices/gpu/rest.js?v=0.20.140';
import { el } from '../../devices/display/dom.js?v=0.20.140';
import { reducedMotion } from '../../devices/display/motion.js?v=0.20.140';

// Who dances: each coach has a way of their own (dance/choreo.js); the person's own GLB dances as Luna does.
const dancerNow = () => COACHES.find(c => c.name === coachCalled())?.id ?? 'luna';
const SKY = 0xcfe3ee;
export const PLAY_TOOL = Object.freeze({ name: 'set_play_mode', description: '打開或關閉娛樂模式；只有打開時教練才會離開瑜伽墊走動。', inputSchema: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] } });
// No sound-out device given (a test): the dances run silent.
const NO_CHEER = Object.freeze({ start() {}, stop() {}, prime() {}, setMuted() {}, resume() {}, suspend() {}, state: 'none', playing: false, muted: false });
export function setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera = createStageCamera({ camera, controls }), lights, cheer = NO_CHEER, lowPower = false, carUrl = null, onChange = () => {}, onRuntime = () => {}, say = () => {}, prepare = () => {} }) {
  const coach = createPlayCoach({ who: dancerNow, wayHome: at => (worldShown ? routeTo(at, { x: 0, z: 0 }) : null) });
  // Every dance has its own music (devices/sound-out/cheer.js), from her first step to her last: both follow one plan (dance-time.js).
  let cheering = null; // `cheer`: the sound-out device's cheer music, given by app.js
  // The cheer music's clock is woken on each tap by the sound-out device (devices/sound-out/wish.js, issue 655).
  // The timeline (issue 227): what was asked, what she says, does, what the camera shows and what
  // sound plays, one event each, for the debug bundle (diagnostics.play.timeline) and the report.
  const clock = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
  const timeline = []; let speaking = false;
  function mark(event, extra = {}) {
    const s = coach.state;
    timeline.push({ at: +clock().toFixed(2), time: new Date().toISOString(), event, doing: s.doing, dance: s.dance?.style || null, shot: base?.kind || null, music: cheer.playing, speaking, ...extra });
    if (timeline.length > 80) timeline.splice(0, timeline.length - 80);
  }
  let dancePart = null, cheerStart = 0, unheard = false; // unheard: the sound is off in this dance
  function cheerFollows(dance) {
    const id = dance && CHEERS[dance.style] ? dance.id : null;
    const turnAt = dance?.style === 'homerun' ? CHEERS.homerun.turnAt(dance.seconds) : null;
    if (turnAt != null) {
      const part = dance.t >= turnAt ? 'turn' : 'hops';
      if (part !== dancePart && part === 'turn') mark('homerun-turn', { sound: 'crash' });
      dancePart = part;
    } else dancePart = null;
    if (id === cheering) {
      if (id != null && cheer.muted) unheard = true; else if (id != null && unheard) { unheard = false; cheerStart = clock() - dance.t; mark('music-on', { musicStarted: cheer.start(dance.style, dance.seconds, { from: dance.t }) }); } // 「聲音：開」 in the middle of a dance: from where she is
      return;
    }
    if (cheering != null) mark('dance-end');
    cheering = id; unheard = false;
    if (id == null) { cheer.stop(); mark('music-stop'); }
    else { cheerStart = clock() - dance.t; const ok = cheer.start(dance.style, dance.seconds, { from: dance.t }); mark('dance-start', { style: dance.style, seconds: dance.seconds, musicStarted: ok, audio: cheer.state }); }
  }
  // A dance asked by voice waits for her spoken answer to end: dancing while she talks looks wrong
  // (the person, issue 227). If no speech starts within 1.5 s (voice off), or it runs past 8 s, she goes.
  let held = null;
  function release(reason) {
    if (!held) return;
    const steps = held.steps; held = null;
    mark('go', { reason });
    coach.run(steps);
  }
  function speech(on) {
    if (on === speaking) return;
    speaking = on; mark(on ? 'speech-start' : 'speech-end');
    if (held && on) held.deadline = clock() + 8;
    if (held && !on) release('speech-ended');
  }
  const world = createPlayWorld({ lowPower }); scene.add(world);
  // The taxis on the road (play-car.js): they move with the frames while the town is shown and give way to her.
  // The town shown, or something new in it (the level buildings, the taxi's model, her pet): everything in it made ready to
  // draw now, not in the frame a camera cut first shows it (issue 1255, 「Camera 會卡頓」; devices/display/picture.js prepare).
  // Not shown (the yoga hall, a level), it is off the graphics card (docs/RULES.md 「每一段什麼要在顯示卡上」): 29 MB on an iPhone. It is all still here,
  // so shown again it is there at once.
  const again = () => { if (world.visible) prepare(world); else if (!overlooked) rest(world); };
  let overlooked = false; // seen from high over it in a level (flow/overlook.js): it stays
  /** At a level's door, the camera standing still before it: what of the town is not in the picture is let go, before the level's place comes. */
  const restUnseen = () => {
    if (!world.visible) return; camera.updateMatrixWorld(); world.updateMatrixWorld(true);
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), seen = new Set();
    world.traverseVisible(o => { if (o.geometry && (!o.frustumCulled || view.intersectsObject(o))) seen.add(o); }); rest(world, { keep: o => seen.has(o) });
  };
  // Three taxis, a third of the way round the road apart (issue 1301: 「一台計程車太少，改成有三台」); each gives way to her and to the one before it.
  const cars = [0, 1, 2].map(i => createCar({ lowPower, url: carUrl, start: i * CAR_LOOP / TAXIS, onRuntime, onModel: () => again() })); cars.forEach(c => world.add(c.object));
  const carObjects = cars.map(c => c.object), mountains = world.getObjectByName('Yoga2Mountains');
  // The two taxi stops and the ride between them (issue 864): taxi-ride.js has her while it is on; whatever else she is asked to do ends it (go, run, place, setMode, setWorld).
  const stops = createTaxiStops({ lowPower }); world.add(stops.group);
  const ride = createTaxiRide({ coach, cars, onStep(phase, { from, to, reason }) {
    mark('taxi', { phase, from, to, ...(reason ? { reason } : {}) }); onRuntime('taxi', { phase, code: `${from}-${to}`, ...(reason ? { source: reason } : {}) });
    if (phase === 'door') { yaw = rideYaw(); aim('ride'); }
    if (phase === 'out') say(`${STOPS[to].name}到了，下車囉！`);
    if (phase === 'halt') say(`${STOPS[to].name}到了。要下車就點站牌，或點想去的地方。`); // round and round until she is told (issue 1376)
    if (phase === 'done' && base?.kind === 'ride') aim('street');
    if (phase === 'done') { const go_ = onward; onward = null; if (go_ && !reason) go_(); } // where she was really going
  } });
  // The way the camera behind the taxi looks: along the road and a little towards the town (straight on it saw only rock),
  // following the car a little late.
  const TO_TOWN = .42; let yaw = 0;
  const rideYaw = () => { const car = ride.car, h = car.state.heading, town = car.townSide().heading - h; return h + TO_TOWN * Math.sign(Math.sin(town)); };
  // Whoever sends her to a place asks goTo(spot): she walks there, up the hill and down too (issue 1366: 「要可以走路上山」;
  // routeTo goes along the road up). The taxi is taken when the person asks for it (a stop's sign, 「坐計程車」). In the taxi
  // on its way up, a place up there is walked to when she gets out.
  let onward = null;
  function goTo(spot) {
    if (!active) return false; const walk = () => go(routeTo(coach.state, spot));
    // In the taxi (issue 1376: 「沒有點哪裡要下車就一直坐車」): a place tapped says where to get out: at the stop nearest it, and on from there on foot.
    if (seated()) { onward = walk; ride.getOff(stopNear(spot)); return true; }
    if (ride.on) ride.cancel('another-way');
    return walk();
  }
  /** By hand, in the taxi (「進入瑜伽館」, a house, the paving, a kitten): where she gets out. Nothing was said or shown, and it drove on, past a stop too, for up to 53 s; a stop's sign and a spoken word have their answer. */
  const tellOut = () => { if (onward && seated()) say(`好，${STOPS[ride.state.off].name}下車，再走過去。`); };
  // A tap on the town's paving (issue 1309: 「任何紅磚道都可以點，就是走過去停在那」): where the finger's line meets the ground, if
  // that is a street or the mat's square, she walks there along the streets and stands. No raycast: the ground there is flat (y 0).
  const under = new THREE.Vector3();
  function tapStreet(x, y) {
    if (!active || !worldShown) return false;
    under.set(x, y, .5).unproject(camera).sub(camera.position); if (under.y >= -1e-6) return false;
    const k = -camera.position.y / under.y, at = { x: camera.position.x + under.x * k, z: camera.position.z + under.z * k };
    if (!onWay(at.x, at.z)) return false;
    onRuntime('tap', { phase: 'street', code: `${at.x.toFixed(1)}:${at.z.toFixed(1)}` }); mark('command', { said: '走到這裡', steps: ['walk-to'] });
    sent(); const goes = goTo(at) !== false; tellOut(); return goes;
  }
  const seated = () => ride.riding && ride.state.phase !== 'out';
  // id: the stop to get in at; to: where she wants to go (a stop), or null: round and round.
  const takeTaxi = (id, to = null) => {
    if (!active || !worldShown) return null; const at = STOPS[id];
    if (to && seated()) return outAt(to);
    if (to === id) return goTo(at) ? `好，走去${at.name}。` : null; // that one is the nearest: nothing to ride for
    if (ride.call(id, to)) return to ? `好，到${at.name}坐計程車，去${STOPS[to].name}。` : `好，到${at.name}坐計程車，${ROUND.map(k => STOPS[k].name).join('、')}一直繞；要下車就點站牌，或點想去的地方。`;
    return ride.riding ? '已經在計程車上了。' : `好，正要去${at.name}坐計程車。`;
  };
  const outAt = id => { onward = null; ride.getOff(id); return `好，${STOPS[id].name}下車。`; };
  /** 「我要下車」: at the stop the taxi stands at now (while she gets in: the one where she does), or the next one it comes to; not in it yet: it is not taken. */
  const leaveTaxi = () => {
    if (!active || !worldShown) return null; if (!ride.on) return '現在沒有在坐計程車。';
    const { phase, from, to } = ride.state; if (phase === 'door') { onward = null; ride.getOff(from); return '好，不坐了。'; }
    if (ride.riding) return seated() ? outAt(phase === 'in' ? from : to) : '好，正在下車。';
    ride.cancel('command'); coach.run([{ name: 'stop' }]); return '好，不坐了。';
  };
  const stopNear = p => (p.hill || onHill(p) ? 'hill' : Object.values(STOPS).filter(s => !s.hill).reduce((a, b) => (walkLength(p, b) < walkLength(p, a) ? b : a)).id), nearestStop = () => stopNear(coach.state);
  const cats = createTownKittens({ lowPower }); world.add(cats.group);
  // Her own pet walks with her (issue 1220; which one: flow/my-pets.js), in the town and into every level (issue 1264: 「貓咪沒有跟
  // 進來我的寵物」): it is in the scene, not the town. In the town it walks with her; in a level it sits in its seat by her mat and watches
  // her (issue 1274: 「寵物坐哪裡很重要，不用跟著跑」) wherever whoever moves her has put her (follow(), each frame).
  const pet = createPetFollow(); scene.add(pet.group);
  let hips = null, seat = null, seatAt = -1; const at = new THREE.Vector3(), turn = new THREE.Quaternion(), ahead = new THREE.Vector3();
  // Is this bone the coach's who stands there now? Another one comes in place in the Cosplay 館 (issue 1107): the bone of the one before stays where she was.
  const inStage = bone => { for (let o = bone; o; o = o.parent) if (o === coachStage) return true; return false; };
  // In a level: a clear seat by her mat, looked for again each second (a level may move its rooms round her, as 看房 does).
  let inShow = false;
  const seatNow = show => {
    if (clock() - seatAt > 1 || show !== inShow) { inShow = show; seatAt = clock(); seat = findSeat(scene.children.filter(o => o !== coachStage && o !== pet.group && o !== world && o.visible && !o.isLight && !o.isCamera), show ? SHOW_SEATS : SEATS); }
    return seat;
  };
  const follow = (inLevel = false /* in a level, its show or its lesson (play mode is off in the lesson) */, show = false) => {
    if (!active && !inLevel) { pet.group.visible = false; return; }
    const away = inLevel || !worldShown; // in a level: in its seat by her mat
    if (!away) seatAt = -1; // the next level's seat is looked for at once
    pet.group.visible = true;
    if (!inStage(hips)) hips = (() => { let h = null; coachStage.traverse(o => { if (!h && o.isBone && /hips/i.test(o.name)) h = o; }); return h; })();
    (hips || coachStage).getWorldPosition(at); coachStage.getWorldQuaternion(turn); ahead.set(0, 0, 1).applyQuaternion(turn); const dancing = active && coach.state.dance ? coach.state : null;
    pet.update(clock(), { x: dancing?.x ?? at.x, z: dancing?.z ?? at.z, heading: dancing ? dancing.front : Math.atan2(ahead.x, ahead.z), y: away ? 0 : ground(), ground: away ? null : groundAt }, !away && (ride.inside || ride.boarding), pet.pet && away ? seatNow(show) : null);
  };
  // What stops the camera in the town, the same rule as in a venue (stageCamera.walls; the person, 2026-12-19: 「統一成一套規則」): the
  // town's houses, trees and slopes on a map drawn when first asked (about 0.2 s on a Mac) and again when the town has changed (a house
  // added or its GLB come: how many things it has, looked at once a second); the car and the cats move and are no wall.
  // The ground under the camera: the slope and the hill outside the road, the street inside it.
  let townWay = null, townKey = -1, lookedAt = -Infinity;
  const things = () => { let n = 0; const skip = new Set([...carObjects, cats.group, stops.group]); const count = o => { if (skip.has(o) || !o.visible) return; if (o.isMesh) n++; o.children.forEach(count); }; count(world); return n; }; // the car and cats come and go: not walls
  stageCamera.walls = (at, toward, options) => {
    if (!world.visible) return Infinity;
    const now = performance.now(); if (!townWay || now - lookedAt > 1000) { lookedAt = now; const key = things(); if (key !== townKey) { townKey = key; townWay = createWayBack(world, { wide: TOWN_WIDE, skip: [mountains /* no wall: ground() keeps the camera over the slope. On the map's half-metre squares it was one here and none there, and the camera behind the taxi jerked at the foot of the hill */, ...carObjects, cats.group, stops.group /* a stop's sign between her and the shot behind the taxi brought the camera down to the back of her head at every ride */] }); } }
    return townWay(new THREE.Vector3(...at), new THREE.Vector3(...toward), options);
  };
  stageCamera.ground = (x, z) => (inCity(x, z) ? groundAt(x, z) : Math.max(groundAt(x, z), groundOut(x, z)));
  const mat = coachStage.getObjectByName('Yoga2PracticeMat');
  const keyBase = lights?.key ? lights.key.position.clone() : null;
  if (lights?.key) scene.add(lights.key.target);
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let active = false, savedBackground = null;
  // A level's venue hides the open map while the coach still moves (play-levels.js).
  let worldShown = true;
  let savedFov = null;
  // The camera tool (「近一點」「側面」「俯瞰街景」) changes the person's value, as their fingers do. From high over the street it
  // first comes in front of her, 8 m away and 25° above (straight from above she was a dot), on the side it was (issue 305).
  const STEP = .7, FAR = 14, COME = { r: 8, el: 25 * Math.PI / 180 };
  function moveCamera(action) {
    const all = action === 'overview' ? overviewHook?.() : {}; if (!all) return;
    const at = seen(camNow(), eyesAt()), to = { az: at.az, el: at.el, r: at.r, ...(at.r > FAR ? COME : {}), ...all }, side = { front: 0, side: Math.PI / 2, back: Math.PI }[action];
    if (action === 'farther' && at.r > FAR) { person.add({ zoom: 1 / STEP }); glide = null; put(laid()); return; } // from high over the town farther is farther still
    if (side != null) to.az = coach.state.heading + side;
    if (at.r > FAR && action !== 'overview' && base?.kind === 'town') base = { ...streetShot(streetFacing), kind: 'street' }; // the whole town's shot looks at the town's middle: near her it had her at the picture's edge
    if (side != null || at.r > FAR || action === 'overview') person.set(changeTo(base, EYES, to, { fov: camera.fov }));
    if (action === 'closer' || action === 'farther') person.add({ zoom: action === 'closer' ? STEP : 1 / STEP });
    glide = null; put(laid());
  }

  // The camera is the program's shot plus what the person changed (issue 305: 「把程式的調整加上人的調整，手指上滑是調多少，zoom in
  // 多少，人的調整換場景時就歸零」). Each command picks a shot here (street: following her on the map; close: she performs) and the
  // camera glides there; what the person changed is laid over it by the stage camera, the same way as everywhere
  // (stageCamera.laid), also while it glides. A new shot keeps it; a new place (aim … now) and leaving or entering the town
  // reset it. Shots are from her feet, so the camera goes where she goes.
  const GLIDE_MS = 700, EYES = [0, EYE_Y, 0], person = stageCamera.person;
  let base = null, glide = null, hold = () => false, away = false, range = () => ({}), overviewHook = null, edits = 0;
  // Each taxi one step: it gives way to her (who; not to her in it) and to every other taxi.
  const drive = (dt, who) => { const at = cars.map(c => c.state); cars.forEach((c, i) => c.update(dt, c === ride.car && !who ? null : who, at.filter((_, k) => k !== i))); };
  const ground = () => ride.inside || ride.boarding ? ride.car.state.y : groundAt(coach.state.x, coach.state.z); // how high she stands: on the hill, in the taxi on its way there
  const feet = () => { const s = coach.state; return [s.x, ground(), s.z]; }, eyesAt = () => [coach.state.x, ground() + EYE_Y, coach.state.z];
  const camNow = () => ({ pos: camera.position.toArray(), target: controls.target.toArray() });
  const offsets = () => { const at = feet(), from = v => v.map((n, i) => n - at[i]), { pos, target } = camNow(); return { pos: from(pos), target: from(target) }; };
  // The setting's distance as everywhere (it was only farther on the street: 0.5x put it on a roof; now the roof stops it, as a wall does).
  const laid = (shot = base) => stageCamera.laid(shot, EYES, { ...range(), origin: feet() });
  function put(out) { const at = feet(), to = v => v.map((n, i) => n + at[i]); stageCamera.stand({ ...out, pos: to(out.pos), target: to(out.target), ...(out.whole ? { whole: { pos: to(out.whole.pos), target: to(out.whole.target) }, eyes: to(out.eyes) } : {}) }); stageCamera.update(); }
  const glideOn = () => { glide = reducedMotion() ? null : { from: offsets(), start: performance.now() }; }; // #1600: 減少動態效果 cuts
  // The close shot with nothing of the town between the camera and her (the first clear one of
  // CLOSE_TURNS); in a level the town is hidden and the venue says what is open (a net post stood before her face).
  let open = null; // what the place she has come into says is open (flow/place-behind.js)
  function clearClose(kind) {
    const near = h => (kind === 'dance' ? danceShot(h, camera.fov, camera.aspect) : closeShot(h, camera.fov));
    const h = coach.state.front, [x, , z] = feet();
    const there = turn => { const shot = near(h + turn), { pos, cut } = laid(shot); return { shot, pos, cut }; };
    // A dance stands farther off, and across a street is a house: the first side with room for all of it, or the one with the most (she turns to it: run()).
    if (kind === 'dance') { const all = CLOSE_TURNS.slice(0, 7).map(there), room = all.filter(s => s.cut > .97), things = world.visible ? solids(world) : null, clear = ({ pos }) => { const from = new THREE.Vector3(x + pos[0], pos[1], z + pos[2]); return things ? ground() > 1 || seesHer(from, { x, z }, things) : !open || open({ x, z }, from); }; return (room.find(clear) || room[0] || all.reduce((a, b) => (b.cut > a.cut + .02 ? b : a))).shot; }
    if (!world.visible) return (open && [0, .3, -.3, .6, -.6, 1.2, -1.2].map(there).find(({ pos }) => open({ x, z }, new THREE.Vector3(x + pos[0], pos[1], z + pos[2]))))?.shot || near(h);
    if (ground() > 1) return near(h); // on the hill it is open
    const things = solids(world); // a house across the street, a cat before her legs
    return CLOSE_TURNS.map(there).find(({ pos }) => seesHer(new THREE.Vector3(x + pos[0], pos[1], z + pos[2]), { x, z }, things))?.shot || near(h);
  }
  let streetFacing = Math.PI;
  // Out of a building (issues 1302, 1306, 1311: 「出building 時，看所有building，16+16放進一個螢幕，還看得清楚」): the place's own
  // shot is the two blocks' 32 houses, looking north from as high as 「俯瞰街景」, the middle of them in the middle of the screen, as
  // near as shows every one under the buttons (map-view.js townView); the person's turn and zoom still go round her eyes. A walk
  // then comes back to the street view.
  const SEEN = [0, 3].flatMap(y => [HOUSES.x0, HOUSES.x1].flatMap(x => [HOUSES.z0, HOUSES.z1].map(z => [x, y, z]))), MIDDLE = HOUSES.middle;
  const townShot = () => {
    const over = overviewHook?.(); if (!over) return streetShot(streetFacing);
    const az = EXIT.az, { el } = over, r = townView(SEEN, camera, MIDDLE, { az, el }), [x, y, z] = feet(), aim = [MIDDLE[0] - x, MIDDLE[1] - y, MIDDLE[2] - z];
    return { pos: [aim[0] + r * Math.cos(el) * Math.sin(az), aim[1] + r * Math.sin(el), aim[2] + r * Math.cos(el) * Math.cos(az)], target: [...aim], aim: [...aim] };
  };
  const adjustSaid = () => { const a = person.value; return { turnDeg: Math.round(a.turnDeg) + 0, upDeg: Math.round(a.upDeg) + 0, zoom: +(1 / a.zoom).toFixed(2) }; };
  // The shots worked out for the screen's shape: the houses out of a building, three side by side in a room, a dance. The phone turned: worked out again (direct).
  let laidFor = 0; const forScreen = kind => (kind === 'town' ? townShot() : kind === 'row' ? rowShot(camera.fov, camera.aspect) : kind === 'dance' ? clearClose(kind) : null);
  // kind: 'street' | 'town' | 'close' | 'dance' | 'row' | 'ride' | 'keep'; now: jump there (a new place) instead of gliding.
  // facing: the way she faces as she comes onto the map (out of a door: along its street; onto a new map: the north); the street
  // view stays behind that way until she comes onto it again (issue 1282).
  function aim(kind, { now = false, open: said = null, facing = null } = {}) {
    if (!active) return false; if (now) { open = said; edits = person.edits; } // the person's adjustment: a new scene is stageCamera.scene's
    if (facing != null) streetFacing = facing;
    if (kind === 'keep' || !kind) return true;
    base = { ...(kind === 'street' ? streetShot(streetFacing) : kind === 'ride' ? rideShot(yaw) : forScreen(kind) || clearClose(kind)), kind }; laidFor = camera.aspect;
    if (now) { glide = null; put(laid()); } else glideOn();
    mark('camera-shot', { kind, now, adjust: adjustSaid(), ...(now ? relative() : {}) });
    return true;
  }
  // Each frame: where the shot and the person have it. Something else had the camera (a door opening): it glides back.
  function direct() {
    if (!active || !base) return;
    if (hold()) { away = true; return; }
    if (laidFor !== camera.aspect) { laidFor = camera.aspect; const shot = forScreen(base.kind); if (shot) { base = { ...shot, kind: base.kind }; glide = null; put(laid()); } }
    if (away) { away = false; if (!glide && !onShot(offsets(), laid())) glideOn(); }
    if (person.edits !== edits && !person.touching) { edits = person.edits; put(laid()); mark('camera-set', { adjust: adjustSaid(), ...relative() }); }
    const want = laid(); if (!glide) return put(want);
    const k = Math.min(1, (performance.now() - glide.start) / GLIDE_MS), e = k * k * (3 - 2 * k), mix = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    put({ pos: mix(glide.from.pos, want.pos), target: mix(glide.from.target, want.target) });
    if (k >= 1) { glide = null; mark('camera-shot-done', { kind: base.kind, ...relative() }); }
  }
  // Behind the taxi: as the road turns, the shot turns after it.
  function behindTaxi(dt) {
    if (base?.kind !== 'ride' || !ride.riding) return;
    const off = rideYaw() - yaw; yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 1.8));
    base = { ...rideShot(yaw), kind: 'ride' };
  }
  // On the street the camera follows behind her, so coming up close showed the back of her head: standing still, she
  // turns round to look at the person (issue 713: 「眼對眼」). Once each time they come near: after that a swipe goes
  // round her as always.
  let met = false;
  function meet() {
    if (base?.kind !== 'street') { met = false; return; }
    const at = seen(camNow(), eyesAt()), near = nearness(at.r, seen(base, EYES).r);
    if (near < .5) met = false;
    else if (near > .8 && !met && !person.touching && !hold()) met = coach.turnTo(at.az);
  }
  // Every camera setting is the camera relative to her (issue 305, the person: 「所有的調整都是設定相機跟教練
  // 相對距離…水平（左右滑）的角度、高度（上下滑）的角度、遠近（雙指和或分）」): the horizontal angle
  // around her (0 = from the town's front, the street view's side; it stays when she turns), the height
  // angle above her eyes, and the distance. A swipe left/right, a swipe up/down and a pinch change
  // exactly these; as she walks the camera moves with her and keeps all three.
  function relative() {
    const s = coach.state, o = camera.position.clone().sub(new THREE.Vector3(s.x, ground() + EYE_Y, s.z)), flat = Math.hypot(o.x, o.z);
    const around = Math.atan2(o.x, o.z), wrap = a => ((a * 180 / Math.PI + 540) % 360) - 180;
    return { horizontalDeg: Math.round(wrap(around)), heightDeg: Math.round(Math.atan2(o.y, flat) * 180 / Math.PI), distance: +o.length().toFixed(1) };
  }

  // Leaving play mode by hand (button, voice) may be a walk instead (play-levels.js: she walks to
  // the 瑜伽館's door first), and turning it on by hand in a level's lesson is that level's way out; the reply, or null to switch at once.
  let leave = null;
  function setMode(on) {
    on = Boolean(on);
    if ((!on || !active) && leave) { const text = leave(on); if (text != null) return text; }
    stageCamera.takeBack(); // a kitten was looked at: first the camera is where this place had it
    if (on === active) return on ? '已經在外面的小鎮了，可以叫我走路、轉身、跳或跳舞。' : '我們就在瑜伽館，說「開始」就上課。'; // never nothing: an answer of no words was spoken, and never began
    before(); // the glide from a show to the mat, still on, ends first: it went on over the result's picture to the lesson's 12°, and her head was out of it
    active = on;
    ride.cancel('play-mode', { place: false }); coachStage.visible = true;
    held = null; coach.reset(); cheerFollows(null);
    glide = null; base = null; away = false; edits = person.edits; // to zero: stageCamera.scene (town / hall)
    // The stage goes back to the mat first, so the mat keeps its place when it is attached back.
    coachStage.position.set(0, 0, 0); coachStage.rotation.set(0, 0, 0); coachStage.updateMatrixWorld(true);
    if (mat) (on ? scene : coachStage).attach(mat); // the mat stays where it is while the coach walks
    world.visible = on && worldShown; again(); // ready before a cut shows it (issue 1255)
    if (on) { savedBackground = scene.background; scene.background = new THREE.Color(SKY); } else scene.background = savedBackground;
    coachStage.position.set(0, 0, 0); coachStage.rotation.set(0, 0, 0); last.set(0, 0, 0);
    if (lights?.key && keyBase) { lights.key.position.copy(keyBase); lights.key.target.position.set(0, 0, 0); }
    // Closer and farther than the practice view allows while playing; back to the practice limits after.
    // The practice room draws only 40 m ahead (devices/stage-camera REACH); the town reaches past
    // 100 m. With the practice far plane a low view cut the far houses and the grass away, leaving
    // a piece of roof floating at 第 2 關 (the person, 2026-12-12: 「看起來3d 多一個東西在第二關」).
    // The town keeps its 35° lens; the yoga room's is longer (issue 457) and comes back after.
    if (on) { savedFov = camera.fov; stageCamera.far = REACH.open; stageCamera.fov = PLAY_FOV; stageCamera.project(); }
    else if (savedFov != null) { stageCamera.far = REACH.room; stageCamera.fov = savedFov; savedFov = null; stageCamera.project(); }
    if (on) base = { ...offsets(), kind: null }; // as it stands, until the first shot
    const place = el(document, 'place-name'); if (place) place.textContent = on ? '小鎮' : '瑜伽館';
    document.documentElement.dataset.playMode = on ? 'on' : 'off';
    onRuntime('play-mode', { phase: on ? 'on' : 'off' });
    onChange(on);
    // Said at the hall's door: two metres ahead is the door of the Cosplay 館 across the street, and who tried her own 「往前走兩公尺」 was in there, where none of the rest is taken.
    return on ? '離開瑜伽館，到外面的小鎮玩。可以說「向左轉九十度」「往前走一公尺」「跳三下」「跳舞」「去第一關」「回瑜伽館」。' : '回到瑜伽館，繼續練習。';
  }
  // The levels' tools (go_level, next_level, back_to_map) go to play-levels.js (setLevelTool).
  // sent(): the person sends her somewhere here in the town that is no level's door (setSent: play-levels.js, the Tour is over then).
  let levelTool = null, sent = () => {}, before = () => {}; // before: play-levels.js, as the town or the hall is changed to
  // 「往前走兩公尺，然後跳舞」: the walk is seen from the street's view, and danced there she was 9% of the picture (issue 2655). The dance has its own shot from its first step.
  let danceNext = false;
  function run(steps, { afterSpeech = false, said = null } = {}) {
    const level = steps?.find(step => LEVEL_TOOLS.includes(step.name));
    if (level) return levelTool ? levelTool(level) : null;
    if (!active || !steps?.length) return null;
    for (const step of steps) if (step.name === 'camera') moveCamera(step.arguments.action);
    if (steps.some(step => step.name !== 'camera')) sent();
    const cab = steps.find(step => ['take_taxi', 'leave_taxi'].includes(step.name));
    if (cab) { mark('command', { said, steps: [describeTool(cab)] }); release('next-command'); const on = ride.on, text = cab.name === 'leave_taxi' ? leaveTaxi() : takeTaxi(nearestStop(), cab.arguments?.to); if (text && !on && ride.on) aim('street'); return text; }
    if (ride.on && steps.some(step => step.name !== 'camera')) { ride.cancel('command'); coach.run([{ name: 'stop' }]); }
    const shot = shotForSteps(steps);
    if (shot) aim(shot);
    danceNext = shot === 'street' && steps.some(step => step.name === 'dance');
    const moves = steps.filter(step => step.name !== 'camera');
    mark('command', { said, steps: steps.map(describeTool) });
    // On foot to a place, as in a taxi (above): what she is told now is instead of it. Behind the walk it was lost at the door: 「好，跳 10 秒輕快的舞」, and she went in (random walks 812810, 570194).
    if (moves.length && coach.state.going) coach.run([{ name: 'stop' }]);
    // A new dance replaces the one she is dancing, at once (music too): not after it (issue 227).
    if (moves.some(step => step.name === 'dance') && coach.state.doing === 'dance') { coach.run([{ name: 'stop' }]); cheerFollows(null); }
    // She dances to the person: round to the camera first where it could not stand before her (a house), or she was stopped in the middle of a turn.
    if (moves[0]?.name === 'dance' && shot === 'dance' && base) { const to = Math.atan2(base.pos[0], base.pos[2]), off = to - coach.state.heading; if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > .05) coach.turnTo(to); }
    if (afterSpeech && moves.some(step => step.name === 'dance')) {
      release('next-command'); held = { steps: moves, deadline: clock() + 1.5 };
      mark('wait-speech');
      const style = moves.find(step => step.name === 'dance')?.arguments?.style;
      // The answer is short, so she starts soon: 「好，全壘打舞！」
      const cheerName = { homerun: '全壘打舞', hit: '安打舞', strikeout: '三振舞' }[style]; if (cheerName) return `好，${cheerName}！`;
    } else { release('next-command'); coach.run(moves); }
    return `好，${steps.map(describeTool).join('，再')}。`;
  }
  // The top button (#play-mode) is the levels' panel's (flow/level-panel.js, issue 656): it draws it and its
  // press comes back here as setMode(), as the voice's does.

  // Each frame while active: move the stage, keep the camera and the shadow with the coach.
  // seen: the kitten the camera is at now ({ x, z }): the light whose shadow reaches 2.5 m is over it, as she is not in the picture.
  function update(dt, seen = null) {
    if (!active) return null;
    if (worldShown) { drive(Math.min(dt, 1), ride.inside || ride.boarding ? null : { x: coach.state.x, z: coach.state.z }); ride.update(Math.min(dt, 1)); cats.clear(coach.state.dance ? { from: camera.position, to: coach.state } : null); cats.update(clock()); world.userData.update(clock()); }
    if (coachStage.visible === ride.inside) coachStage.visible = !ride.inside; // in the car she is not seen
    behindTaxi(dt);
    if (held && clock() > held.deadline) release(speaking ? 'speech-too-long' : 'no-speech');
    // A dance keeps time with its music (the audio clock), not with the frames: slow frames
    // (a busy phone, a hidden page) made her fall seconds behind the music.
    const d = coach.state.dance;
    if (!dt && cheering != null && d) cheerStart = clock() - d.t; // all of it paused: the music waits at its place too
    if (cheering != null && d?.id === cheering) dt = Math.max(dt, Math.min(d.seconds - d.t, clock() - cheerStart - d.t));
    for (; dt > .25; dt -= .25) coach.update(.25); // the coach takes at most 0.25 s a step
    const motion = crouched(coach.update(dt), ride.stoop), s = coach.state;
    cheerFollows(s.dance);
    if (danceNext && s.doing === 'dance') { danceNext = false; if (base?.kind === 'street') aim('dance'); }
    const high = ground(); mountains.userData.whole = high > .5 || cars.some(c => c.state.y > .5); mountains.userData.follow?.(camera);
    coachStage.position.set(s.x, high + s.y + (ride.inside || ride.boarding ? 0 : offMat(s.x, s.z)), s.z); coachStage.rotation.set(0, s.heading, 0);
    now.set(s.x, high, s.z);
    const moved = now.clone().sub(last);
    if (moved.lengthSq() > 0) { stageCamera.addPosition(moved); stageCamera.addTarget(moved); last.copy(now); }
    if (lights?.key && keyBase) { const at = lights.key.target.position; at.copy(now); if (seen) { at.x = seen.x; at.z = seen.z; } lights.key.position.copy(keyBase).add(at); }
    direct(); meet();
    return motion;
  }

  // The tools on the page, MCP-shaped: list() → [{name, description, inputSchema}], call(name, args).
  // A cat or her pet tapped while she walks or dances: she stops for it. Danced on, the picture out of her eyes went round with her head.
  const stillFor = () => ({ busy: ['walk', 'dance'].includes(coach.state.doing), hold: () => { sent(); coach.run([{ name: 'stop' }]); } });
  const api = {
    // Only set_play_mode until 娛樂模式 is on; then every coach tool.
    list: () => (active ? [PLAY_TOOL, ...COACH_TOOLS] : [PLAY_TOOL]).map(t => ({ ...t })),
    call(name, args = {}) {
      if (name === 'set_play_mode') return { ok: true, text: setMode(args?.on !== false) };
      if (LEVEL_TOOLS.includes(name)) { const step = name === 'again_level' ? { name, arguments: {} } /* no tool of the coach's list: 「再一次」 is the level's */ : checkTool(name, args); const text = step && levelTool ? levelTool(step) : null; return text != null ? { ok: true, text } : { ok: false, error: `現在不能用 ${name}` }; }
      if (!active) return { ok: false, error: '請先離開瑜伽館，到外面的小鎮（set_play_mode）。' };
      if (name === 'back_to_practice') return { ok: true, text: setMode(false) };
      const step = checkTool(name, args);
      if (!step) return { ok: false, error: `看不懂的工具或參數：${name}` };
      return { ok: true, text: run([step]), arguments: step.arguments };
    },
    get timeline() { return timeline.map(e => ({ ...e })); },
    get state() { return { active, waiting: Boolean(held), ...coach.state, cheer: cheer.playing, ride: ride.state?.phase ?? null, cameraDistance: camera.position.distanceTo(controls.target), camera: relative(), adjust: adjustSaid(), shot: base?.kind || null }; },
    // Checks: where the camera is and what it looks at (not in state: state is read every frame).
    get car() { return ride.car.state; },
    /** Every taxi, where it is (issue 1301). */
    get cars() { return cars.map(c => c.state); },
    /** The taxi ride she is on ({ phase, from, to }), or null. */
    get ride() { return ride.state; },
    // The taxi and what can stand before it (car-cameras.js), while the open town is shown.
    get taxi() { return active && worldShown ? { taxis: cars.map(c => ({ car: c.object, state: c.state })), blockers: [world], riding: ride.riding, mine: cars.indexOf(ride.car) } : null; },
    /** The cars themselves: how far each has to go (town-map.js). */
    get taxiCars() { return cars; },
    /** In the taxi: the stop it comes to next, in how many seconds, and what is said there. */
    get arrival() { const r = ride.state; if (r?.phase !== 'ride') return null; const at = STOPS[r.to], out = r.off === r.to; return { in_seconds: Math.round(ride.car.wayTo(at.s) / RIDE.speed), text: out ? `${at.name}到了，下車囉！` : `${at.name}到了。要下車就點站牌，或點想去的地方。` }; },
    // The town's kittens and what can stand before them (kitten-look.js), while the open town is shown.
    get kittens() { return active && worldShown ? { key: 'town', cats, blockers: [world], ...stillFor(),
      // How far she is from one, whether she stands still, walking up to it and turning to it.
      far: s => Math.hypot(s.x - coach.state.x, s.z - coach.state.z), still: !coach.state.busy, walk: s => { sent(); const goes = goTo({ ...besideKitten(s, coach.state) }); tellOut(); return goes; }, face: s => coach.turnTo(Math.atan2(s.x - coach.state.x, s.z - coach.state.z)) } : null; },
    /** Her own pet, for a tap on it (issue 2529): by her side already, so she stops and turns to it; in a level's lesson the caller holds the lesson. */
    get petPlace() { if (!pet.pet || !pet.group.visible) return null; if (!active || !worldShown) return { key: 'pet', cats: pet.cats, blockers: [] };
      return { key: 'pet', cats: pet.cats, blockers: [world], ...stillFor(), face: s => coach.turnTo(Math.atan2(s.x - coach.state.x, s.z - coach.state.z)) }; },
    cameraView: () => ({ camera: camera.position.toArray().map(v => +v.toFixed(2)), target: controls.target.toArray().map(v => +v.toFixed(2)) }),
  };
  // The open map shown or hidden while playing; shown again, its sky comes back too.
  const setWorld = (shown, { over = false } = {}) => { overlooked = Boolean(over); if (!shown) ride.cancel('level', { place: false }); coachStage.visible = true; worldShown = Boolean(shown); world.visible = active && worldShown; again(); if (active && worldShown) scene.background = new THREE.Color(SKY); };
  // Walks her along the points (the town's roads) at once, instead of what she was doing.
  const go = points => { if (active) { ride.cancel('walk'); coach.go(points); aim('street'); } return active; };
  // Stands her at x, z at once (the camera is set by whoever calls this).
  const place = (x, z, heading = 0) => { if (!active) return false; ride.cancel('placed', { place: false }); coachStage.visible = true; coach.place(x, z, heading); coachStage.position.set(x, groundAt(x, z) + offMat(x, z), z); coachStage.rotation.set(0, heading, 0); last.set(x, groundAt(x, z), z); return true; };
  // A tap on a taxi stop's sign: she takes the taxi from there (high: the screen's height in pixels).
  const stopAt = (x, y, high) => (active && worldShown ? stops.hit(x, y, camera, high, [world]) : null);
  const taxiStops = { what: (x, y, high) => { const id = stopAt(x, y, high); return id ? { kind: 'taxi-stop', name: id } : null; },
    tap(x, y, high) { const id = stopAt(x, y, high); if (!id) return false; onRuntime('tap', { phase: 'taxi-stop', code: id }); sent();
      if (seated()) { const text = outAt(id); if (ride.state?.phase !== 'out') say(text); return true; } // in the taxi: out there (issue 1376)
      const on = ride.on, text = takeTaxi(id); if (!on || ride.state?.phase === 'walk') aim('street'); say(text); return true; } };
  // The town seen from above, out of a level (flow/overlook.js): its taxi drives and its cats move, she is not in it.
  let aliveAt = 0;
  const alive = () => { const t = clock(), dt = Math.min(.25, Math.max(0, t - aliveAt)); aliveAt = t; drive(dt, null); cats.update(t); world.userData.update(t); };
  // What stands on a slope goes with it when that side is not drawn (issue 1159): the tower's house on the hill.
  const slope = { put: (object, x, z) => mountains.userData.alongSide(object, sideOf(x, z)), drop: object => mountains.userData.forget(object) };
  return { follow, tapStreet, restUnseen, prepare: () => again(), setPet: next => { pet.set(next); again(); } /* her pet in the town: { kind, look } or null (flow/my-pets.js says which) */, get pet() { return pet.spot; }, get view() { return { facing: streetFacing, wide: base?.kind === 'town' }; } /* the way the street's view looks, or the whole town's: kept over a reload (issue 1185) */, slope, taxiStops, alive, setMode, tellOut, run, speech, cheer, get timeline() { return timeline.map(e => ({ ...e })); }, go, goTo, place, update, setWorld, world, setLevelTool: fn => { levelTool = fn; }, setLeave: fn => { leave = fn; }, setSent: fn => { sent = fn; }, active: () => active,
    // The camera (issue 206): aim at a shot; hold the director while something else moves the camera
    // (a door opening); the bird's-eye view (「俯瞰街景」) and how far and how low it may go are the map's.
    // 相機遠近 changed (issue 222): it glides to the new distance.
    rezoom: () => { if (active && base) glideOn(); },
    aim, setHold: fn => { hold = fn; }, setBefore: fn => { before = fn; }, setOverview: fn => { overviewHook = fn; }, setRange: fn => { range = fn; }, town: TOWN_SIZE, api, get state() { return api.state; } };
}
