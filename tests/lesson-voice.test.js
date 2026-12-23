// What she says in a lesson, to someone a little off: the real camera session and panel, comparison, hints, voice, AI and the one place
// they share (the scheduler), wired as app.js wires them, on a clock of their own. The person is the coach's own body with small
// errors and an unsteady picture; the camera's detection, her voice and the AI's worker take the time they are given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonCamera } from './helpers/lesson-camera.js';
import { speechMs } from '../src/devices/sound-out/speaker.js';
import { createCourseDispatch } from '../src/flow/course-dispatch.js';
import { setupVoicePanel } from '../src/coach/talk/voice-panel.js';
import { setupPosePanel } from '../src/coach/watch/pose-panel.js';
import { LocalCoachAI } from '../src/coach/talk/local-ai.js';
import { WorkloadScheduler } from '../src/devices/gpu/scheduler.js';
import { CameraSession } from '../src/devices/body-camera/session.js';
// The very course the modules read (their imports carry ?v=, and node takes that for another file).
const { COURSES, useCourse, courseFrame, lessonStart } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../version.json', import.meta.url))).version}`);
const see = await lessonCamera();

let T = 1e6, serial = 0, timers = []; const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, date: Date.now, now: performance.now };
function clock() {
  globalThis.setTimeout = (f, ms = 0) => { const h = { id: ++serial, at: T + (ms || 0), f, unref() {} }; timers.push(h); return h; };
  globalThis.clearTimeout = h => { timers = timers.filter(x => x !== h); };
  Date.now = () => 1e12 + T; performance.now = () => T;
  globalThis.requestAnimationFrame = f => setTimeout(() => f(T), 16); globalThis.cancelAnimationFrame = clearTimeout;
  return () => { timers = []; globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; Date.now = real.date; performance.now = real.now; };
}
/** answerMs: how long the AI takes (null: no AI). steady: the same errors all the time, in a still picture. */
async function lesson(t, { course, answerMs = null, steady = false }) {
  t.after(clock()); useCourse(COURSES.find(c => c.name === course));
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { checked: ['guidance-toggle', 'voice-output'].includes(id), dataset: {}, style: {}, value: '', textContent: '', options: [], videoWidth: 640 * 8 / 7, videoHeight: 640, classList: { toggle() {} }, addEventListener() {}, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], getContext: () => null }); return nodes.get(id); };
  globalThis.document = { hidden: false, documentElement: { dataset: { visionRoot: 'https://x.invalid/', poseModelUrl: 'https://x.invalid/a' } }, getElementById: node, querySelectorAll: () => [], querySelector: () => node('studio'), createElement: () => node('made'), addEventListener() {}, defaultView: { location: {} } };
  globalThis.window = { addEventListener() {} };
  // Her voice: begins a quarter of a second after it is asked, and takes the time the sentence takes.
  const heard = [], synthesis = { getVoices: () => [], resume() {}, now: null,
    cancel() { if (this.now?.rec?.start) Object.assign(this.now.rec, { cut: true, hint: panel.displayHint?.code }); this.now = null; },
    speak(u) { const rec = u.rec = { text: u.text }; this.now = u; setTimeout(() => { if (this.now !== u) return; rec.start = T; heard.push(rec); u.onstart?.(); setTimeout(() => { if (this.now !== u) return; this.now = null; rec.whole = true; u.onend?.(); }, speechMs(u.text, u.rate)); }, 250); } };
  const state = { ready: true, time: 0, playing: false, speed: 1 }, scheduler = new WorkloadScheduler(), at = () => courseFrame(state.time), recs = [];
  let panel, voice, session, ai = null, coach = null, seed = 7, reads = 0, jaw = null, asked = [];
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, shake = () => (steady ? 0 : .004) * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283 * rnd());
  const { dispatch } = createCourseDispatch({ state, record() {}, page: { hidden: () => false, now: () => T, probe: () => false }, after: a => { panel?.contextChanged(); voice?.playbackChanged(a); } });
  const person = f => { const s = T / 1000, sway = (k, h) => 1 + (steady ? 0 : .12) * Math.sin(s * h + k), { data } = see(f.lesson.id, { t: Math.max(0, f.localTime - .4), at: T, change: m => {
    for (const [k, g] of [['left', 1], ['right', -1]]) if (m[k]) { m[k].arm -= .244 * sway(g, .9); m[k].forearm -= (.244 + g * .227) * sway(g * 2, 1.1); }
    m.lean = (m.lean || 0) + .07; if (m.knee) m.knee *= .8; return m; } });
    for (const p of data.landmarks[0]) { p.x += shake(); p.y += shake(); } return { ...data, jawOpen: jaw?.() }; };
  const video = { readyState: 4, currentTime: 0, videoWidth: 640 * 8 / 7, videoHeight: 640, play: async () => {}, pause() {}, addEventListener() {} };
  const engine = { close() {}, detect: () => new Promise(done => { const data = person(at()); setTimeout(() => { coach = see(at().lesson.id, { t: at().localTime }).coach; reads++; done(data); }, 120); }) };
  panel = setupPosePanel({ scheduler, coachPoints: () => coach && { points: coach }, getFrame: at, isPlaying: () => state.playing, isPowerSaving: () => false, onHintChange: () => voice?.refreshHints(),
    createSession: o => (session = new CameraSession({ ...o, video, secure: true, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [], getVideoTracks: () => [] }) }, createEngine: async () => engine })) });
  class AIWorker { postMessage(m) {
    if (m.type === 'load') setTimeout(() => this.onmessage({ data: { type: 'ready' } }), 10);
    const done = id => this.onmessage({ data: { type: 'inference-done', id } });
    if (m.type === 'ask') { asked.push(m.kind); this.on = { id: m.id, timer: setTimeout(() => { this.on = null; this.onmessage({ data: { type: 'reply', id: m.id, text: '慢慢來，舒服就好。' } }); done(m.id); }, answerMs) }; }
    if (/^cancel/.test(m.type) && this.on?.id === m.id) { clearTimeout(this.on.timer); this.on = null; setTimeout(() => done(m.id), 50); }
  } terminate() {} }
  class Recognition { constructor() { recs.push(this); this.results = []; } start() { this.onstart?.(); } abort() {} }
  voice = setupVoicePanel({ mic: { Recognition, supported: true }, speech: { synthesis, Utterance: class { constructor(text) { this.text = text; } }, supported: true }, getState: () => state, dispatch, scheduler,
    mouthOpen: () => panel.mouthTalking(), mouthUnseen: () => panel.mouthUnseen(), getPose: () => panel.summary, getHint: () => panel.displayHint, publishHint: (h, c) => panel.publishHint(h, c),
    createAI: o => (ai = answerMs == null ? { phase: 'off', ready: false, diagnostics: {}, disable() {}, cancelReply() {}, cancelGuidance() {} } : new LocalCoachAI({ ...o, native: null, gpu: { requestAdapter: async () => ({ features: [], limits: {} }) }, createWorker: () => new AIWorker() })) });
  const pass = async ms => { for (const end = T + ms; T < end;) {
    const to = T + 40; for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); if (!timers.length || timers[0].at > to) break; const next = timers.shift(); T = Math.max(T, next.at); next.f(); } T = to; video.currentTime = T / 1000;
    for (let i = 0; i < 25; i++) await null;
    dispatch({ type: 'tick', delta: .04 }); } };
  if (answerMs != null) { void ai.enable(); await pass(500); }
  void session.start(); await pass(answerMs == null ? 500 : answerMs + 6000);
  return { state, heard, asked, dispatch, voice, pass, ai, node, get reads() { return reads; }, set jaw(f) { jaw = f; },
    to(id) { state.time = lessonStart(COURSES.find(c => c.name === course).lessons.indexOf(id)); },
    hear(text, final = true) { const r = recs.at(-1), i = r.i ??= 0; r.results[i] = Object.assign([{ transcript: text, confidence: .9 }], { isFinal: final }); r.onresult({ resultIndex: i, results: r.results }); if (final) r.i++; },
    end() { voice.silence(); session.stop(); } };
}
const corrections = h => h.heard.filter(r => /調整|對齊目標|折腕/.test(r.text));
const LONG = '訓練重點課程'; // holds of 15 s and more

test('issue 1445: a correction she has begun is heard to its end, though the joint most off changes from one reading to the next', async t => {
  const h = await lesson(t, { course: LONG }); h.to('lunge'); h.dispatch({ type: 'play' }); await h.pass(75000); h.end();
  const said = corrections(h); assert.ok(said.length >= 3, `${said.length} corrections`);
  assert.deepEqual(said.filter(r => !r.whole && !/matched/.test(r.hint)), [], 'only a pose come right stops one');
  assert.ok(said.filter(r => r.whole).length >= 3, `${said.filter(r => r.whole).length} heard whole`);
});

test('issue 1445: the AI explains a correction only on a device that answers in about a second; on a slower one the camera goes on judging', async t => {
  for (const [answerMs, seconds, explains] of [[700, 45, true], [12000, 30, false]]) await t.test(`issue 1445: ${answerMs} ms an answer`, async t => {
    const h = await lesson(t, { course: LONG, answerMs, steady: true }); assert.equal(h.ai.answerMs, answerMs, 'measured on its greeting');
    h.to('lunge'); h.dispatch({ type: 'play' }); const before = h.reads; await h.pass(seconds * 1000); h.end();
    assert.equal(h.asked.includes('guidance'), explains); assert.ok(corrections(h).some(r => r.whole));
    assert.ok(h.reads - before > seconds * 1.9, `${h.reads - before} readings in ${seconds} s`);
  });
});

test('issue 1842: 「暫停」 is heard while the AI thinks for long, when the camera has no turn to see the mouth', async t => {
  const h = await lesson(t, { course: LONG, answerMs: 12000 }); h.voice.enableListening(); h.jaw = () => (Math.floor(T / 300) % 2 ? .3 : .05); await h.pass(3000);
  h.dispatch({ type: 'play' }); await h.pass(500); h.hear('我今天腰有點緊怎麼做比較好'); assert.equal(h.state.playing, false); await h.pass(6000);
  const reads = h.reads; await h.pass(500); assert.equal(h.reads, reads, 'the camera waits'); h.hear('外面的聲音'); assert.match(h.node('voice-status').textContent, /還在想上一句/);
  h.hear('暫停'); assert.match(h.node('voice-transcript').textContent, /暫停/); await h.pass(20000); h.end();
  assert.equal(h.state.playing, false); assert.ok(!h.heard.some(r => r.text === '慢慢來，舒服就好。' && r.start > T - 20000), 'the answer it stopped is not said');
});
