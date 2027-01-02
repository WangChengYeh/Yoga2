import { sourceText } from '../../devices/language/index.js?v=0.21.43';
import { frontOf } from '../../devices/display/front.js?v=0.21.43';
import { poseFiles } from './pose-files.js?v=0.21.43';
import { setupCameraPreviewLayout } from '../../devices/display/camera-preview-layout.js?v=0.21.43';
import { createBars } from '../../devices/bars/index.js?v=0.21.43';
import { COACH_CHAR_MS } from '../../devices/bars/hint.js?v=0.21.43';
import { HintManager } from '../talk/hint-manager.js?v=0.21.43';
import { PoseEvaluationEngine, bodyNow, facesSideways, readingLife, READING_GAP_MAX } from './pose-evaluation.js?v=0.21.43';
import { createPoseCompare, createWarningHold, infoOf, withCompare, compareText, finishedText, finishedLine, finishedShort, tallyText } from './pose-compare.js?v=0.21.43';
import { createPoseDebugOverlay } from './pose-debug.js?v=0.21.43';
import { CAMERA_FPS, ANALYSIS_FPS, cameraPreferences } from '../../devices/stage-camera/camera-settings.js?v=0.21.43';
import { humanObservation, humanContext } from '../talk/coach-context.js?v=0.21.43';
import { CameraSession, createBodyCamera } from '../../devices/body-camera/index.js?v=0.21.43';
import { createPoseEngine } from './pose-engine.js?v=0.21.43';
import { feedbackKey, isFreshResult, holdOf, heldAll } from './pose-rules.js?v=0.21.43';
import { framingNow } from './framing-hint.js?v=0.21.43';
import { poseScores, learnStanding, ScoreDisplay } from './pose-score.js?v=0.21.43';
import { Standing } from './pose-body.js?v=0.21.43';
import { createMouthActivity } from './mouth-activity.js?v=0.21.43';
import { createCompany, createFacing } from './seen.js?v=0.21.43';
import { el, one } from '../../devices/display/dom.js?v=0.21.43';
import { createDebugView } from './debug-view.js?v=0.21.43';

// While a level's show plays nothing checks her pose: no body model and no light reading run, and while the microphone is not
// wanted no frame is read at all (issue 1965). The camera reads only the mouth (the iPhone's microphone waits for it, devices/mic). A detection takes ~0.5 s on a slow phone and stops the picture for 0.2 s (OnePlus, level 2: one stutter a
// second, 2026-12-22), so while a show plays a reading may take SHOW_SHARE of the time: a slow phone reads once every SHOW_GAP, a quick one up
// to every SHOW_LEAST. A short 「暫停」 falls between two slow readings (issue 2128), so when the recogniser hears a voice (heardVoice) it
// reads LOOKS times at once, not more often than every LOOK_AGAIN; and while the show stands still, paused or at a question, as often as in a lesson.
export const SHOW_GAP = 2000, SHOW_LEAST = 400, SHOW_SHARE = 1 / 8, LOOKS = 3, LOOK_GAP = 300, LOOK_AGAIN = 4000;
// The slowest a lesson is read: three readings that agree, each still fresh (POSE_TTL_MS), are what a word to the person needs. At .75
// a second (the automatic load control at 25 %) a whole lesson said only 「正在確認動作」. A saving goes down to this, not under it (nor can the person choose less).
export const MIN_ANALYSIS_FPS = ANALYSIS_FPS[0];
export const visionGap = ({ powerSaving = false, fps, show = false, still = false, looking = false, takes = Infinity }) => Math.max(powerSaving ? 350 : 0, !show || still ? 0 : looking ? LOOK_GAP : Math.min(SHOW_GAP, Math.max(SHOW_LEAST, takes / SHOW_SHARE)), 1000 / fps);

/** The phone has no time to look at her just now (the AI loads, a place is put up). It is not the camera, nor the person: the big line keeps the lesson's
 *  own words, and says it only after BUSY_SAID_MS, when the numbers have been gone long enough to be missed. */
export const RESTING='現在先不看姿勢。',BUSY='現在有點忙，等一下再看你的動作。',BUSY_SAID_MS=4000;

export function setupPosePanel({ mouthWanted=()=>true /* #1592: the face model runs only while the microphone listens */, inShow=()=>false /* a level's show plays: no pose is checked (SHOW_GAP) */, showStill=()=>false /* it is paused, or waits for an answer */, coachPoints=()=>null /* her bones now in camera numbering (skeleton.js), for 骨架對齊比對 (issue 1445) */, practicing=undefined /* debug-view.js: a lesson is its course bar */, bodyCamera=createBodyCamera() /* 手機相機 (devices/body-camera) */, scheduler=null,onHintChange=()=>{},onZoomChange=()=>{} /* 3D 相機遠近 changed (issue 656: was a page-wide DOM event) */,createSession=options=>new CameraSession(options),onEvaluationTiming=()=>{},now=()=>performance.now(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id),getCaps=()=>({camera:60,analysis:15,maxSide:512}),onTiming=()=>{},onSourceFrame=()=>{},getFrame, isPlaying, isPowerSaving, onMediaState=()=>{},onRuntime=()=>{},onObservation=()=>{},onFailure=()=>{} }) {
  const $ = (id) => el(document, id);
  const preference=cameraPreferences();$('camera-fps').value=String(preference.value.cameraFPS);$('analysis-fps').value=String(preference.value.analysisFPS);if($('camera-zoom'))$('camera-zoom').value=String(preference.value.zoom);
  const video = $('camera-video'), overlay = $('camera-overlay'), preview = $('camera-preview');
  const previewLayout=setupCameraPreviewLayout({preview,frame:$('camera-debug-frame'),video});
  let debugView=null;
  const compare=createPoseCompare(),warned=createWarningHold(),company=createCompany(),facing=createFacing();
  const debugOverlay=createPoseDebugOverlay({canvas:overlay,enabled:()=>Boolean(debugView?.shown)});
  const lightCanvas = document.createElement('canvas'); lightCanvas.width = lightCanvas.height = 16;
  const lightContext = lightCanvas.getContext('2d', { willReadFrequently: true });
  const bars=createBars(document);
  const evaluator = new PoseEvaluationEngine();
  const hints=new HintManager({now});
  const scoreDisplay=new ScoreDisplay(),standing=new Standing() /* how this person looks standing */;let looks=0,lookedAt=-Infinity; // heardVoice
  let latestScores=null,shownScores=null;
  // The two numbers go to the top bar's scores place (devices/bars): it decides whether they show now.
  function showScores(scores){
    if(!scores){scoreDisplay.reset();latestScores=null;shownScores=null;bars.scores.set(null);return;}
    latestScores=scores;shownScores=scoreDisplay.update(scores);bars.scores.set(shownScores);
  }
  let evaluationTimer=null;
  function resetEvaluation(){clearTimer(evaluationTimer);evaluationTimer=null;evaluator.reset();hints.reset();warned.reset();latestObservation=null;}
  // No new reading in time: what the last one said is taken back (words, hint, the mark on her). What the readings agreed on so far is
  // kept: the next one, however late (READING_GAP_MAX), counts on from it.
  function expireWords(){evaluationTimer=null;if(getFrame().complete)return;hints.reset();warned.reset();latestObservation=null;busy();}
  // Where no pose is looked at (a show, the way into a level) nobody waits for one: 「現在有點忙」 stood there up to 6.5 s while a level loaded (issue 2331).
  // Nor before the lesson is begun: the app just opened, its AI getting ready, and up to 5.8 s of it.
  const begun=()=>{const f=getFrame();return isPlaying()||f.index>0||f.localTime>0;};
  function busy(){if(inShow()||!begun()){late=null;feedback(RESTING);return;}late??=now();feedback(BUSY,'info');}
  let key = null,latestObservation=null;const names=new Map();  // move id → its name, for the words after it
  let over=null /* a result already told */,doing={};  // the move and where in it the last reading was: 再一次 goes back in it
  let late=null; // since when no reading came though the camera's picture moves: the phone is busy (issue 2267)
  const FAILED_SHOWN_MS=8000,FAILED_AGAIN_MS=30000,failedFor=words=>Math.max(FAILED_SHOWN_MS,words.length*COACH_CHAR_MS+1000);  // why the camera does not open, to the end of its pages on a phone (hint.js pageOf); told again only when the last try is this long ago
  const FINISHED_SHOWN_MS=15000;  // the move just done stays in the words for the pause after it
  let summary = {valid:false,message:'',updatedAt:0};
  const getKey = () => feedbackKey(getFrame(), isPlaying());
  const clear = () => debugOverlay.clear();
  const noCamera=()=>session.phase==='error'&&['NotFoundError','OverconstrainedError'].includes(session.lastError);
  const failed={words:'',at:-Infinity,last:-Infinity,told:false};
  function feedback(message, kind = 'info') {
    summary = { kind,valid: kind === 'observed' || kind === 'hint', message, updatedAt: now() };
    if(sourceText($('camera-feedback'))!==message)$('camera-feedback').textContent = message;
    $('camera-feedback').dataset.kind = kind;onHintChange();
  }
  const config = document.documentElement.dataset;
  // #1724: index.html gives ./vendor/…/mediapipe/; import() in pose-core.js resolves a relative address against pose-core.js
  // (src/coach/watch/vendor/… 404, the camera never started), so it is made whole here, against the page.
  const page = globalThis.location?.href, given = config.visionRoot || './vendor/mediapipe/', sdkRoot = page ? new URL(given, page).href : given;
  const modelUrl = config.poseModelUrl || new URL('./models/pose_landmarker_lite.task', location.href).href;
  const faceModelUrl = config.faceModelUrl || (globalThis.location ? new URL('./models/face_landmarker.task', location.href).href : './models/face_landmarker.task');
  const models = poseFiles([modelUrl, faceModelUrl]);
  const mouth = createMouthActivity();
  const effective=()=>{const caps=getCaps(),f=caps.cpuFactor??1,camera=Math.min(preference.value.cameraFPS*f,caps.camera);return {camera:CAMERA_FPS.filter(v=>v<=camera).at(-1)||5,analysis:Math.max(MIN_ANALYSIS_FPS,Math.min(preference.value.analysisFPS*f,caps.analysis))};};
  const updatePolicy=()=>{void session.setFPS(effective().camera);fpsStatus();};
  function fpsStatus(){const f=session.fpsDiagnostics;const text=`相機選擇 ${preference.value.cameraFPS} FPS，生效上限 ${f.requested} FPS，協商 ${f.negotiated??'未知'} FPS；辨識上限 ${effective().analysis} FPS。${f.status==='failed'?'設定失敗，維持原串流。':f.status==='unsupported'?'此瀏覽器不支援即時調整，重新開相機才套用。':''}`;$('camera-fps-status').textContent=text;}
  // A show began: no body is looked at until it ends, so what the last reading said (numbers, marks, words) is taken back.
  function restPose(){compare.lost(null,now());over=compare.finished; /* a move left for a show is not 「做完」 */latestObservation=null;showScores(null);clear();resetEvaluation();feedback(RESTING);}
  const session = createSession({wantFace:mouthWanted,wantPose:()=>!inShow() /* issue 1965 */,onPoseRest:restPose,scheduler,onTiming,onSourceFrame,keepFrame:(v,at)=>debugOverlay.keep(v,at),requestedFPS:effective().camera,onFPS:fps=>{fpsStatus();onRuntime('camera-fps',{phase:fps.status,requestedFPS:fps.requested,negotiatedFPS:fps.negotiated,analysisFPS:preference.value.analysisFPS,code:fps.error||'none'});},
    video, mediaDevices: bodyCamera.mediaDevices, secure: bodyCamera.secure,
    createEngine: signal => models.with((model, face) => createPoseEngine({ moduleUrl: `${sdkRoot}vision_bundle.mjs`, wasmRoot: `${sdkRoot}wasm`, modelUrl: model, faceModelUrl: face },{signal}), {signal}),
    minInterval: () => visionGap({ powerSaving: isPowerSaving(), fps: Math.min(effective().camera, effective().analysis), show: inShow(), still: showStill(), looking: looks>0, takes: session?.lastInferenceMs ?? Infinity }),
    slowest: () => (inShow() ? SHOW_GAP : 0),
    getContext: () => ({ key: getKey(), frame: getFrame(), playing: isPlaying() }),
    measureLight: () => {
      if (!lightContext) return null;
      try {
        lightContext.drawImage(video, 0, 0, 16, 16);
        const pixels = lightContext.getImageData(0, 0, 16, 16).data;
        let sum = 0; for (let i = 0; i < pixels.length; i += 4) sum += .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
        return sum / 256;
      } catch { return null; }
    },
    onState: ({ phase, message, preview: showPreview }) => {late=null;
      if(phase==='requesting')models.ahead();
      onRuntime('camera',{phase});fpsStatus();
      if(phase==='error')try{onFailure('camera',session.lastError||'CameraError',{stage:session.lastFailure?.stage||null,error:session.lastFailure?.error||null,context:{message,pipeline:session.diagnostics??null,secure:window.isSecureContext}});}catch{/* diagnostics only */}
      // The button itself (its look, its tap) is flow/default-media.js's alone (issue 907).
      $('camera-status').textContent = phase === 'active' ? '本機觀察中' : phase === 'requesting' ? '等待相機權限' : phase === 'loading' ? '準備辨識中' : phase === 'error' ? '暫時無法啟用' : '相機未開啟';
      preview.hidden = !showPreview;
      if (phase !== 'active') { company.reset(); facing.reset(); compare.lost(); latestObservation=null; clear(); resetEvaluation(); key = null; showScores(null); }
      if(phase==='error'){const at=now();if(message!==failed.words||at-failed.last>FAILED_AGAIN_MS){failed.at=at;failed.told=false;}failed.words=message;failed.last=at;}
      feedback(message, phase === 'error' ? 'setup' : 'info');
      onMediaState();
      one(document, '.studio').classList.toggle('camera-on', showPreview);
    },
    onStale: ({frozen=false}={}) => {if(frozen)late=null;compare.lost();latestObservation=null;showScores(null);onRuntime('camera-stale',{phase:session.engine?.diagnostics?.stage||'unknown'}); clear(); resetEvaluation(); if(frozen)feedback('相機畫面未及時更新，暫停動作判斷。','setup');else busy(); },
    onResult: (given, now) => {late=null;if(looks>0)looks--;if(given.pose===false){mouth.add(given.jawOpen??null);return;} // a show: the mouth alone (issue 1965)
      const data=facing.of(company.of(given,now),now,{sideways:facesSideways(given.context?.frame),aspect:video.videoWidth/video.videoHeight||1});mouth.add(data.jawOpen??null);
      if (video.videoWidth && video.videoHeight) {
        previewLayout.update();
        overlay.width = video.videoWidth; overlay.height = video.videoHeight;
      }
      const people=data.landmarks||[];
      const aspect=video.videoWidth/video.videoHeight||1;if(people.length===1&&data.context?.frame&&data.context.playing)learnStanding(standing,people[0],data.context.frame,aspect);
      // 骨架對齊比對 (pose-compare.js, issue 1445): her skeleton now against the person's. Its score is 像教練, its joint most
      // off is the hint and the voice (「也換成它的」); 在鏡頭 stays pose-score.js's.
      const move=data.context?.frame?.lesson,at=data.context?.frame?.localTime,hold=move&&holdOf(data.context.frame,doing.move===move.id?doing.at:null);if(move){names.set(move.id,move.name);const {index}=data.context.frame;if(doing.move===move.id&&at<doing.at-1){if(index===doing.index)compare.again();else compare.finish(now);}doing={move:move.id,index,at};}const compared=people.length===1&&move?compare.update(people[0],coachPoints()?.points,move.id,now,aspect,data.capturedAt,Boolean(move.side),Boolean(data.context.playing)&&evaluator.raw?.status!=='unknown' /* what the last reading could not judge (half the body, no light) is not held */,bodyNow(data,data.context.frame,{aspect,standing}),Math.min(READING_GAP_MAX,readingLife(now-data.capturedAt,evaluator.gap)),hold):(compare.lost(move?.id,now),null);
      if(data.context?.frame?.complete)compare.finish(now); // the course ended on this move: its words come now, not when the next one begins
      const scores=withCompare(people.length===1?poseScores(people[0],data.context?.frame,aspect,data.worldLandmarks?.[0],standing):{inFrame:0,match:0,parts:{}},compared);
      showScores(scores);
      debugOverlay.update(data,now,compared,infoOf(move?.name));
      if (!isFreshResult(data, getKey(), now)) { resetEvaluation(); feedback('等待目前課程的新關節資料。'); return; }
      const started=performance.now();
      const stable=evaluator.update(data,data.context.frame,{now,playing:data.context.playing,aspect:video.videoWidth/video.videoHeight,standing,compared});
      warned.see(evaluator.raw?.valid?compared:null,stable.status==='correction',now,evaluator.gap);
      const observation=evaluator.raw||stable;
      const finished=performance.now();onEvaluationTiming(started,finished);
      clearTimer(evaluationTimer);
      if(stable.expiresAt!==null)evaluationTimer=setTimer(expireWords,Math.max(0,stable.expiresAt-now));
      const display=hints.acceptEvaluation(stable,{scope:getKey()});
      const shown=framingNow(display?{...stable,code:display.code,message:display.message,kind:display.kind}:stable,evaluator.raw);
      latestObservation=humanObservation(data,observation,shown,latestScores);
      onObservation(data,observation,shown);
      // The words under the camera carry the comparison (「吻合度、保持秒數、曲線和提示框，都在下面文字」): the hint with its 吻合
      // and 保持 while doing; between moves and after, the move just done with its curve. The voice says the hint alone.
      const done=compare.finished;if(['stabilizing','matched','correction'].includes(stable.status))over=done; // the next move's hold has begun: the last one's result has been told
      const ended=data.context.frame.complete; // nothing is judged any more: they walk up to the phone to read it
      if(done&&done!==over&&(ended||now-done.at<FINISHED_SHOWN_MS&&['transition','paused'].includes(stable.status)))feedback(finishedText(done,names.get(done.key)),'observed');
      else if(ended)feedback(getFrame().done||'今天的練習完成了，可以休息或再練一次。','info');
      else feedback(compareText(shown.message,shown.status==='correction'||shown.status==='matched'?compared:null),shown.kind);
    },
  });
  // 相機／骨架除錯畫面: when it is seen is debug-view.js's (issues 1415, 1421).
  debugView=createDebugView({document,preview,practicing,cameraOn:()=>Boolean(session.stream) /* issue 1434 */,onChange:()=>{previewLayout.update();debugOverlay.refresh();}});
  $('camera-fps').addEventListener('change',()=>{preference.set({cameraFPS:$('camera-fps').value});$('camera-fps').value=String(preference.value.cameraFPS);updatePolicy();});
  // 相機遠近 (issue 222): saved with the camera settings; app.js moves the 3D view on the event.
  $('camera-zoom')?.addEventListener('change',()=>{preference.set({zoom:$('camera-zoom').value});$('camera-zoom').value=String(preference.value.zoom);onRuntime('camera-zoom',{phase:'updated',value:preference.value.zoom});onZoomChange(preference.value.zoom);});
  $('analysis-fps').addEventListener('change',()=>{preference.set({analysisFPS:$('analysis-fps').value});$('analysis-fps').value=String(preference.value.analysisFPS);fpsStatus();onRuntime('camera-fps',{phase:'analysis-updated',requestedFPS:preference.value.cameraFPS,negotiatedFPS:session.fpsDiagnostics.negotiated,analysisFPS:preference.value.analysisFPS});});
  fpsStatus();
  frontOf(document, window).on({ away() { if (['requesting', 'loading', 'active'].includes(session.phase)) session.stop('切到背景已關閉相機，回來後可重新開啟。'); }, gone() { session.stop(); } });
  return {
    updatePolicy,
    start:()=>session.start(),
    stop:()=>session.stop(),
    /** The last 在鏡頭 / 像教練 numbers shown (null without a person in view). */
    get latestScores(){return latestScores;},
    /** There is none to open: nobody is asked to open it (hint.js). */ get noCamera(){return noCamera();},
    get mediaStatus(){return {phase:session.phase,open:Boolean(session.stream),error:session.lastError||null,unsupported:!bodyCamera.supported};},
    get memoryStatus(){const settings=session.stream?.getVideoTracks?.()[0]?.getSettings?.()||{};return {settings:preference.value,effective:effective(),processingFPSCap:Math.min(effective().camera,effective().analysis),fps:session.fpsDiagnostics,phase:session.phase,video:{width:video.videoWidth,height:video.videoHeight,negotiatedFPS:settings.frameRate??null,oneRGBAFrameBytesEstimate:video.videoWidth*video.videoHeight*4,decoderBuffersBytes:null},pipeline:session.diagnostics};},
    get aiContext(){return humanContext(latestObservation,{now:performance.now(),phase:session.phase,lesson:getFrame().lesson.id,videoWidth:video.videoWidth,videoHeight:video.videoHeight});},
    publishHint(hint,token){const accepted=hints.publish(hint,token);if(accepted)onHintChange();return accepted;},
    // The bar under the coach shows the hint with 吻合 and 保持, or the move just done with its curve (「都在下面文字」); the voice reads hints alone.
    get displayHint(){const read=hints.snapshot(),h=['transition','stabilizing'].includes(read?.code)?null:read /* on the way into a pose, and till the first readings agree, the big line is the step's own words: 「正在確認動作」 took them from every hold's start */,c=compare.latest,done=compare.finished;
      if(summary.kind==='observed'&&done&&summary.message===finishedText(done,names.get(done.key))&&getFrame().complete)return {id:`compare-done-${done.key}`,code:'compare-done',source:'camera',kind:'observed',message:finishedLine(done,names.get(done.key)),timestamp:summary.updatedAt,expiresAt:Infinity,context:{scope:getKey(),generation:0}};
      if(getFrame().complete)return null;
      if(h&&c&&(h.kind==='hint'||h.kind==='observed'))return {...h,tally:tallyText(c)};  // the second line: the hint's words stay, so no new hint each frame
      // 地板課: the phone is being put down at the mat's side: 「還沒看清楚你，請讓頭、雙手與雙腳完整入鏡。」 stood for the whole twelve seconds in place of where it goes.
      const f=getFrame(),carried=f.lesson?.side&&/手機/.test(f.cue);if(carried&&summary.message!==failed.words)return null;
      {if(summary.message===failed.words&&!failed.told){if(!begun()){failed.at=now();return h;}failed.told=true;failed.at=now() /* its time begins when it is told: the safety line's first seconds, and the loading before them, do not ask here */;}} // before a lesson the line is the safety line's (hint.js): why there is no camera is told once it has begun
      if(summary.message===failed.words&&noCamera())return h; // a computer without one: a word on the second line (went), the lesson's first cue is not covered (issue 2661)
      const over=summary.message===failed.words?failed.at+failedFor(failed.words):Infinity; // no camera: said once, then the lesson's own words (issue 2122)
      return h||((summary.kind==='setup'||late!==null&&summary.message===BUSY&&now()-late>=BUSY_SAID_MS)&&now()<over?{id:'camera-state',code:'camera-state',source:'camera',kind:'setup',message:summary.message,timestamp:summary.updatedAt,expiresAt:over,context:{scope:getKey(),generation:0}}:null);},
    /** How the move went, as she comes out of its last hold, for the bar's second line: [with its name, shorter], or null. Not at the next move's start: that one's
     *  first step lasts 3 to 5 seconds, and its words were gone before they could be read. */
    get went(){const f=getFrame(); if(noCamera()&&f.index===0&&f.localTime>=4.9&&f.localTime<4.9+failedFor(failed.words)/1000)/* whom the first move may hurt has its turn first: 5 s (devices/bars/hint.js) */return ['這台沒有相機，跟著教練做就好。']; const done=session.phase==='active'&&doing.move===f.lesson.id&&heldAll(f)?compare.soFar:null;return done?.key===f.lesson.id?finishedShort(done,f.lesson.name):null;},
    /** The warning to draw on her now (coach/body/warning-marks.js): { key, sides } or null. */
    get warning(){return warned.now(now());},
    get active() { return session.phase === 'active'; },
    /** The two numbers as the person reads them at the top (whole, 0 to 9). */
    get shownScores(){return shownScores?{...shownScores}:null;},
    get scores(){return latestScores?{...latestScores}:null;},
    get diagnostics(){return {debugView:debugView?.diagnostics??null,ring:debugOverlay.ring,compare:compare.diagnostics,mouth:mouth.diagnostics,people:company.diagnostics,facing:facing.diagnostics,scores:latestScores,settings:preference.value,effective:effective(),processingFPSCap:Math.min(effective().camera,effective().analysis),phase:session.phase,mode:session.engine?.mode||null,pipeline:session.diagnostics,summary:{...summary},evaluation:evaluator.snapshot(now()),hints:hints.diagnostics,video:{width:video.videoWidth,height:video.videoHeight,readyState:video.readyState}};},
    /** The recogniser hears a voice in a show: is it the person's? The mouth is read at once. */
    heardVoice(){const at=now();if(!inShow()||at-lookedAt<LOOK_AGAIN)return;lookedAt=at;looks=LOOKS;session.hurry?.();},
    /** The mouth is moving now (or just was): the microphone is listened to only then. */
    mouthTalking(){return session.phase==='active'&&mouth.talking();},
    /** A mouth to go by: the camera is on and a face is in its picture. Without one the microphone alone decides (devices/mic/rules.js, rule 2). */
    mouthSeen(){return session.phase==='active'&&mouth.seen();},
    /** The camera is on, but had no reading lately to tell by (the AI has the one place): devices/mic/rules.js, rule 2. */
    mouthUnseen(){return session.phase==='active'&&mouth.unseen();},
    get mouth(){return mouth.diagnostics;},
    get summary() { return { ...summary,valid:summary.valid&&evaluator.snapshot(now()).valid, active: session.phase === 'active', inFrame: latestScores?.inFrame >= 9, say: summary.kind==='hint' ? compare.latest?.worst?.say || '' : '' }; },
    contextChanged() {
      const next = getKey();
      if (key !== next) {
        key = next; late = null /* the new words have their time on the big line first */; resetEvaluation(); clear();
        if (session.phase === 'active') feedback('正在確認目前動作，畫面穩定後提供觀察。');
      }
    },
  };
}
