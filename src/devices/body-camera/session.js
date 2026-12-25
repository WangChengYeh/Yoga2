import { CAMERA_FPS } from '../stage-camera/camera-settings.js?v=0.20.61';
import { whereToAllow } from '../platform/permission-help.js?v=0.20.61';
import { inApp } from '../platform/index.js?v=0.20.61';
/** Failed detections in a row before the camera is stopped (#1587); one or two are dropped frames. */
export const INFERENCE_GIVE_UP = 4;
/** No new result for this long: the picture is stale. Longer when the readings are asked for further apart (a level's show, every 2 s). */
export const staleAfter = interval => Math.max(1500, (Number(interval) || 0) + 1000);
/** What went wrong, as a word. A browser's own error (DOMException) has an old number as its code (NotFoundError: 8): its name says it. */
const codeOf = error => (typeof error?.code === 'string' && error.code) || error?.name || 'CameraError';
export function cameraMessage(error) {
  // #1577: an app has no browser to change: its words are the app's.
  const app = inApp();
  const messages = {
    NotAllowedError: `未取得相機權限。${whereToAllow('相機')}，或繼續使用不開相機的帶練。`,
    NotFoundError: '找不到可用相機，仍可使用一般帶練。',
    NotReadableError: '相機可能正被其他 App 使用，請關閉後再試。',
    OverconstrainedError: app ? '相機無法使用這個設定，請關掉 App 再重新打開。' : '相機無法使用這個設定，請換新版瀏覽器再試。',
    SecurityError: app ? '相機無法開啟，請關掉 App 再重新打開。' : '相機需要 HTTPS 安全網頁，請用正式網站開啟。',
    UnsupportedError: app ? '這台裝置無法開啟相機，仍可使用一般帶練。' : '這個瀏覽器無法開啟相機，請改用 Safari 或 Chrome。',
  };
  return messages[error?.name] || '姿勢觀察無法啟動或已中斷，請重試；一般帶練仍可使用。';
}
const isPhoneCamera = (label) => /iphone|ipad|continuity|接續互通|連續互通/i.test(label || '');
const stopTracks = (stream) => stream?.getTracks().forEach((track) => track.stop());

export class CameraSession {
  constructor({ wantFace=()=>true /* #1592: read the mouth this frame */,wantPose=()=>true /* issue 1965: look for the body this frame */,onPoseRest=()=>{} /* the body is no longer looked at */,scheduler=null,requestedFPS=20,onFPS=()=>{},onTiming=()=>{},onSourceFrame=()=>{},keepFrame=()=>{},video, mediaDevices, createEngine, onState = () => {}, onResult = () => {}, onStale = () => {}, getContext = () => ({}), measureLight = () => null, now = () => performance.now(), requestFrame = (fn) => requestAnimationFrame(fn), cancelFrame = (id) => cancelAnimationFrame(id), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id), secure = true, wide = () => globalThis.innerWidth > globalThis.innerHeight || globalThis.screen?.width > globalThis.screen?.height /* the screen: a computer's camera lies wide, also beside a narrow window */, minInterval = () => 180, slowest = () => 0 /* the longest it may be */ }) {
    Object.assign(this, { wantFace,wantPose,onPoseRest,scheduler,requestedFPS,onFPS,onTiming,onSourceFrame,keepFrame,video, mediaDevices, createEngine, onState, onResult, onStale, getContext, measureLight, now, requestFrame, cancelFrame, setTimer, clearTimer, secure, wide, minInterval, slowest });
    this.fpsStatus='next-start';this.fpsSerial=0;this.waitingSince=null;this.jobAbort=null;this.phase = 'idle';this.attempts=0;this.accepted=0;this.slow=0;this.inFlightSince=null;this.lastAcceptedAt=null;this.activeAt=null;this.lastError=null; this.epoch = 0; this.stream = null; this.engine = null; this.handle = null;
  }
  emit(phase, message) { this.phase = phase; this.onState({ phase, message, preview: Boolean(this.stream) }); }
  // Some cameras (the Mac's built-in one in WebKit) refuse a frame-rate cap: retry with a wish, then with no frame rate.
  async openCamera() {
    // As the screen lies: on a computer, or a phone on its side, an upright picture is the middle of the camera's cut out, and arms held out or a
    // body along the mat did not fit into it from where the whole of them fits into the camera's own.
    const [width, height] = this.wide() ? [640, 480] : [480, 640], base = { facingMode: { ideal: 'user' }, width: { ideal: width }, height: { ideal: height } };
    this.shape = base;
    const tries = [{ ...base, frameRate: { ideal: this.requestedFPS, max: this.requestedFPS } }, { ...base, frameRate: { ideal: this.requestedFPS } }, base];
    // A Mac that already says its cameras' names: straight to its own one. Opening the first one and then looking at its
    // name wakes the iPhone nearby every time (the person, 2026-12-16: 「不要一直要iPhone 跟Mac 連結 camera」).
    const cameras = this.mediaDevices.enumerateDevices ? await this.cameras() : [], near = cameras.some((d) => isPhoneCamera(d.label)), own = near && cameras.find((d) => d.deviceId && d.label && !isPhoneCamera(d.label));
    let stream;
    if (own) { stream = await this.openOwn(own, tries); if (stream) return stream; }
    for (let i = 0; ; i++) {
      try { stream = await this.mediaDevices.getUserMedia({ audio: false, video: tries[i] }); break; }
      catch (error) { if (error?.name !== 'OverconstrainedError' || i === tries.length - 1) throw error; }
    }
    return isPhoneCamera(stream.getVideoTracks?.()[0]?.label) ? this.ownCamera(stream, tries) : stream;
  }
  // A Mac may hand over the iPhone nearby (Continuity Camera): use the computer's own camera
  // when it has one (the person: 「Mac 的相機選項不應該有我的iPhone」).
  async ownCamera(stream, tries) {
    const own = (await this.cameras()).find((d) => d.deviceId && !isPhoneCamera(d.label)), next = own && await this.openOwn(own, tries);
    if (next) stopTracks(stream);
    return next || stream;
  }
  async cameras() { return ((await this.mediaDevices.enumerateDevices?.().catch(() => [])) || []).filter((d) => d.kind === 'videoinput'); }
  async openOwn(own, tries) {
    for (const video of tries) {
      try { const stream = await this.mediaDevices.getUserMedia({ audio: false, video: { ...video, facingMode: undefined, deviceId: { exact: own.deviceId } } }); this.shape = { width: video.width, height: video.height }; return stream; }
      catch (error) { if (error?.name !== 'OverconstrainedError') break; }
    }
    return null;
  }
  /** What the open camera is asked for, whole every time: applyConstraints puts away what it was asked before, and with the frame rate alone a
   *  OnePlus gave its full 2464×3280, ten pictures a second, for good (issue 2276). */
  asks(shape = this.shape) { return { ...shape, frameRate: { ideal: this.requestedFPS, max: this.requestedFPS } }; }
  /** The picture lies the other way than the screen: some phones count width and height as the sensor lies (a OnePlus upright gave the middle of
   *  the picture, top and bottom cut off: issue 2277). Asked for the other way round once, and kept only if the picture then lies right. */
  async turn(token) {
    const track = this.stream?.getVideoTracks?.()[0], v = this.video, want = Boolean(this.wide()), shape = this.shape;
    const right = () => !(v.videoWidth > 0) || !(v.videoHeight > 0) || v.videoWidth === v.videoHeight || (v.videoWidth > v.videoHeight) === want;
    if (right() || !track?.applyConstraints || !shape) return;
    const turned = { ...shape, width: shape.height, height: shape.width };
    try {
      await track.applyConstraints(this.asks(turned));
      for (let i = 0; i < 15 && !right() && token === this.epoch; i++) await new Promise((done) => this.setTimer(done, 100));
      if (token === this.epoch && right()) { this.shape = turned; return; }
    } catch { /* as it was */ }
    if (token === this.epoch) await track.applyConstraints(this.asks(shape)).catch(() => {});
  }
  async start() {
    if (['requesting', 'loading', 'active'].includes(this.phase)) return;
    // A new start counts its own failures (#1664: after giving up once, the next start's first failed frame stopped it again).
    const token = ++this.epoch;this.lastError=null;this.lastFailure=null;this.failedInARow=0;this.jobAbort=new AbortController();
    try {
      if (!this.secure) throw Object.assign(new Error(), { name: 'SecurityError' });
      if (!this.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'UnsupportedError' });
      this.emit('requesting', '請允許使用相機；不需要麥克風。');
      const stream = await this.openCamera();
      if (token !== this.epoch) { stopTracks(stream); return; }
      this.stream = stream; this.video.srcObject = stream;this.fpsStatus='negotiated';this.onFPS(this.fpsDiagnostics);
      for (const track of stream.getVideoTracks()) track.addEventListener?.('ended', () => { if (token === this.epoch) this.stop('相機連線已中斷，請重新開啟。'); }, { once: true });
      this.emit('loading', '相機已開啟，正在下載並準備本機辨識模型。');
      await this.video.play();
      if (token === this.epoch) await this.turn(token);
      this.observeSourceFrames(token);
      if (token !== this.epoch) return;
      const engine = this.scheduler?await this.scheduler.run('vision-load',()=>this.createEngine(this.jobAbort.signal),{signal:this.jobAbort.signal}):await this.createEngine(this.jobAbort.signal);
      if (token !== this.epoch) { engine.close(); return; }
      this.engine = engine;this.activeAt=this.now();this.lastAcceptedAt=null;this.lastInferenceMs=null;this.attempts=this.accepted=this.slow=0;this.inFlightSince=null; this.lastVideoTime = -1; this.lastResult = this.now(); this.nextAt = 0; this.stale = false;
      this.emit('active', '相機已開啟，請讓頭、雙手與雙腳完整入鏡。');
      this.schedule(token);
    } catch (error) {
      if (token !== this.epoch) return;
      this.lastError=codeOf(error);this.lastFailure={stage:'start',error};this.stop(); this.emit('error', cameraMessage(error));
    }
  }
  observeSourceFrames(token){if(token!==this.epoch||!this.stream||!this.video.requestVideoFrameCallback)return;try{this.videoFrameHandle=this.video.requestVideoFrameCallback(()=>{if(token!==this.epoch||!this.stream)return;try{this.onSourceFrame();}catch{/* Optional telemetry. */}this.observeSourceFrames(token);});}catch{/* Unsupported frame callbacks cannot stop the camera. */}}
  // The system may pause the camera's picture on its own while the camera stays on (issue 1355, iPhone App: 「人體 Camera 一段時間後會卡住」:
  // videoPaused, the track live, no frame for two minutes). The camera is this file's: while it is on, its picture plays; at most once a second.
  keepPlaying(token){if(token!==this.epoch||!this.stream||!this.video.paused)return;const now=this.now();if(now-(this.lastPlayAsk??-Infinity)<1000)return;this.lastPlayAsk=now;this.videoPauses=(this.videoPauses||0)+1;
    Promise.resolve().then(()=>this.video.play()).then(()=>{if(token===this.epoch)this.videoResumes=(this.videoResumes||0)+1;},error=>{if(token===this.epoch)this.lastPlayError=error?.name||'PlayError';});}
  schedule(token) { this.handle = this.requestFrame(() => { this.handle = null; return this.step(token); }); }
  // Nobody needs this frame: neither the body (a level's show) nor the mouth (the microphone off). It is not read at all: a reading
  // makes the picture wait (issue 1965). Not reading on purpose is not a stale picture.
  notNeeded(now) {
    const pose = Boolean(this.wantPose());
    // The show is over: the lesson is read at once, not when the show's slow reading would come round (and is not called stale meanwhile).
    if (pose) { if (this.poseRests) { this.poseRests = false; this.lastResult = now; this.nextAt = now; } return false; }
    if (!this.poseRests) { this.poseRests = true; this.onPoseRest(); }
    if (this.wantFace()) return false;
    this.lastResult = now; this.stale = false; return true;
  }
  /** Read the next picture now, not when the slow reading would come round. */
  hurry() { this.nextAt = Math.min(this.nextAt || 0, this.now()); }
  /** No reading in time. The camera's own fault only when its picture stands still; else the phone had no time to look (issue 2267). */
  late() { this.stale = true; this.onStale({ frozen: this.inFlightSince === null && (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) }); }
  /** After this long without a reading the picture is stale: by the slowest pace there may be now, as the pace changes within a show. */
  get patience() { return staleAfter(Math.max(this.minInterval(), this.slowest())); }
  async step(token) {
    if(!this.scheduler)return this.processFrame(token);
    if(token!==this.epoch||this.phase!=='active')return;
    this.keepPlaying(token);const now=this.now();if(this.notNeeded(now)){this.schedule(token);return;}if(now-this.lastResult>this.patience&&!this.stale){this.late();}if(this.video.readyState<2||this.video.currentTime===this.lastVideoTime||now<this.nextAt){this.schedule(token);return;}
    const controller=this.jobAbort;this.waitingSince=now;let release;
    const waitTimer=this.setTimer(()=>{if(token===this.epoch&&this.phase==='active'){this.late();}},1500);
    try{release=await this.scheduler.acquire('vision-frame',{signal:controller.signal,key:'latest-pose',ttlMs:1000});this.clearTimer(waitTimer);if(token===this.epoch){this.lastScheduleWaitMs=this.now()-this.waitingSince;this.waitingSince=null;}if(token===this.epoch&&this.phase==='active')await this.processFrame(token);}
    catch(error){if(token===this.epoch&&this.phase==='active'){if(error.name==='AbortError'){if(error.code==='WORK_EXPIRED'||error.code==='WORK_REPLACED'){this.dropped=(this.dropped||0)+1;this.nextAt=this.now()+this.minInterval();this.schedule(token);}return;}this.lastError=error.name;this.lastFailure={stage:'frame',error};this.stop();this.emit('error',cameraMessage(error));}}
    finally{this.clearTimer(waitTimer);if(token===this.epoch)this.waitingSince=null;release?.();}
  }
  async processFrame(token) {
    if (token !== this.epoch || this.phase !== 'active') return;
    this.keepPlaying(token);
    const stamp = this.now();
    if (this.notNeeded(stamp)) { this.schedule(token); return; }
    if (stamp - this.lastResult > this.patience && !this.stale) { this.late(); }
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime || stamp < this.nextAt) { this.schedule(token); return; }
    this.lastVideoTime = this.video.currentTime;
    const context = this.getContext();this.attempts++;this.inFlightSince=stamp;
    const watchdog = this.setTimer(() => { if (token === this.epoch && this.phase === 'active') { this.late(); } }, 1500);
    this.watchdog = watchdog;
    try {
      const pose = Boolean(this.wantPose()), brightness = pose && !this.engine.light /* the worker measures it: drawing the camera's picture here waits for the graphics card, and while a place is put up the whole page stood still for seconds */ ? this.measureLight() : null;
      // The picture this detection reads, kept for the skeleton drawn on it (#1505: picture and skeleton the same frame).
      if (pose) try { this.keepFrame(this.video, stamp); } catch { /* display only */ }
      const result = await this.engine.detect(this.video, stamp, { face: Boolean(this.wantFace()), pose });
      if (token !== this.epoch || this.phase !== 'active') return;
      const finished = this.now();
      this.onTiming({durationMs:finished-stamp,waitMs:this.lastScheduleWaitMs||0,timings:result.timings||{},worker:this.engine?.mode==='worker',accepted:finished-stamp<=1500});this.lastInferenceMs=finished-stamp;
      this.nextAt = finished + Math.max(this.minInterval(), (finished - stamp) * .5);
      this.failedInARow = 0;
      if (finished - stamp <= 1500) {
        this.lastResult = finished;this.lastAcceptedAt=finished;this.accepted++; this.stale = false;
        this.onResult({ ...result, brightness: result.brightness ?? brightness, context, capturedAt: stamp }, finished);
      } else { this.slow++;this.late(); }
      this.schedule(token);
    } catch (error) {
      if (token !== this.epoch) return;
      this.lastError=codeOf(error);this.lastFailure={stage:'inference',error};
      // One slow or failed frame (the GPU busy with the AI's answer) is dropped, not the camera (#1587: one error closed it for
      // 15 s or more, and a lesson had no feedback). Only INFERENCE_GIVE_UP failures in a row stop it.
      this.failedInARow=(this.failedInARow||0)+1;this.dropped=(this.dropped||0)+1;
      if(this.failedInARow<INFERENCE_GIVE_UP&&this.phase==='active'){this.late();this.nextAt=this.now()+Math.max(this.minInterval(),500);this.schedule(token);return;}
      this.stop(); this.emit('error', cameraMessage(error));
    } finally {if(token===this.epoch)this.inFlightSince=null; this.clearTimer(watchdog); if (this.watchdog === watchdog) this.watchdog = null; }
  }
  get diagnostics(){
    const stamp=this.now(),age=value=>Number.isFinite(value)?Math.max(0,stamp-value):null;
    return {fps:this.fpsDiagnostics,waitingForSchedule:this.waitingSince!==null,scheduleWaitMs:age(this.waitingSince),lastScheduleWaitMs:this.lastScheduleWaitMs??null,attemptFPSAverage:age(this.activeAt)>=1000?Math.round(this.attempts*100000/age(this.activeAt))/100:null,acceptedFPSAverage:age(this.activeAt)>=1000?Math.round(this.accepted*100000/age(this.activeAt))/100:null,attempts:this.attempts,accepted:this.accepted,slow:this.slow,dropped:this.dropped||0,inFlight:this.inFlightSince!==null,inFlightAgeMs:age(this.inFlightSince),activeAgeMs:age(this.activeAt),lastAcceptedAgeMs:age(this.lastAcceptedAt),lastInferenceMs:this.lastInferenceMs??null,lastVideoTime:this.lastVideoTime??null,videoCurrentTime:Number.isFinite(this.video.currentTime)?this.video.currentTime:null,videoPaused:Boolean(this.video.paused),videoPauses:this.videoPauses||0,videoResumes:this.videoResumes||0,lastPlayError:this.lastPlayError||null,lastError:this.lastError,engine:this.engine?.diagnostics||null,tracks:this.stream?.getVideoTracks().map(t=>({readyState:t.readyState||null,muted:Boolean(t.muted),enabled:t.enabled??null}))||[]};
  }
  get fpsDiagnostics(){const track=this.stream?.getVideoTracks?.()[0];let settings={};try{settings=track?.getSettings?.()||{};}catch{/* unavailable */}return {requested:this.requestedFPS,negotiated:settings.frameRate??null,status:this.fpsStatus,error:this.fpsError||null};}
  setFPS(value){
    if(!CAMERA_FPS.includes(Number(value)))return Promise.resolve(false);this.requestedFPS=Number(value);const serial=++this.fpsSerial,token=this.epoch,track=this.stream?.getVideoTracks?.()[0];this.fpsError=null;
    if(!track){this.fpsStatus='next-start';this.onFPS(this.fpsDiagnostics);return Promise.resolve(true);}
    this.fpsStatus='applying';this.onFPS(this.fpsDiagnostics);
    this.fpsUpdates=(this.fpsUpdates||Promise.resolve()).catch(()=>{}).then(async()=>{
      if(serial!==this.fpsSerial||token!==this.epoch)return false;
      if(!track.applyConstraints){this.fpsStatus='unsupported';this.onFPS(this.fpsDiagnostics);return false;}
      try{await track.applyConstraints(this.asks());if(serial!==this.fpsSerial||token!==this.epoch)return false;this.fpsStatus='negotiated';this.onFPS(this.fpsDiagnostics);return true;}
      catch(error){if(serial===this.fpsSerial&&token===this.epoch){this.fpsStatus='failed';this.fpsError=error?.name||'ConstraintError';this.onFPS(this.fpsDiagnostics);}return false;}
    });return this.fpsUpdates;
  }
  stop(message = '相機已關閉，可隨時重新開啟。') {
    ++this.epoch;if(this.videoFrameHandle!=null)try{this.video.cancelVideoFrameCallback?.(this.videoFrameHandle);}catch{/* Optional observer. */}this.videoFrameHandle=null;this.jobAbort?.abort();this.jobAbort=null;this.waitingSince=null;this.fpsStatus='next-start';
    if (this.handle !== null) this.cancelFrame(this.handle);
    this.handle = null;this.inFlightSince=null;
    this.clearTimer(this.watchdog); this.watchdog = null;
    stopTracks(this.stream); this.stream = null;
    try { this.engine?.close(); } catch { /* already closed */ }
    this.engine = null;
    this.video.pause(); this.video.srcObject = null;
    this.emit('idle', message);
  }
}
