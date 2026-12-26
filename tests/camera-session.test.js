import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraSession, cameraMessage } from '../src/devices/body-camera/session.js';

const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
function harness(overrides = {}) {
  let time = 0, next = 0, stopped = 0, closed = 0, calls = 0, stale = 0;
  const frames = new Map(), timers = new Map(), states = [], results = [],requests=[];
  const listeners = {};
  const track = { stop: () => stopped++, addEventListener: (type, fn) => { listeners[type] = fn; } };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { readyState:2, currentTime:0, play:async () => {}, pause:() => {}, srcObject:null };
  const engine = { detect:async () => ({ landmarks:[] }), close:() => closed++ };
  const session = new CameraSession({ video, mediaDevices: { getUserMedia:async (constraints) => { calls++; requests.push(constraints); assert.equal(constraints.audio,false); assert.equal(constraints.video.facingMode.ideal,'user'); return stream; } }, createEngine:async () => engine,
    onState:(state) => states.push(state), onResult:(value) => results.push(value), onStale:() => stale++,
    now:() => time, requestFrame:(fn) => { frames.set(++next,fn); return next; }, cancelFrame:(id) => frames.delete(id),
    setTimer:(fn) => { timers.set(++next,fn); return next; }, clearTimer:(id) => timers.delete(id),
    getContext:() => ({ key:'reach-hold:true' }), ...overrides });
  return { session, stream, engine, video, states, results, frames, timers, requests,setTime:t=>time=t, trackEnded: () => listeners.ended(),
    get stopped(){return stopped;}, get closed(){return closed;}, get calls(){return calls;}, get stale(){return stale;},
    async frame(ms = 250, advance = true) { time += ms; if(advance)video.currentTime += .2; const [id,fn] = frames.entries().next().value; frames.delete(id); await fn(); },
  };
}
test('camera is opt-in: creation does not request camera, then start asks only front video', async () => {
  const h = harness(); assert.equal(h.calls,0); await h.session.start();
  assert.equal(h.calls,1); assert.equal(h.session.phase,'active'); assert.equal(h.video.srcObject,h.stream);
  await h.session.start(); assert.equal(h.calls,1); h.session.stop();
});
test('permission denial and insecure/unsupported contexts preserve normal lesson controls', async () => {
  for (const name of ['NotAllowedError','NotFoundError','NotReadableError']) {
    const h = harness({ mediaDevices:{ getUserMedia:async () => { throw { name }; } } });
    await h.session.start(); assert.equal(h.session.phase,'error'); assert.equal(h.video.srcObject,null); assert.equal(h.frames.size,0);
    assert.equal(h.states.at(-1).message,cameraMessage({name}));
  }
  for (const options of [{secure:false},{mediaDevices:null}]) {
    const h = harness(options); await h.session.start(); assert.equal(h.session.phase,'error'); assert.equal(h.calls,0);
  }
});
test('stop releases stream, detector, frame callbacks and clears the video', async () => {
  const h = harness(); await h.session.start(); h.session.stop();
  assert.equal(h.stopped,1); assert.equal(h.closed,1); assert.equal(h.frames.size,0); assert.equal(h.video.srcObject,null);
});
test('device disconnection releases resources and returns to an explicit restart state', async () => {
  const h = harness(); await h.session.start(); h.trackEnded();
  assert.equal(h.session.phase,'idle'); assert.equal(h.closed,1); assert.equal(h.stopped,1);
  assert.equal(h.frames.size,0); assert.match(h.states.at(-1).message,/中斷/);
});
test('cancel while permission dialog is pending: late stream is immediately stopped', async () => {
  const request = deferred(); const h = harness({mediaDevices:{getUserMedia:() => request.promise}});
  const starting = h.session.start(); h.session.stop(); request.resolve(h.stream); await starting;
  assert.equal(h.session.phase,'idle'); assert.equal(h.stopped,1); assert.equal(h.video.srcObject,null);
});
test('cancel while model loads closes a late detector and never restarts analysis', async () => {
  const loading = deferred(); const h = harness({ createEngine:() => loading.promise });
  const starting = h.session.start(); for (let i = 0; i < 4; i++) await Promise.resolve();
  assert.equal(h.session.phase,'loading'); h.session.stop(); loading.resolve(h.engine); await starting;
  assert.equal(h.stopped,1); assert.equal(h.closed,1); assert.equal(h.frames.size,0);
});
test('model load failure closes camera and supports a clean retry', async () => {
  const h = harness({createEngine:async () => {throw new Error('download failed');}});
  await h.session.start(); assert.equal(h.session.phase,'error'); assert.equal(h.stopped,1);
  h.session.createEngine = async () => h.engine; await h.session.start(); assert.equal(h.session.phase,'active'); h.session.stop();
});
test('frame throttling: no duplicate video frame; only one inference can be in flight', async () => {
  const waiting = deferred(); const h = harness(); let count = 0;
  h.engine.detect = async () => { count++; return waiting.promise; };
  await h.session.start(); const first = h.frame(); await Promise.resolve();
  assert.equal(count,1); assert.equal(h.frames.size,0);
  waiting.resolve({landmarks:[]}); await first; assert.equal(h.frames.size,1);
  await h.frame(250,false); assert.equal(count,1); h.session.stop();
});
test('late inference after stop is discarded without publishing old observations', async () => {
  const waiting = deferred(); const h = harness(); h.engine.detect = () => waiting.promise;
  await h.session.start(); const first = h.frame(); h.session.stop(); waiting.resolve({landmarks:[[{}]]}); await first;
  assert.equal(h.results.length,0); assert.equal(h.frames.size,0); assert.equal(h.timers.size,0);
});
test('a stalled video or slow inference clears stale feedback', async () => {
  const h = harness(); await h.session.start(); await h.frame();
  await h.frame(1600,false); assert.equal(h.stale,1); h.session.stop();
  const waiting = deferred(); const slow = harness(); slow.engine.detect = () => waiting.promise;
  await slow.session.start(); const pending = slow.frame();
  for (const fn of slow.timers.values()) fn(); assert.equal(slow.stale,1);
  slow.session.stop(); waiting.resolve({landmarks:[]}); await pending;
});
// #1587: one failed detection (the GPU busy with the AI) closed the camera for 15 s or more. Now a few in a row are dropped frames.
test('a failed detection is a dropped frame; only INFERENCE_GIVE_UP in a row stop the camera and detector', async () => {
  const { INFERENCE_GIVE_UP } = await import('../src/devices/body-camera/session.js');
  const h = harness(); h.engine.detect = async () => {throw new Error('inference failed');};
  await h.session.start();
  for (let i = 1; i < INFERENCE_GIVE_UP; i++) { await h.frame(1000 * i); assert.equal(h.session.phase, 'active', `after ${i}`); assert.equal(h.stopped, 0); }
  await h.frame(1000 * INFERENCE_GIVE_UP); assert.equal(h.session.phase,'error'); assert.equal(h.stopped,1); assert.equal(h.closed,1); assert.equal(h.results.length,0);
});
test('a good detection between failures starts the count again', async () => {
  const { INFERENCE_GIVE_UP } = await import('../src/devices/body-camera/session.js');
  let n = 0; const h = harness(); h.engine.detect = async () => { n++; if (n % INFERENCE_GIVE_UP === 0) return { landmarks: [] }; throw new Error('busy'); };
  await h.session.start();
  for (let i = 1; i <= INFERENCE_GIVE_UP * 3; i++) await h.frame(1000 * i);
  assert.equal(h.session.phase, 'active'); assert.equal(h.stopped, 0); assert.ok(h.results.length >= 2);
});

test('camera diagnostics distinguish an in-flight first inference from video that stopped advancing',async()=>{
 const pending=deferred(),h=harness();h.engine.detect=()=>pending.promise;h.engine.diagnostics={stage:'portrait-loading'};await h.session.start();const run=h.frame(250);await Promise.resolve();
 const busy=h.session.diagnostics;assert.equal(busy.inFlight,true);assert.equal(busy.attempts,1);assert.equal(busy.accepted,0);assert.equal(busy.lastAcceptedAgeMs,null);assert.equal(busy.engine.stage,'portrait-loading');
 pending.resolve({landmarks:[]});await run;assert.equal(h.session.diagnostics.accepted,1);assert.equal(h.session.diagnostics.inFlight,false);
 await h.frame(1600,false);assert.equal(h.session.diagnostics.attempts,1);assert.ok(h.session.diagnostics.lastAcceptedAgeMs>=1600);h.session.stop();
});
test('camera failure has a stable error code and stopped inference cannot modify later session counters',async()=>{
 const h=harness();h.engine.detect=async()=>{throw Object.assign(new Error('not persisted'),{code:'POSE_REQUEST_TIMEOUT'});};await h.session.start();await h.frame();assert.equal(h.session.diagnostics.lastError,'POSE_REQUEST_TIMEOUT');assert.equal(h.session.diagnostics.inFlight,false);assert.doesNotMatch(JSON.stringify(h.session.diagnostics),/not persisted/);h.session.stop();
});
test('issue 2366: queued camera captures after admission, so waiting for other work does not invalidate the new frame',async()=>{
 const {WorkloadScheduler}=await import('../src/devices/gpu/scheduler.js');const s=new WorkloadScheduler(),h=harness({scheduler:s});await h.session.start();const held=await s.acquire('vision-load'),frame=h.frame(200);await Promise.resolve();assert.equal(h.session.diagnostics.waitingForSchedule,true);h.setTime(5000);h.video.currentTime=5;held();await frame;assert.equal(h.results.length,1);assert.equal(h.results[0].capturedAt,5000);assert.equal(h.session.diagnostics.lastScheduleWaitMs,4800);assert.equal(h.session.diagnostics.waitingForSchedule,false);h.session.stop();
});
test('stopping a queued camera does not reopen it or release another active workload',async()=>{
 const {WorkloadScheduler}=await import('../src/devices/gpu/scheduler.js');const s=new WorkloadScheduler(),h=harness({scheduler:s});await h.session.start();const held=await s.acquire('ai-inference'),frame=h.frame();h.session.stop();await frame;assert.equal(s.diagnostics.queued.length,0);assert.equal(s.diagnostics.active.kind,'ai-inference');assert.equal(h.results.length,0);held();assert.equal(h.calls,1);
});
test('FPS preference affects initial stream constraints and live apply records negotiated hardware limits',async()=>{
 const h=harness();await h.session.setFPS(5);await h.session.start();assert.equal(h.requests[0].video.frameRate.max,5);let rate=5;const track=h.stream.getVideoTracks()[0];track.getSettings=()=>({frameRate:rate});track.applyConstraints=async c=>{rate=Math.min(c.frameRate.ideal,24);};await h.session.setFPS(60);assert.equal(h.session.fpsDiagnostics.requested,60);assert.equal(h.session.fpsDiagnostics.negotiated,24);assert.equal(h.calls,1);assert.equal(h.session.phase,'active');h.session.stop();
});
test('FPS apply failure leaves the stream active and a rapid later selection wins after earlier apply settles',async()=>{
 const h=harness();await h.session.start();const track=h.stream.getVideoTracks()[0];track.applyConstraints=async()=>{throw Object.assign(Error(),{name:'OverconstrainedError'});};assert.equal(await h.session.setFPS(30),false);assert.equal(h.session.fpsDiagnostics.error,'OverconstrainedError');assert.equal(h.session.phase,'active');const gate=deferred();let actual=15;track.getSettings=()=>({frameRate:actual});track.applyConstraints=async c=>{if(c.frameRate.ideal===30)await gate.promise;actual=c.frameRate.ideal;};const first=h.session.setFPS(30);await Promise.resolve();await Promise.resolve();const last=h.session.setFPS(5);gate.resolve();await Promise.all([first,last]);assert.equal(actual,5);assert.equal(h.session.fpsDiagnostics.negotiated,5);h.session.stop();
});
test('observed camera frame callbacks count independently of inference and late callbacks cannot reopen stopped observation',async()=>{
 let callback,source=0,cancelled=0;const h=harness({onSourceFrame:()=>source++});h.video.requestVideoFrameCallback=fn=>{callback=fn;return 42;};h.video.cancelVideoFrameCallback=id=>{assert.equal(id,42);cancelled++;};await h.session.start();callback();assert.equal(source,1);const late=callback;h.session.stop();late();assert.equal(source,1);assert.equal(cancelled,1);assert.equal(h.calls,1);
});
test('optional camera frame observer failures do not disable camera or drop stage timing results',async()=>{
 const seen=[],h=harness({onTiming:t=>seen.push(t)});h.video.requestVideoFrameCallback=()=>{throw Error('unsupported');};h.engine.detect=async()=>({landmarks:[],timings:{poseMs:20,portraitMs:40}});await h.session.start();await h.frame();assert.equal(h.session.phase,'active');assert.deepEqual(seen[0].timings,{poseMs:20,portraitMs:40});assert.equal(seen[0].accepted,true);h.session.stop();
});
test('stopping while video play is pending cannot register a late telemetry observer',async()=>{const d=deferred(),h=harness();let observers=0;h.video.play=()=>d.promise;h.video.requestVideoFrameCallback=()=>++observers;const starting=h.session.start();await Promise.resolve();h.session.stop();d.resolve();await starting;assert.equal(observers,0);assert.equal(h.session.phase,'idle');});

test('expired queued pose work resumes with a new frame instead of silently stopping the camera',async()=>{
 let calls=0;const scheduler={run:async(k,f)=>f(),acquire:async()=>{if(!calls++)throw Object.assign(new Error(),{name:'AbortError',code:'WORK_EXPIRED'});return ()=>{};}};
 const h=harness({scheduler});await h.session.start();await h.frame();assert.equal(h.session.phase,'active');assert.equal(h.session.diagnostics.dropped,1);assert.equal(h.frames.size,1);await h.frame();assert.equal(h.results.length,1);assert.equal(h.session.phase,'active');h.session.stop();
});
test('a camera that refuses the frame-rate cap still opens (Mac built-in camera in WebKit)', async () => {
  const asked = []; const h = harness();
  h.session.mediaDevices = { getUserMedia: async (c) => { asked.push(c.video.frameRate); if (c.video.frameRate) throw Object.assign(new Error(), { name: 'OverconstrainedError' }); return h.stream; } };
  await h.session.start(); assert.equal(h.session.phase, 'active'); assert.equal(asked.length, 3); assert.equal(asked[2], undefined);
  assert.equal(asked[0].max, asked[0].ideal); assert.equal(asked[1].max, undefined); h.session.stop();
});

test('a Mac uses its own camera, not the iPhone handed over nearby', async () => {
  const track = (label) => ({ label, stop() { this.stopped = true; } });
  const phoneTrack = track('iPhone 13 Pro Max 的相機'), ownTrack = track('FaceTime HD 相機');
  const asked = [];
  const mediaDevices = {
    getUserMedia: async (c) => { asked.push(c.video.deviceId?.exact || null); const t = c.video.deviceId ? ownTrack : phoneTrack; return { getVideoTracks: () => [t], getTracks: () => [t] }; },
    enumerateDevices: async () => asked.length ? [{ kind: 'videoinput', deviceId: 'phone', label: 'iPhone 13 Pro Max 的相機' }, { kind: 'videoinput', deviceId: 'own', label: 'FaceTime HD 相機' }] : [{ kind: 'videoinput', deviceId: '', label: '' }], // no names before the person allows it
  };
  const session = new CameraSession({ mediaDevices, video: {}, createEngine: async () => ({}) });
  const stream = await session.openCamera();
  assert.equal(stream.getVideoTracks()[0], ownTrack);
  assert.deepEqual(asked, [null, 'own']);
  assert.equal(phoneTrack.stopped, true);
});

test('a Mac that knows its cameras by name never opens the iPhone, not even for a moment', async () => {
  const asked = [], own = { label: 'FaceTime HD 相機', stop() {} };
  const mediaDevices = {
    getUserMedia: async (c) => { asked.push(c.video.deviceId?.exact || 'any'); return { getVideoTracks: () => [own], getTracks: () => [own] }; },
    enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'phone', label: 'iPhone 13 Pro Max 的相機' }, { kind: 'videoinput', deviceId: 'own', label: 'FaceTime HD 相機' }],
  };
  await new CameraSession({ mediaDevices, video: {}, createEngine: async () => ({}) }).openCamera();
  assert.deepEqual(asked, ['own']);
});

test('issue 1355 (「人體 Camera 一段時間後會卡住」): the system pauses the camera picture while the camera is on: it plays again, at most once a second, and the bundle says so', async () => {
  const h = harness(); let plays = 0; h.video.paused = false; h.video.play = async () => { plays++; h.video.paused = false; };
  await h.session.start(); const atStart = plays; await h.frame(); assert.equal(h.results.length, 1);
  h.video.paused = true; await h.frame(250, false); await new Promise(r => setTimeout(r, 0));
  assert.equal(plays, atStart + 1, 'asked to play again'); assert.equal(h.video.paused, false);
  await h.frame(); assert.equal(h.results.length, 2, 'frames come again');
  h.video.paused = true; h.video.play = async () => { plays++; throw { name: 'NotAllowedError' }; };
  await h.frame(1000, false); await h.frame(250, false); await h.frame(250, false); await new Promise(r => setTimeout(r, 0));
  assert.equal(plays, atStart + 2, 'not more than once a second');
  const d = h.session.diagnostics; assert.deepEqual([d.videoPauses, d.videoResumes, d.lastPlayError], [2, 1, 'NotAllowedError']);
  h.session.stop(); h.video.paused = true; const was = plays; h.session.keepPlaying(h.session.epoch); assert.equal(plays, was, 'a camera turned off stays off');
});
// issue 1664: failedInARow was never reset: after the camera gave up once, a new start stopped again at its first failed frame.
test('issue 1664: a new start counts its own failures; one failed frame does not stop it', async () => {
  const { INFERENCE_GIVE_UP } = await import('../src/devices/body-camera/session.js');
  const h = harness(); h.engine.detect = async () => {throw new Error('inference failed');};
  await h.session.start();
  for (let i = 1; i <= INFERENCE_GIVE_UP; i++) await h.frame(1000 * i);
  assert.equal(h.session.phase, 'error');
  await h.session.start(); assert.equal(h.session.phase, 'active');
  await h.frame(1000 * (INFERENCE_GIVE_UP + 1)); assert.equal(h.session.phase, 'active', 'one failed frame after a new start is dropped');
});
test('issue 2122: a browser\'s own error is known by its name, not by its old number', async () => {
  const h = harness({ mediaDevices: { getUserMedia: async () => { throw new DOMException('no camera', 'NotFoundError'); } } }); await h.session.start(); assert.equal(h.session.lastError, 'NotFoundError'); assert.equal(h.states.at(-1).phase, 'error');
});
// Round 67: on a computer the middle 480x640 of the camera's wide picture was asked for: 戰士二式's arms did not fit into it (「看不到右手：往你的左手邊走一步」) from where the whole person did.
test('issue 2150: the camera is asked for a picture that lies as the screen does: wide on a computer or a phone on its side, upright on an upright phone', async () => {
  for (const [wide, size] of [[true, [640, 480]], [false, [480, 640]]]) {
    const h = harness({ wide: () => wide }); await h.session.start(); const { width, height } = h.requests[0].video; assert.deepEqual([width.ideal, height.ideal], size); h.session.stop();
  }
});
/** A phone's camera: it gives a picture of the size it is asked for, turned when `sensor` (it counts as the sensor lies); asked for no size, its largest. */
function phone({ sensor = false, turns = true, ...more } = {}) {
  const h = harness({ wide: () => false, setTimer: (fn, ms) => setTimeout(fn, Math.min(ms, 1)), clearTimer: clearTimeout, ...more }), track = h.stream.getVideoTracks()[0], asked = [];
  const give = c => { const [w, x] = c.width ? [c.width.ideal, c.height.ideal] : [2464, 3280], turned = sensor && c.width; [h.video.videoWidth, h.video.videoHeight] = turned ? [x, w] : [w, x]; };
  track.applyConstraints = async c => { asked.push(c); if (turns) give(c); }; h.video.play = async () => give(h.requests.at(-1).video); return { h, asked };
}
test('issue 2276: another frame rate asks for the picture\'s size as well: with the rate alone a OnePlus gave 2464×3280', async () => {
  const { h, asked } = phone(); await h.session.start(); assert.equal(asked.length, 0, 'it lies right: nothing more is asked');
  await h.session.setFPS(15); assert.deepEqual([asked[0].width.ideal, asked[0].height.ideal, asked[0].frameRate.max], [480, 640, 15]); assert.deepEqual([h.video.videoWidth, h.video.videoHeight], [480, 640]); h.session.stop();
});
test('issue 2277: a phone that counts as its sensor lies is asked the other way round, and stays so at another frame rate', async () => {
  const { h, asked } = phone({ sensor: true }); await h.session.start(); assert.equal(h.session.phase, 'active'); assert.deepEqual([h.video.videoWidth, h.video.videoHeight], [480, 640]); assert.deepEqual([asked[0].width.ideal, asked[0].height.ideal], [640, 480]);
  await h.session.setFPS(15); assert.deepEqual([h.video.videoWidth, h.video.videoHeight], [480, 640]); assert.equal(h.calls, 1, 'the camera is not opened again'); h.session.stop();
});
test('issue 2277: a camera that lies wide whatever it is asked is left as it was', async () => {
  const { h, asked } = phone({ turns: false }); h.video.play = async () => { h.video.videoWidth = 640; h.video.videoHeight = 480; }; await h.session.start();
  assert.equal(h.session.phase, 'active'); assert.deepEqual(asked.map(c => c.width.ideal), [640, 480], 'asked once, then as before'); h.session.stop();
});
test('issue 2150: a narrow window beside another one on a computer: its camera still lies wide; an upright phone stays upright', async () => {
  const was = Object.fromEntries(['innerWidth', 'innerHeight', 'screen'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const put = o => { for (const [k, value] of Object.entries(o)) Object.defineProperty(globalThis, k, { configurable: true, value }); };
  try {
    for (const [now, size] of [[{ innerWidth: 720, innerHeight: 800, screen: { width: 1440, height: 900 } }, [640, 480]], [{ innerWidth: 390, innerHeight: 844, screen: { width: 390, height: 844 } }, [480, 640]], [{ innerWidth: 844, innerHeight: 390, screen: { width: 390, height: 844 } }, [640, 480]]]) {
      put(now); const h = harness(); await h.session.start(); const { width, height } = h.requests[0].video; assert.deepEqual([width.ideal, height.ideal], size); h.session.stop();
    }
  } finally { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});
