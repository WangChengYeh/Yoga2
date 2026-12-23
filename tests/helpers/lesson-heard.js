// What she says in a lesson, to someone a little off: the real camera session and panel, comparison, hints, voice, AI and the one place
// they share (the scheduler), wired as app.js wires them, on a clock of their own. The person is the coach's own body with small
// errors and an unsteady picture; the camera's detection, her voice and the AI's worker take the time they are given.
import { readFileSync } from 'node:fs';
import { lessonCamera } from './lesson-camera.js';
import { speechMs } from '../../src/devices/sound-out/speaker.js';
import { createCourseDispatch } from '../../src/flow/course-dispatch.js';
import { setupVoicePanel } from '../../src/coach/talk/voice-panel.js';
import { setupPosePanel } from '../../src/coach/watch/pose-panel.js';
import { LocalCoachAI } from '../../src/coach/talk/local-ai.js';
import { WorkloadScheduler } from '../../src/devices/gpu/scheduler.js';
import { CameraSession } from '../../src/devices/body-camera/session.js';
// The very course the modules read (their imports carry ?v=, and node takes that for another file).
const { ALL_LESSONS, COURSES, useCourse, courseFrame, lessonStart } = await import(`../../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../../version.json', import.meta.url))).version}`);
const see = await lessonCamera();

export let T = 1e6; let serial = 0, timers = []; const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, date: Date.now, now: performance.now };
function clock() {
  globalThis.setTimeout = (f, ms = 0) => { const h = { id: ++serial, at: T + (ms || 0), f, unref() {} }; timers.push(h); return h; };
  globalThis.clearTimeout = h => { timers = timers.filter(x => x !== h); };
  Date.now = () => 1e12 + T; performance.now = () => T;
  globalThis.requestAnimationFrame = f => setTimeout(() => f(T), 16); globalThis.cancelAnimationFrame = clearTimeout;
  return () => { timers = []; globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; Date.now = real.date; performance.now = real.now; };
}
/** answerMs: how long the AI takes (null: no AI). steady: the same errors all the time, in a still picture. wrong(motion, sway): more of them. */
export async function lesson(t, { course, answerMs = null, steady = false, wrong = () => {} }) {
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
    for (const [k, g] of [['left', 1], ['right', -1]]) if (m[k]) { m[k].arm -= .38 * sway(g, .9); m[k].forearm -= (.38 + g * .227) * sway(g * 2, 1.1); }
    m.lean = (m.lean || 0) + .07; if (m.knee) m.knee *= .8; wrong(m, k => sway(k, .7)); return m; } });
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
// The courses' own words are not corrections.
const cues = new Set(COURSES.flatMap(c => c.lessons).flatMap(id => { const l = ALL_LESSONS[id], out = []; for (let t = 0; t < l.duration; t += .5) out.push(l.cue(t).cue); return out; }));
/** What she said to put something right (coach/watch/spoken-cue.js). */
export const corrections = h => h.heard.filter(r => /(一點|往前彎|放鬆|踩穩)。$/.test(r.text) && !cues.has(r.text));
