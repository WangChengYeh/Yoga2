// 3D 被收走時的記憶體 (docs/DEBUGGING.md). ChengYeh, 2026-12-29: 「所以 debug trace 沒有 memory 的資訊？」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemoryTrace, KEPT } from '../src/flow/memory-trace.js';
import { freeMemory } from '../src/devices/platform/free-memory.js';
import { setupFailureLog } from '../src/logs/failure-log.js';
import { setupMemoryDiagnostics } from '../src/logs/memory-diagnostics.js';
import { trackWebGL } from '../src/devices/gpu/bytes.js';

const kept = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const log = storage => setupFailureLog({ getStorage: () => storage, getSession: () => null, win: null });

test('issue 2940: what the card held as the system took it is still there afterwards, by owner', () => {
  const gl = { canvas: new EventTarget(), bindTexture() {}, texImage2D() {}, deleteTexture() {} }, card = trackWebGL(gl), a = {}, b = {};
  gl.bindTexture(1, a); gl.texImage2D(1, 0, 0x1908, 1000, 1000, 0, 0x1908, 0x1401, null); card.of(a).owner = 'venue'; gl.bindTexture(1, b); gl.texImage2D(1, 0, 0x1908, 500, 1000, 0, 0x1908, 0x1401, null); gl.deleteTexture(b);
  assert.equal(card.lost, null); gl.canvas.dispatchEvent(new Event('webglcontextlost')); assert.deepEqual(card.lost, { bytes: 4e6, peak: 6e6, by: { venue: 4e6 }, textures: 1 }); assert.equal(card.bytes, 0);
});

test('issue 2940: the 3D taken away three times keeps, for each, where she was, who held what, and how long the picture was gone; a restart keeps it', () => {
  let t = Date.parse('2026-12-28T13:43:00Z'), step = 'town', hidden = false; const storage = kept(), failures = log(storage);
  const card = { bytes: 100e6, lost: { bytes: 222e6, peak: 230e6, by: { venue: 85e6, luna: 55.4e6 }, textures: 90 } };
  const trace = createMemoryTrace({ card: () => card, step: () => step, media: () => ({ camera: true, microphone: false }), ai: () => ({ phase: 'off', bytes: 2.6e9 }), free: () => 512e6, counts: () => ({ textures: 91, geometries: 300 }), hidden: () => hidden, now: () => t });
  for (let i = 0; i < 9; i++) { trace.sample(); trace.sample(); t += 5000; } trace.front.away(); hidden = true; t += 20000; trace.front.back(); hidden = false; t += 3000; step = 'show:beach-1';
  const lose = () => failures.record('webgl', 'CONTEXT_LOST', { stage: 'ready', each: true, context: trace.lost() }); lose(); failures.add('webgl', 'CONTEXT_LOST', { backAfterSeconds: 45.2 });
  step = 'lesson:beach-1'; lose(); failures.add('webgl', 'CONTEXT_LOST', { backAfterSeconds: 1.5 }); lose();
  const [f, ...more] = log(storage).diagnostics.failures; assert.equal(more.length, 0); const { before, ...said } = f.context;
  assert.deepEqual(said, { step: 'show:beach-1', away: false, turned: 'back', turnedSecondsAgo: 3, camera: true, microphone: false, cardMB: 222, peakMB: 230, byOwnerMB: { venue: 85, luna: 55 }, textures: 91, geometries: 300, phoneAI: 'off', phoneAIMB: 0, phoneFreeMB: 512, backAfterSeconds: 45.2 });
  assert.equal(before.length, KEPT); assert.equal(before.at(-1), '13:43:40 card:100 free:512 town'); assert.equal(f.repeats, 3); assert.deepEqual(f.recent.map(r => [r.step, r.byOwnerMB.venue, r.before.length, r.backAfterSeconds ?? null]), [['lesson:beach-1', 85, KEPT, 1.5], ['lesson:beach-1', 85, KEPT, null]]);
});

test('issue 2940: numbers and states only: nothing the person said, no name and no address can come in', () => {
  const said = createMemoryTrace({ card: () => null, step: () => 'hall' }).lost(); const values = v => (v && typeof v === 'object' ? Object.values(v).flatMap(values) : [v]);
  for (const v of values(said)) assert.ok(v === null || ['number', 'boolean'].includes(typeof v) || /^[\w: .?-]{0,60}$/.test(v), String(v));
  const app = readFileSync('src/app.js', 'utf8'); assert.match(app, /each:true,context:\{ai:voicePanel\?\.contextState\|\|null,playing:state\.playing,\.\.\.memoryTrace\.lost\(\)\}/); assert.match(app, /failureLog\.add\('webgl','CONTEXT_LOST',\{backAfterSeconds/);
});

test('issue 2940: how much memory the phone has left: an iPhone\'s app says it, Android\'s is asked, the web page does not know', () => {
  assert.equal(freeMemory({ __yoga2FreeMemory: 5e8 }), 5e8); assert.equal(freeMemory({ Yoga2HeatNative: { freeMemory: () => 2e9 } }), 2e9);
  for (const w of [{}, { __yoga2FreeMemory: 0 } /* the simulator: no limit */, { Yoga2HeatNative: { freeMemory: () => -1 } }, { Yoga2HeatNative: { freeMemory() { throw new Error('closing'); } } }]) assert.equal(freeMemory(w), null);
  const win = Object.assign(new EventTarget(), { performance: {}, localStorage: kept() }), doc = Object.assign(new EventTarget(), { hidden: false }), made = free => { const m = setupMemoryDiagnostics({ win, doc, free, setIntervalFn: () => 1, clearIntervalFn() {} }), d = m.diagnostics; m.dispose?.(); return d; };
  const phone = made(() => 5e8); assert.equal(phone.systemDRAM.freeBytes, 5e8); assert.equal(phone.events.at(-1).snapshot.phoneFreeBytes, 5e8); assert.equal(made(() => null).systemDRAM.available, false);
  assert.match(readFileSync('mac/Yoga2/HeatBridge.swift', 'utf8'), /#if os\(iOS\)[^#]*window\.__yoga2FreeMemory=\\\(os_proc_available_memory\(\)\)/); assert.match(readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/HeatBridge.java', 'utf8'), /@JavascriptInterface public double freeMemory\(\)/);
});
