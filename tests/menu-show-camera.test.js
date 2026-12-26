import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issues 578 and 579: the structure that must stay. The module is tested in tests/pause.test.js, the flows on a
// phone in scripts/release-test.mjs (issue 578, issue 579).
const levels = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

test('issue 578: the menu only holds and lets go of the pause; it pauses nothing itself', async () => {
  // Run, not read (issue 1751): whatever it asks of the pause is written down, and it may ask only hold and release.
  const { setupMenu } = await import('../src/flow/menu.js'), asked = [], told = [];
  const pause = new Proxy({}, { get: (_, name) => (...a) => asked.push([name, ...a]) });
  const menu = { open: false, addEventListener(t, f) { this.toggled = f; } };
  const document = { getElementById: id => (id === 'practice-settings' ? menu : null), addEventListener() {}, removeEventListener() {} };
  setupMenu({ document, pause, levels: () => { told.push('levels'); return null; }, say: w => told.push(w) });
  menu.open = true; menu.toggled(); menu.open = false; menu.toggled();
  assert.deepEqual(asked, [['hold', 'menu'], ['release', 'menu']]); assert.deepEqual(told, [], 'and tells nobody else');
  assert.match(app, /setupMenu\(\{ document, pause,/);
});

test('issue 578: the lesson, the levels (show, music, dance end) and her voice are parts of the pause', () => {
  // The parts are registered in flow/pause-parts.js (#1785), which tests/app-wiring.test.js runs.
  const parts = readFileSync(new URL('../src/flow/pause-parts.js', import.meta.url), 'utf8'); assert.match(app, /registerPauseParts\(pause,/);
  for (const part of ['lesson', 'levels', 'voice']) assert.match(parts, new RegExp(`pause\\.register\\('${part}'`));
  assert.match(levels, /pause\(\) \{ if \(pausedAt != null\) return;/); assert.match(levels, /player\.until \+= stood/);
  // A show going on from where it stood is run below; her voice's hush and unhush in tests/voice-guidance-panel.test.js (issue 1751).
  assert.match(app, /lastPlay && !pause\.paused \?/, 'walking and dancing: no time passes while paused');
});

test('issue 579: one place decides who has the camera; nobody saves and restores it', () => {
  assert.equal((app.match(/personCanMove = /g) || []).length, 1);
  assert.match(app, /stageCamera\.personCanMove = personMayMove\(\{ ready: state\.ready, gliding: kittenLook\?\.gliding, fingersForGame: levels\?\.fingersForGame\(\) \}\);/); // the rule: flow/stage-rules.js, run in tests/app-wiring.test.js
  // Release test 618: the value from the menu's last time was left over, and the first frame with it open was drawn.
  assert.match(app, /\n  pausedAdjust = null; \/\/ the menu is shut/);
  // 「這些rule 都很奇怪」: the glide to the mat does not take the camera; the person's touch ends it.
  assert.match(app, /onChange: \(\) => \{ levels\?\.endGlide\(\);/); assert.match(levels, /endGlide: \(\) => player\.endGlide\(\)/);
  assert.match(readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8'), /endGlide\(\) \{ if \(settle\) \{ settle\.start = -Infinity; settleStep\(\); \} \}/);
  assert.doesNotMatch(readFileSync(new URL('../src/flow/stage-rules.js', import.meta.url), 'utf8').match(/export const personMayMove = [^\n]+/)[0], /pause/, '「暫停也可以動鏡頭」');
  assert.match(app, /reasons\.includes\('menu'\)\) \{ lastPlay = 0; whoMoves\(\); const was = camera\.matrixWorld\.clone\(\), adj = JSON\.stringify\(stageCamera\.person\.value\); pausedAdjust \?\?= adj; \/\* as it was when the menu opened \*\/ if \(levels\?\.drivesCoach\(\) && \(adj !== pausedAdjust \|\| picture\.owes\)\) levels\.frame\(\); pausedAdjust = adj; if \(!kittenLook\?\.on\) stageCamera\.update\(\); camera\.updateMatrixWorld\(\); if \(picture\.owes \|\| camera\.matrixWorld\.elements\.some/);
  // While the menu is open or a show is paused no new picture is drawn: it is decided all the same, before the frame ends.
  assert.match(app, /reasons\.includes\('menu'\)\) \{ lastPlay = 0; whoMoves\(\);/); assert.equal((app.match(/\bwhoMoves\(\)/g) || []).length, 3);
  assert.doesNotMatch(app, /controls\.enabled\s*=/); assert.doesNotMatch(levels, /controls\.enabled\s*=|personCanMove\s*=/);
});

// issue 1751: was a source-text check (playing.started = now() - t * 1000); now the player is run on a clock of its own.
test('issue 1751: a paused show stands still and goes on from where it stood, not from 0 and not from the clock', async (t) => {
  const THREE = await import('three'), { createShowPlayer } = await import('../src/coach/show/player.js');
  const { createStageCamera } = await import('../src/devices/stage-camera/index.js'), { captureRest } = await import('../src/coach/show/show-rig.js');
  let clock = 1000; const at = []; t.mock.method(performance, 'now', () => clock);
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const root = new THREE.Group(), stage = new THREE.Group(); stage.add(root);
  const bone = (name, parent, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(0, y, 0); (parent || root).add(b); return b; };
  bone('Head', bone('Neck', bone('Spine', bone('Hips', null, 1), .3), .2), .1);
  const coach = { model: root, stage, rest: captureRest(root) }, camera = new THREE.PerspectiveCamera(40, 1, .1, 50), controls = { target: new THREE.Vector3(), update() {} };
  const theShow = { id: 'x', seconds: 60, build: async () => ({ frame: s => { at.push(s); return { camera: { pos: [0, 1.5, 6], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' }; }, dispose() {} }) };
  const player = createShowPlayer({ document: globalThis.document, scene: new THREE.Scene(), camera, controls, stageCamera: createStageCamera({ camera, controls }), getCoach: () => coach, show: () => theShow, venue: () => null, onRuntime() {}, changed() {}, sayInTurn() {} });
  assert.equal(await player.start(() => true), true);
  clock += 3000; player.frame(); assert.equal(at.at(-1), 3);
  assert.equal(player.pause(), true); clock += 10000; player.frame(); assert.equal(at.at(-1), 3, 'paused: it stands still');
  assert.equal(player.resume(), true); for (let i = 0; i < 10; i++) { clock += 100; player.frame(); } assert.ok(Math.abs(at.at(-1) - 4) < 1e-9, 'on from 3 s, the 10 s paused not counted');
  player.stop();
});

// The Android sound check (0.20.4, 第 6 關 after levels 2–5): the show's second fighter and its props were first drawn on its first
// frames, which linked about 20 shaders one after another, stuck 2.6 s. What a show brings is prepared before its clock starts.
test('issue 1903: what a show brings is made ready (picture.prepare) before its clock starts, 準備中… shown over the last step, then shown', async (t) => {
  const THREE = await import('three'), { createShowPlayer } = await import('../src/coach/show/player.js');
  const { createStageCamera } = await import('../src/devices/stage-camera/index.js'), { captureRest } = await import('../src/coach/show/show-rig.js');
  let clock = 1000; t.mock.method(performance, 'now', () => clock);
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const root = new THREE.Group(), stage = new THREE.Group(), world = new THREE.Scene(); stage.add(root); world.add(stage); // the show's people stand beside her stage
  const bone = (name, parent, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(0, y, 0); (parent || root).add(b); return b; };
  bone('Head', bone('Neck', bone('Spine', bone('Hips', null, 1), .3), .2), .1);
  const coach = { model: root, stage, rest: captureRest(root) }, camera = new THREE.PerspectiveCamera(40, 1, .1, 50), controls = { target: new THREE.Vector3(), update() {} };
  const foe = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), prepared = [];
  let release; const linking = new Promise(r => { release = r; });
  const drawn = [], picture = { canvas: null, prepare: (group) => { prepared.push({ group, visible: group.visible }); clock += 50; return linking; }, drawOnePixel: (scene, cam, whole) => drawn.push({ whole, visible: foe.visible, started, caption }) };
  let caption = ''; const slot = () => ({ set(v) { caption = v; }, hide() { caption = ''; }, show() {}, node: () => null }), slots = new Proxy({}, { get: (o, k) => (o[k] ||= k === 'caption' ? slot() : { set() {}, hide() {}, show() {}, node: () => null }) });
  const theShow = { id: 'x', seconds: 30, build: async () => { world.add(foe); return { frame: () => ({ camera: { pos: [0, 1.5, 6], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' }), dispose() {} }; } };
  const player = createShowPlayer({ document: globalThis.document, scene: world, camera, controls, picture, slots, stageCamera: createStageCamera({ camera, controls }), getCoach: () => coach, show: () => theShow, venue: () => null, onRuntime() {}, changed() {}, sayInTurn() {} });
  let started = false; const go = player.start(() => true).then((ok) => { started = ok; });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(prepared.map(p => p.group), [foe], 'the fighter it brought is prepared');
  assert.equal(prepared[0].visible, true, 'visible while prepared (only what is visible is compiled)');
  assert.equal(started, false, 'the show waits while its shaders are made'); assert.equal(foe.visible, false, 'unseen until then'); assert.equal(drawn.length, 0);
  release(); await go;
  // 0.20.6: compile() alone made other shaders than the frames draw (and none for shadows): one real pixel drawn, the fighter in it.
  assert.deepEqual(drawn.map(d => [d.whole, d.visible, d.started]), [[[foe], true, false]], 'one pixel drawn with all it brought, before the clock');
  assert.equal(drawn[0].caption, '準備中…', 'that draw can hold a phone 2 s (0.20.11 第 6 關): 準備中… is on the screen, painted, before it');
  assert.equal(started, true); assert.equal(foe.visible, true, 'then shown');
  player.stop();
});

// The 0.19.160 web full test: 擂台摔角's page drew 2 frames in its first 29 s (the show's twins being built) and the checks saw
// only its end. A page that stands still does not skip her show; its music goes back to where she is.
test('issue 1298 (show): a page that stands still for seconds does not skip her show, its music, or its end', async (t) => {
  const THREE = await import('three'), { createShowPlayer, STALL_STEP, STALL_AFTER } = await import('../src/coach/show/player.js');
  const { createStageCamera } = await import('../src/devices/stage-camera/index.js'), { captureRest } = await import('../src/coach/show/show-rig.js');
  let clock = 1000; const at = [], log = []; t.mock.method(performance, 'now', () => clock);
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const root = new THREE.Group(), stage = new THREE.Group(); stage.add(root);
  const bone = (name, parent, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(0, y, 0); (parent || root).add(b); return b; };
  bone('Head', bone('Neck', bone('Spine', bone('Hips', null, 1), .3), .2), .1);
  const coach = { model: root, stage, rest: captureRest(root) }, camera = new THREE.PerspectiveCamera(40, 1, .1, 50), controls = { target: new THREE.Vector3(), update() {} };
  const theShow = { id: 'x', seconds: 30, build: async () => ({ frame: s => { at.push(s); return { camera: { pos: [0, 1.5, 6], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' }; }, dispose() {} }) };
  const player = createShowPlayer({ document: globalThis.document, scene: new THREE.Scene(), camera, controls, stageCamera: createStageCamera({ camera, controls }), getCoach: () => coach, show: () => theShow, venue: () => null, onRuntime: (type, d) => log.push(d.phase), changed() {}, sayInTurn() {} });
  assert.equal(await player.start(() => true), true);
  const end = player.until;
  for (let i = 0; i < 30; i++) { clock += 100; player.frame(); } assert.ok(Math.abs(at.at(-1) - 3) < 1e-9, 'a page drawing 10 frames a second keeps the clock');
  clock += 12000; player.frame(); assert.ok(Math.abs(at.at(-1) - (3 + STALL_STEP)) < 1e-9, `12 s standing still is STALL_STEP on, not 15 s (${at.at(-1)})`);
  assert.ok(Math.abs(player.until - (end + 12000 - STALL_STEP * 1000)) < 1e-6, 'its end moves with it');
  assert.ok(log.includes('stall'));
  clock += STALL_AFTER * 1000; player.frame(); assert.ok(Math.abs(at.at(-1) - (3 + STALL_STEP + STALL_AFTER)) < 1e-9, 'a frame just at STALL_AFTER still counts in full');
  // 0.19.161 moved one 30th of a second on per late frame (第 2 關 never ended); 0.19.162 0.5 s for any frame past 0.5 s, so a page
  // drawing a frame every 1.5 s played 擂台摔角 at a third of its pace (not over in 150 s, 0.20.3 full test). A slow page keeps the clock.
  const before = at.at(-1); for (let i = 0; i < 10; i++) { clock += 1500; player.frame(); } assert.ok(Math.abs(at.at(-1) - before - 15) < 1e-9, 'issue 1815: a page at a frame every 1.5 s keeps her pace');
  player.stop();
});

// The 0.19.164 web full test: with the menu open the page drew no frames; 23 s later, closed, the first frame took the
// whole pause for a page standing still (the stall rule) and the show went back from 7.96 s to 6.55 s.
test('issue 578: a pause with no frames drawn goes on from where it stood, not back', async (t) => {
  const THREE = await import('three'), { createShowPlayer } = await import('../src/coach/show/player.js');
  const { createStageCamera } = await import('../src/devices/stage-camera/index.js'), { captureRest } = await import('../src/coach/show/show-rig.js');
  let clock = 1000; const at = []; t.mock.method(performance, 'now', () => clock);
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const root = new THREE.Group(), stage = new THREE.Group(); stage.add(root);
  const bone = (name, parent, y) => { const b = new THREE.Bone(); b.name = name; b.position.set(0, y, 0); (parent || root).add(b); return b; };
  bone('Head', bone('Neck', bone('Spine', bone('Hips', null, 1), .3), .2), .1);
  const coach = { model: root, stage, rest: captureRest(root) }, camera = new THREE.PerspectiveCamera(40, 1, .1, 50), controls = { target: new THREE.Vector3(), update() {} };
  const theShow = { id: 'x', seconds: 30, build: async () => ({ frame: s => { at.push(s); return { camera: { pos: [0, 1.5, 6], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' }; }, dispose() {} }) };
  const player = createShowPlayer({ document: globalThis.document, scene: new THREE.Scene(), camera, controls, stageCamera: createStageCamera({ camera, controls }), getCoach: () => coach, show: () => theShow, venue: () => null, onRuntime: () => {} });
  assert.equal(await player.start(() => true), true);
  for (let i = 0; i < 30; i++) { clock += 100; player.frame(); }
  assert.equal(player.pause(), true); clock += 23000; // the menu open: no frames
  assert.equal(player.resume(), true); clock += 100; player.frame();
  assert.ok(Math.abs(at.at(-1) - 3.1) < 1e-9, `on from 3 s (${at.at(-1)})`);
  player.stop();
});

// Issue 1903 (Agent 2's link log on 0.20.7): the one-pixel draw before a show waited 1.4 s on each shader's error read-back.
test('issue 1903: shaders are not read back for errors one by one, unless ?shader-check asks', async () => {
  const { SHADER_CHECK } = await import('../src/devices/display/scene.js');
  const was = globalThis.location; try {
    globalThis.location = { search: '' }; assert.equal(SHADER_CHECK(), false);
    globalThis.location = { search: '?x=1&shader-check' }; assert.equal(SHADER_CHECK(), true);
  } finally { globalThis.location = was; }
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync('src/devices/display/scene.js', 'utf8'), /renderer\.debug\.checkShaderErrors = SHADER_CHECK\(\);/);
});

test('issue 2150: a new size or sharpness empties the screen: a frame is drawn at once, with the show\'s own shot', () => {
  assert.match(app, /if \(!pacing\.due\(now\) && !\(picture\.owes && state\.ready\)\) return;/);
  assert.match(app, /new ResizeObserver\(\(\) => \{ resize\(true\); if \(state\.ready && picture\.owes\) \{ if \(levels\?\.drivesCoach\(\)\) levels\.frame\(\); [^\n]*picture\.draw\(scene, camera\); \}/);
  assert.match(app, /if \(at && !choice\.fresh && early === null\) \{ levels\.standOnMap\(at\)/, 'a movement picked while she came down is a lesson, not the street');
});

test('issue 2150: a coach put on, her bones or her marks switched with the menu open are seen beside it, not when it shuts', () => {
  assert.match(app, /attachModel\(model\); shownUntil = performance\.now\(\) \+ 1500;/); assert.match(app, /\[\['coach-skeleton-toggle','change'\],\['body-marks-toggle','change'\],\['seek','input'\][^\n]*\$\(id\)\?\.addEventListener\(on,\(\)=>\{shownUntil=/);
  assert.match(app, /if \(now < shownUntil && !levels\?\.drivesCoach\(\)\) \{[^\n]*\} else if \(pause\.reasons\.includes\('menu'\)\) \{ lastPlay = 0;/, 'a show keeps its own way');
});
