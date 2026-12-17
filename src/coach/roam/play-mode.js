// 娛樂模式: the coach leaves the mat and walks, turns, jumps and dances on an open map when the
// person asks (voice: 「打開娛樂模式」, then 「向左轉九十度」「往前走兩公尺」…, or the button).
// The course pauses; the practice AI is unchanged. The same tools are on the page as
// window.__yoga2Tools (list / call), in the MCP tool shape, for any AI that drives the page.
import * as THREE from 'three';
import { COACH_TOOLS, LEVEL_TOOLS, checkTool, describeTool } from '../talk/coach-tools.js?v=0.18.19';
import { createPlayCoach, crouched } from './play-motion.js?v=0.18.19';
import { CHEERS } from '../../devices/sound-out/index.js?v=0.18.19';
import { createPlayWorld } from './play-world.js?v=0.18.19';
import { createCar } from './play-car.js?v=0.18.19';
import { STOPS, createTaxiStops } from './taxi-stops.js?v=0.18.19';
import { createTaxiRide } from './taxi-ride.js?v=0.18.19';
import { createTownKittens, besideKitten } from './play-kittens.js?v=0.18.19';
import { routeTo, walkLength } from './level-layout.js?v=0.18.19';
import { STREET, EYE_Y, CLOSE_TURNS, nearness, PLAY_FOV, REACH, closeShot, rideShot, rowShot, zoomShot, shotForSteps, onShot, createStageCamera } from '../../devices/stage-camera/index.js?v=0.18.19';
import { cameraZoom } from '../../devices/stage-camera/camera-settings.js?v=0.18.19';
import { el } from '../../devices/display/dom.js?v=0.18.19';

const SKY = 0xcfe3ee;
export const PLAY_TOOL = Object.freeze({ name: 'set_play_mode', description: '打開或關閉娛樂模式；只有打開時教練才會離開瑜伽墊走動。', inputSchema: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] } });
// No sound-out device given (a test): the cheer dances run silent.
const NO_CHEER = Object.freeze({ start() {}, stop() {}, prime() {}, setMuted() {}, resume() {}, suspend() {}, state: 'none', playing: false, muted: false });
export function setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera = createStageCamera({ camera, controls }), lights, cheer = NO_CHEER, lowPower = false, carUrl = null, onChange = () => {}, onRuntime = () => {}, say = () => {} }) {
  const coach = createPlayCoach();
  // The baseball cheer dances have their own music (devices/sound-out/cheer.js), from her first step to her last.
  let cheering = null; // `cheer`: the sound-out device's cheer music, given by app.js
  // The cheer music's clock is woken on each tap by the sound-out device (devices/sound-out/wish.js, issue 655).
  // The timeline (issue 227): what was asked, what she says, does, what the camera shows and what
  // sound plays, one event each, for the debug bundle (diagnostics.play.timeline) and the report.
  const clock = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
  const timeline = []; let speaking = false;
  function mark(event, extra = {}) {
    const s = coach.state;
    timeline.push({ at: +clock().toFixed(2), time: new Date().toISOString(), event, doing: s.doing, dance: s.dance?.style || null, shot: manual ? 'person' : want?.kind || null, music: cheer.playing, speaking, ...extra });
    if (timeline.length > 80) timeline.splice(0, timeline.length - 80);
  }
  let dancePart = null, cheerStart = 0;
  function cheerFollows(dance) {
    const id = dance && CHEERS[dance.style] ? dance.id : null;
    if (dance && CHEERS[dance.style] && dance.style === 'homerun') {
      const part = dance.t >= dance.seconds * CHEERS.homerun.turnAt ? 'turn' : 'hops';
      if (part !== dancePart && part === 'turn') mark('homerun-turn', { sound: 'crash' });
      dancePart = part;
    } else dancePart = null;
    if (id === cheering) return;
    if (cheering != null) mark('dance-end');
    cheering = id;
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
  // The car on the near street (play-car.js): it moves with the frames while the town is shown and gives way to her.
  const car = createCar({ lowPower, url: carUrl, onRuntime }); world.add(car.object);
  // The two taxi stops and the ride between them (issue 864): taxi-ride.js has her while it is on; whatever else she is asked to do ends it (go, run, place, setMode, setWorld).
  const stops = createTaxiStops({ lowPower }); world.add(stops.group);
  const ride = createTaxiRide({ coach, car, onStep(phase, { from, to, reason }) {
    mark('taxi', { phase, from, to, ...(reason ? { reason } : {}) }); onRuntime('taxi', { phase, code: `${from}-${to}`, ...(reason ? { source: reason } : {}) });
    if (phase === 'door') { yaw = rideYaw(); aim('ride'); }
    if (phase === 'out') say(`${STOPS[to].name}到了，下車囉！`);
    if (phase === 'done' && base?.kind === 'ride') aim('street');
  } });
  // The way the camera behind the taxi looks: along the road and a little towards the town (straight on it saw only rock),
  // following the car a little late.
  const TO_TOWN = .42; let yaw = 0;
  const rideYaw = () => { const h = car.state.heading, town = car.townSide().heading - h; return h + TO_TOWN * Math.sign(Math.sin(town)); };
  const takeTaxi = id => { if (!active || !worldShown) return null; const at = STOPS[id]; return ride.call(id) ? `好，到${at.name}坐計程車，去${at.id === 'west' ? '東' : '西'}站。` : ride.riding ? '已經在計程車上了。' : `好，正要去${at.name}坐計程車。`; };
  const nearestStop = () => Object.values(STOPS).reduce((a, b) => (walkLength(coach.state, b) < walkLength(coach.state, a) ? b : a)).id;
  const cats = createTownKittens({ lowPower }); world.add(cats.group);
  const mat = coachStage.getObjectByName('Yoga2PracticeMat');
  const keyBase = lights?.key ? lights.key.position.clone() : null;
  if (lights?.key) scene.add(lights.key.target);
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let active = false, savedBackground = null, savedLimits = null, startView = null;
  // A level's venue hides the open map while the coach still moves (play-levels.js).
  let worldShown = true;
  // headY: her eyes; the camera aims at them the closer it comes.
  const CAMERA = { min: 1.2, max: 14, step: .7, headY: EYE_Y };
  let savedFov = null;
  // The camera tool: closer / farther along the line to the coach, or to her front / side / back.
  function moveCamera(action) {
    if (action === 'overview') return overviewHook?.();
    pivotOnCoach('command'); // closer / farther / a side are about her, not the point the street shot aims at
    const offset = camera.position.clone().sub(controls.target);
    let distance = offset.length();
    if (action === 'closer' || action === 'farther') distance = Math.max(CAMERA.min, Math.min(CAMERA.max, action === 'closer' ? distance * CAMERA.step : distance / CAMERA.step));
    else {
      const angle = coach.state.heading + { front: 0, side: Math.PI / 2, back: Math.PI }[action];
      const flat = Math.hypot(offset.x, offset.z) || 1;
      offset.set(Math.sin(angle) * flat, offset.y, Math.cos(angle) * flat);
    }
    if (startView) {
      const near = Math.max(0, Math.min(1, (startView.distance - distance) / (startView.distance - CAMERA.min)));
      const y = startView.y + (CAMERA.headY - startView.y) * near, lift = y - controls.target.y;
      controls.target.y = y; camera.position.y += lift;
    }
    stageCamera.copyPosition(controls.target).add(offset.setLength(distance)); stageCamera.update();
  }

  // The camera is the program's unless the person moves it (issue 206, camera-director.js): each
  // command picks a shot (street: following her on the map; close: she performs) and the camera
  // glides there; every frame it checks the camera is still on that shot and glides back if not
  // (a door left half-turned, a level left). A pinch or drag, or a camera command, is the person's:
  // then the camera stays where they put it until the next command or the next place.
  const GLIDE_MS = 700;
  let manual = false, want = null, glide = null, hold = () => false, overviewHook = null;
  const feet = () => { const s = coach.state; return [s.x, 0, s.z]; };
  function offsets() {
    const [x, y, z] = feet();
    return { pos: [camera.position.x - x, camera.position.y - y, camera.position.z - z], target: [controls.target.x - x, controls.target.y - y, controls.target.z - z] };
  }
  function put(o) {
    const [x, y, z] = feet();
    stageCamera.setTarget(x + o.target[0], y + o.target[1], z + o.target[2]);
    stageCamera.setPosition(x + o.pos[0], y + o.pos[1], z + o.pos[2]);
    const d = camera.position.distanceTo(controls.target);
    if (controls.maxDistance < d) stageCamera.limits.maxDistance = d + 1;
    if (controls.minDistance > d) stageCamera.limits.minDistance = Math.max(.05, d - .1); // 0.25x comes closer than CAMERA.min
    stageCamera.lookAt(controls.target); stageCamera.update();
  }
  // The close shot with nothing of the town between the camera and her (the first clear one of
  // CLOSE_TURNS); in a level the town is hidden and the venue says what is open (a net post stood before her face).
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3();
  let open = null; // what the place she has come into says is open (flow/place-behind.js)
  function clearClose() {
    const h = coach.state.heading, [x, , z] = feet();
    if (!world.visible) return (open && [0, .3, -.3, .6, -.6, 1.2, -1.2].map(turn => closeShot(h + turn, camera.fov, cameraZoom())).find(s => open({ x, z }, new THREE.Vector3(x + s.pos[0], s.pos[1], z + s.pos[2])))) || closeShot(h, camera.fov, cameraZoom());
    for (const turn of CLOSE_TURNS) {
      const shot = closeShot(h + turn, camera.fov, cameraZoom());
      from.set(x, 1.2, z); to.set(x + shot.pos[0], shot.pos[1], z + shot.pos[2]);
      const length = from.distanceTo(to); ray.set(from, to.sub(from).normalize()); ray.far = length + .4;
      if (!ray.intersectObject(world, true).length) return shot;
    }
    return closeShot(h, camera.fov, cameraZoom());
  }
  // kind: 'street' | 'close' | 'row' | 'keep'; now: jump there (a new place) instead of gliding.
  // The camera is the program's shot plus the person's adjustment (issue 305, the person: 「把程式的調整
  // 加上人的調整，手指上滑是調多少，zoom in 多少，人的調整換場景時就歸零」): how many degrees their swipes
  // turned it (left/right, up/down) and how many times their pinch zoomed. A new shot keeps it; a new
  // place (aim … now) and leaving or entering the town reset it.
  // The value itself is kept by the camera (stageCamera.person, issue 710); here it is laid over the map's shots.
  const person = stageCamera.person, DEG = 180 / Math.PI;
  // As low as the orbit lets it here (map-view.js): lower, the two would pull it up and down in turn.
  const reach = () => ({ upMinDeg: Math.max(-5, 90 - (controls.maxPolarAngle ?? Math.PI) * DEG), upMaxDeg: 89 });
  let base = null, from0 = null, finger = false, lead = null;
  const adjustSaid = () => { const a = person.value; return { turnDeg: Math.round(a.turnDeg) + 0, upDeg: Math.round(a.upDeg) + 0, zoom: +(1 / a.zoom).toFixed(2) }; };
  const sphere = (pos, target) => { const o = pos.map((v, i) => v - target[i]), r = Math.hypot(...o); return { r, az: Math.atan2(o[0], o[2]), el: Math.asin(Math.max(-1, Math.min(1, o[1] / (r || 1)))) }; };
  const withAdjust = shot => ({ kind: shot.kind, ...person.apply(shot.pos, shot.target, { ...reach(), eyeY: shot.kind === 'person' ? null : EYE_Y }) });
  function aim(kind, { now = false, open: said = null } = {}) {
    if (!active) return false; if (now) open = said;
    // What the finger has changed so far is the person's, also when the program picks its next shot right now.
    if (now) { person.reset(); from0 = null; settling = null; } else takeAdjust();
    manual = !now && finger; lead = null; if (manual) from0 = seen(); else settling = null;
    if (kind === 'keep' || !kind) return true;
    base = kind === 'street' ? zoomShot(STREET.pos, STREET.target, Math.max(1, cameraZoom())) /* only farther, never closer (0.5x put it on a roof) */ : kind === 'ride' ? rideShot(yaw, cameraZoom()) : kind === 'row' ? rowShot(camera.fov, camera.aspect) : clearClose();
    base.kind = kind; want = withAdjust(base);
    mark('camera-shot', { kind, now, adjust: adjustSaid(), ...(now ? relative() : {}) });
    glide = now || manual ? null : { from: offsets(), start: performance.now() };
    if (now) put(want);
    return true;
  }
  function direct() {
    if (!active || manual || !want || hold()) return;
    if (!glide && base?.kind === 'ride') return put(want); // it turns with the road all the time
    if (!glide) { if (onShot(offsets(), want)) return; glide = { from: offsets(), start: performance.now() }; }
    const k = Math.min(1, (performance.now() - glide.start) / GLIDE_MS), e = k * k * (3 - 2 * k), mix = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    put({ pos: mix(glide.from.pos, want.pos), target: mix(glide.from.target, want.target) });
    if (k >= 1) { glide = null; mark('camera-shot-done', { kind: want.kind, ...relative() }); }
  }
  // Behind the taxi: as the road turns, the shot turns after it.
  function behindTaxi(dt) {
    if (base?.kind !== 'ride' || !ride.riding) return;
    const off = rideYaw() - yaw; yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 1.8));
    base = { ...rideShot(yaw, cameraZoom()), kind: 'ride' }; want = withAdjust(base);
  }
  // A camera command (「近一點」「左邊」…) is about her: the pivot moves onto her eyes first, and from
  // farther than CAMERA.max the camera comes close (issue 305). A touch does none of this (below).
  const PIVOT_Y = EYE_Y;
  function pivotOnCoach(reason = 'command') {
    const [x, , z] = feet();
    const before = controls.target.clone();
    stageCamera.setTarget(x, PIVOT_Y, z);
    const offset = camera.position.clone().sub(controls.target), from = offset.length();
    if (from > CAMERA.max) {
      // From the high street shot: in front of her at a person's view, 8 m away, 25° above her
      // (straight from above she was a dot), on the side the camera was.
      const flat = Math.hypot(offset.x, offset.z), h = flat > 1e-3 ? [offset.x / flat, offset.z / flat] : [Math.sin(coach.state.heading), Math.cos(coach.state.heading)];
      const near = 8, up = 25 * Math.PI / 180;
      stageCamera.setPosition(x + h[0] * near * Math.cos(up), PIVOT_Y + near * Math.sin(up), z + h[1] * near * Math.cos(up));
    }
    const d = camera.position.distanceTo(controls.target);
    stageCamera.limits.maxDistance = Math.max(CAMERA.max, d + .01);
    if (controls.minDistance > d) stageCamera.limits.minDistance = Math.max(.05, d - .1);
    stageCamera.lookAt(controls.target); stageCamera.update();
    mark('camera-person', { reason, from: +from.toFixed(1), to: +d.toFixed(1), pivotMoved: +before.distanceTo(controls.target).toFixed(1) });
  }
  // While a finger is down the camera follows the finger only; what the finger changed, from where the camera was when
  // it came down, is added to the person's adjustment, which stays on every later shot (issue 710: it was measured from
  // the program's shot, so a touch while the camera was still gliding there counted the rest of the glide as the
  // person's, and a command before the swipe had come to rest threw the swipe away).
  // A swipe coasts on after the finger lifts (OrbitControls damping): the adjustment is taken once the
  // camera has come to rest (or after 2 s).
  let settling = null;
  const seen = () => sphere(camera.position.toArray(), controls.target.toArray());
  controls.addEventListener?.('start', () => {
    if (!active) return;
    // The camera stands where a command put it (「近一點」, 「俯瞰街景」): that view is the shot the finger starts from.
    if (manual && !from0) { const o = offsets(); base = { pos: person.without(o.pos, o.target), target: o.target, kind: 'person' }; }
    if (!from0) { from0 = seen(); lead = null; } finger = true; manual = true; glide = null; settling = null;
  });
  controls.addEventListener?.('end', () => { finger = false; if (active && manual && from0) settling = { since: clock(), at: camera.position.clone() }; });
  // While the fingers pinch, the program's part follows them: the point it looks at goes to her eyes and the camera
  // comes level with them as it nears (issue 713), not in one go after they lift. lead: what it has added so far.
  function follow() {
    if (!manual || !from0 || !base || base.kind === 'person') return;
    const now = seen(), was = person.value.zoom, at = r => { const s = zoomShot(base.pos, base.target, was * r / from0.r, EYE_Y); return { y: s.target[1], up: sphere(s.pos, s.target).el }; };
    if (!lead) { const s = at(from0.r); lead = { ...s, up0: s.up }; }
    const next = at(now.r), dy = next.y - lead.y, up = next.up - lead.up; if (Math.abs(dy) < 1e-5 && Math.abs(up) < 1e-5) return;
    const el = Math.max(reach().upMinDeg / DEG, Math.min(1.55, now.el + up)), t = controls.target;
    stageCamera.setTarget(t.x, t.y + dy, t.z); stageCamera.setPosition(t.x + now.r * Math.cos(el) * Math.sin(now.az), t.y + now.r * Math.sin(el), t.z + now.r * Math.cos(el) * Math.cos(now.az));
    stageCamera.lookAt(controls.target); lead.y = next.y; lead.up += el - now.el; if (settling) settling.at.copy(camera.position);
  }
  // On the street the camera follows behind her, so coming up close showed the back of her head: standing still, she
  // turns round to look at the person (issue 713: 「眼對眼」). Once each time they come near: after that a swipe goes
  // round her as always.
  let met = false;
  function meet() {
    if (base?.kind !== 'street') { met = false; return; }
    const at = seen(), near = nearness(at.r, sphere(base.pos, base.target).r);
    if (near < .5) met = false;
    else if (near > .8 && !met && !finger && !hold()) met = coach.turnTo(at.az);
  }
  function settle() {
    if (!settling) return;
    const still = camera.position.distanceTo(settling.at) < 1e-3; settling.at.copy(camera.position);
    if (!still && clock() - settling.since < 2) return;
    settling = null; takeAdjust();
  }
  function takeAdjust() {
    if (!active || !manual || !from0) return;
    const at = seen(), was = from0, turn = Math.atan2(Math.sin(at.az - was.az), Math.cos(at.az - was.az)), up = at.el - was.el - (lead ? lead.up - lead.up0 : 0), zoom = was.r > 1e-6 ? at.r / was.r : 1;
    from0 = null; lead = null; manual = false;
    // A tap is not a camera setting (issue 625: every tap on the town was taken as one, and the view moved under the
    // finger): under half a degree and 1 % of distance the person's adjustment stays as it was.
    if (Math.abs(turn) < .009 && Math.abs(up) < .009 && Math.abs(zoom - 1) < .01) return;
    person.add({ turnDeg: turn * DEG, upDeg: up * DEG, zoom });
    if (base) want = withAdjust(base);
    mark('camera-set', { adjust: adjustSaid(), ...relative() });
  }
  // Every camera setting is the camera relative to her (issue 305, the person: 「所有的調整都是設定相機跟教練
  // 相對距離…水平（左右滑）的角度、高度（上下滑）的角度、遠近（雙指和或分）」): the horizontal angle
  // around her (0 = from the town's front, the street view's side; it stays when she turns), the height
  // angle above her chest, and the distance. A swipe left/right, a swipe up/down and a pinch change
  // exactly these; as she walks the camera moves with her and keeps all three.
  function relative() {
    const s = coach.state, o = camera.position.clone().sub(new THREE.Vector3(s.x, PIVOT_Y, s.z)), flat = Math.hypot(o.x, o.z);
    const around = Math.atan2(o.x, o.z), wrap = a => ((a * 180 / Math.PI + 540) % 360) - 180;
    return { horizontalDeg: Math.round(wrap(around)), heightDeg: Math.round(Math.atan2(o.y, flat) * 180 / Math.PI), distance: +o.length().toFixed(1) };
  }

  // Leaving play mode by hand (button, voice) may be a walk instead (play-levels.js: she walks to
  // the 瑜伽館's door first); the walk's reply, or null to switch at once.
  let leave = null;
  function setMode(on) {
    on = Boolean(on);
    if (!on && leave) { const text = leave(); if (text != null) return text; }
    stageCamera.takeBack(); // a kitten was looked at: first the camera is where this place had it
    if (on === active) return on ? '已經在外面的小鎮了，可以叫我走路、轉身、跳或跳舞。' : '';
    active = on;
    ride.cancel('play-mode', { place: false }); coachStage.visible = true;
    held = null; coach.reset(); cheerFollows(null);
    manual = false; want = null; glide = null; base = null; settling = null; from0 = null; finger = false; person.reset();
    // The stage goes back to the mat first, so the mat keeps its place when it is attached back.
    coachStage.position.set(0, 0, 0); coachStage.rotation.y = 0; coachStage.updateMatrixWorld(true);
    if (mat) (on ? scene : coachStage).attach(mat); // the mat stays where it is while the coach walks
    world.visible = on && worldShown;
    if (on) { savedBackground = scene.background; scene.background = new THREE.Color(SKY); } else scene.background = savedBackground;
    coachStage.position.set(0, 0, 0); coachStage.rotation.y = 0; last.set(0, 0, 0);
    if (lights?.key && keyBase) { lights.key.position.copy(keyBase); lights.key.target.position.set(0, 0, 0); }
    // Closer and farther than the practice view allows while playing; back to the practice limits after.
    // The practice room draws only 40 m ahead (devices/stage-camera REACH); the town reaches past
    // 100 m. With the practice far plane a low view cut the far houses and the grass away, leaving
    // a piece of roof floating at 第 2 關 (the person, 2026-12-12: 「看起來3d 多一個東西在第二關」).
    // The town keeps its 35° lens; the yoga room's is longer (issue 457) and comes back after.
    if (on) { savedFov = camera.fov; stageCamera.far = REACH.open; stageCamera.fov = PLAY_FOV; stageCamera.project(); }
    else if (savedFov != null) { stageCamera.far = REACH.room; stageCamera.fov = savedFov; savedFov = null; stageCamera.project(); }
    if (on) { savedLimits = { min: controls.minDistance, max: controls.maxDistance }; stageCamera.limits.minDistance = CAMERA.min; stageCamera.limits.maxDistance = CAMERA.max; startView = { distance: camera.position.distanceTo(controls.target), y: controls.target.y }; }
    else if (savedLimits) { stageCamera.limits.minDistance = savedLimits.min; stageCamera.limits.maxDistance = savedLimits.max; }
    const place = el(document, 'place-name'); if (place) place.textContent = on ? '小鎮' : '瑜伽館';
    document.documentElement.dataset.playMode = on ? 'on' : 'off';
    onRuntime('play-mode', { phase: on ? 'on' : 'off' });
    onChange(on);
    return on ? '離開瑜伽館，到外面的小鎮玩。可以說「向左轉九十度」「往前走兩公尺」「跳三下」「跳舞」「去第一關」「回瑜伽館」。' : '回到瑜伽館，繼續練習。';
  }
  // The levels' tools (go_level, next_level, back_to_map) go to play-levels.js (setLevelTool).
  let levelTool = null;
  function run(steps, { afterSpeech = false, said = null } = {}) {
    const level = steps?.find(step => LEVEL_TOOLS.includes(step.name));
    if (level) return levelTool ? levelTool(level) : null;
    if (!active || !steps?.length) return null;
    for (const step of steps) if (step.name === 'camera') { takeAdjust(); manual = true; from0 = null; glide = null; moveCamera(step.arguments.action); }
    if (steps.some(step => step.name === 'take_taxi')) { mark('command', { said, steps: ['坐計程車到另一站'] }); release('next-command'); const on = ride.on, text = takeTaxi(nearestStop()); if (text && !on) aim('street'); return text; }
    if (ride.on && steps.some(step => step.name !== 'camera')) { ride.cancel('command'); coach.run([{ name: 'stop' }]); }
    const shot = shotForSteps(steps);
    if (shot) aim(shot);
    const moves = steps.filter(step => step.name !== 'camera');
    mark('command', { said, steps: steps.map(describeTool) });
    // A new dance replaces the one she is dancing, at once (music too): not after it (issue 227).
    if (moves.some(step => step.name === 'dance') && coach.state.doing === 'dance') { coach.run([{ name: 'stop' }]); cheerFollows(null); }
    if (afterSpeech && moves.some(step => step.name === 'dance')) {
      release('next-command'); held = { steps: moves, deadline: clock() + 1.5 };
      mark('wait-speech');
      const style = moves.find(step => step.name === 'dance')?.arguments?.style;
      // The answer is short, so she starts soon: 「好，全壘打舞！」
      if (CHEERS[style]) return `好，${{ homerun: '全壘打舞', hit: '安打舞', strikeout: '三振舞' }[style]}！`;
    } else { release('next-command'); coach.run(moves); }
    return `好，${steps.map(describeTool).join('，再')}。`;
  }
  // The top button (#play-mode) is the levels' panel's (flow/level-panel.js, issue 656): it draws it and its
  // press comes back here as setMode(), as the voice's does.

  // Each frame while active: move the stage, keep the camera and the shadow with the coach.
  function update(dt) {
    if (!active) return null;
    if (worldShown) { car.update(Math.min(dt, 1), ride.inside || ride.boarding ? null : { x: coach.state.x, z: coach.state.z }); ride.update(Math.min(dt, 1)); cats.update(clock()); }
    if (coachStage.visible === ride.inside) coachStage.visible = !ride.inside; // in the car she is not seen
    behindTaxi(dt);
    if (held && clock() > held.deadline) release(speaking ? 'speech-too-long' : 'no-speech');
    // A cheer dance keeps time with its music (the audio clock), not with the frames: slow frames
    // (a busy phone, a hidden page) made her fall seconds behind the music.
    const d = coach.state.dance;
    if (cheering != null && d?.id === cheering) dt = Math.max(dt, Math.min(d.seconds - d.t, clock() - cheerStart - d.t));
    for (; dt > .25; dt -= .25) coach.update(.25); // the coach takes at most 0.25 s a step
    const motion = crouched(coach.update(dt), ride.stoop), s = coach.state;
    cheerFollows(s.dance);
    coachStage.position.set(s.x, s.y, s.z); coachStage.rotation.y = s.heading;
    now.set(s.x, 0, s.z);
    const moved = now.clone().sub(last);
    if (moved.lengthSq() > 0) { stageCamera.addPosition(moved); stageCamera.addTarget(moved); last.copy(now); }
    if (lights?.key && keyBase) { lights.key.position.copy(keyBase).add(now); lights.key.target.position.copy(now); }
    follow(); settle(); direct(); meet();
    return motion;
  }

  // The tools on the page, MCP-shaped: list() → [{name, description, inputSchema}], call(name, args).
  const api = {
    // Only set_play_mode until 娛樂模式 is on; then every coach tool.
    list: () => (active ? [PLAY_TOOL, ...COACH_TOOLS] : [PLAY_TOOL]).map(t => ({ ...t })),
    call(name, args = {}) {
      if (name === 'set_play_mode') return { ok: true, text: setMode(args?.on !== false) };
      if (LEVEL_TOOLS.includes(name)) { const step = checkTool(name, args); const text = step && levelTool ? levelTool(step) : null; return text != null ? { ok: true, text } : { ok: false, error: `現在不能用 ${name}` }; }
      if (!active) return { ok: false, error: '請先離開瑜伽館，到外面的小鎮（set_play_mode）。' };
      if (name === 'back_to_practice') return { ok: true, text: setMode(false) };
      const step = checkTool(name, args);
      if (!step) return { ok: false, error: `看不懂的工具或參數：${name}` };
      return { ok: true, text: run([step]), arguments: step.arguments };
    },
    get timeline() { return timeline.map(e => ({ ...e })); },
    get state() { return { active, waiting: Boolean(held), ...coach.state, cheer: cheer.playing, ride: ride.state?.phase ?? null, cameraDistance: camera.position.distanceTo(controls.target), camera: relative(), adjust: adjustSaid(), shot: manual ? 'person' : want?.kind || null }; },
    // Checks: where the camera is and what it looks at (not in state: state is read every frame).
    get car() { return car.state; },
    /** The taxi ride she is on ({ phase, from, to }), or null. */
    get ride() { return ride.state; },
    // The taxi and what can stand before it (car-cameras.js), while the open town is shown.
    get taxi() { return active && worldShown ? { car: car.object, state: car.state, blockers: [world] } : null; },
    // The town's kittens and what can stand before them (kitten-look.js), while the open town is shown.
    get kittens() { return active && worldShown ? { key: 'town', cats, blockers: [world], busy: coach.state.doing === 'walk',
      // How far she is from one, whether she stands still, walking up to it and turning to it.
      far: s => Math.hypot(s.x - coach.state.x, s.z - coach.state.z), still: !coach.state.busy, walk: s => go(routeTo(coach.state, besideKitten(s, coach.state))), face: s => coach.turnTo(Math.atan2(s.x - coach.state.x, s.z - coach.state.z)) } : null; },
    cameraView: () => ({ camera: camera.position.toArray().map(v => +v.toFixed(2)), target: controls.target.toArray().map(v => +v.toFixed(2)) }),
  };
  // The open map shown or hidden while playing; shown again, its sky comes back too.
  const setWorld = shown => { if (!shown) ride.cancel('level', { place: false }); coachStage.visible = true; worldShown = Boolean(shown); world.visible = active && worldShown; if (active && worldShown) scene.background = new THREE.Color(SKY); };
  // Walks her along the points (the town's roads) at once, instead of what she was doing.
  const go = points => { if (active) { ride.cancel('walk'); coach.go(points); aim('street'); } return active; };
  // Stands her at x, z at once (the camera is set by whoever calls this).
  const place = (x, z, heading = 0) => { if (!active) return false; ride.cancel('placed', { place: false }); coachStage.visible = true; coach.place(x, z, heading); coachStage.position.set(x, 0, z); coachStage.rotation.y = heading; last.set(x, 0, z); return true; };
  // A tap on a taxi stop's sign: she takes the taxi from there (high: the screen's height in pixels).
  const stopAt = (x, y, high) => (active && worldShown ? stops.hit(x, y, camera, high, [world]) : null);
  const taxiStops = { what: (x, y, high) => { const id = stopAt(x, y, high); return id ? { kind: 'taxi-stop', name: id } : null; },
    tap(x, y, high) { const id = stopAt(x, y, high); if (!id) return false; onRuntime('tap', { phase: 'taxi-stop', code: id }); const on = ride.on, text = takeTaxi(id); if (!on || ride.state?.phase === 'walk') aim('street'); say(text); return true; } };
  return { taxiStops, setMode, run, speech, cheer, get timeline() { return timeline.map(e => ({ ...e })); }, go, place, update, setWorld, world, setLevelTool: fn => { levelTool = fn; }, setLeave: fn => { leave = fn; }, active: () => active,
    // The camera (issue 206): aim at a shot; hold the director while something else moves the camera
    // (a door opening); the bird's-eye view (「俯瞰街景」) is the map's; directing: the program has it.
    // 相機遠近 changed (issue 222): the program's shot again at the new distance; a view the person
    // set by hand stays theirs.
    rezoom: () => { if (active && !manual && (want?.kind === 'street' || want?.kind === 'close' || want?.kind === 'ride' || want?.kind === 'row')) aim(want.kind); },
    aim, setHold: fn => { hold = fn; }, setOverview: fn => { overviewHook = fn; }, directing: () => Boolean(active && !manual && want), api, get state() { return api.state; } };
}
