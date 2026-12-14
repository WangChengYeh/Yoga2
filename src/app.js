import { createPracticeScene, loadCoachModel, prepareCoachMeshes, refreshCoachTextures, createPicture } from './devices/display/index.js?v=0.17.64';
const coachModelUrl = versioned(document.documentElement.dataset.modelUrl || './models/luna-v2.glb');
import { loadSavedCoach, setupCoachPanel } from './coach-glb.js?v=0.17.64';
import { createAvatarEnvelope, createAutoFraming, observeStageInsets, createStageCamera } from './devices/stage-camera/index.js?v=0.17.64';
import { cameraZoom } from './camera-settings.js?v=0.17.64';
import { setupCameraGestures, onDocument, onStageTap } from './devices/touch/index.js?v=0.17.64';
import { setupKeyboardRoom } from './devices/display/keyboard-room.js?v=0.17.64';
import { createPause } from './pause.js?v=0.17.64';
import { textureLimit, onContext, createLedger } from './devices/gpu/index.js?v=0.17.64';
import { setupHintDisplay } from './devices/display/hint-display.js?v=0.17.64';
import { trackWebGLCompletion } from './devices/gpu/completion.js?v=0.17.64';
import { TaskPerformance } from './task-performance.js?v=0.17.64';
import { setupTaskPerformancePanel } from './task-performance-panel.js?v=0.17.64';
import { performancePreferences } from './devices/gpu/policy.js?v=0.17.64';
import { DualWorkload } from './devices/gpu/budget.js?v=0.17.64';
import { WorkloadScheduler } from './devices/gpu/scheduler.js?v=0.17.64';
import { setupMemoryDiagnostics } from './memory-diagnostics.js?v=0.17.64';
import { webglMemory } from './devices/gpu/memory.js?v=0.17.64';
import { coachContext, HUMAN_JOINT_ORDER } from './coach-context.js?v=0.17.64';
import { createActivityLog, trackActivityControls } from './activity-log.js?v=0.17.64';
import { setupRuntimeLog } from './runtime-log.js?v=0.17.64';
import { setupFailureLog } from './failure-log.js?v=0.17.64';
import { reportEndpoint } from './report-core.js?v=0.17.64';
import { setupDefaultMedia } from './default-media.js?v=0.17.64';
import { setupFullscreenTools } from './devices/display/fullscreen-tools.js?v=0.17.64';
import { setupPackPanel } from './pack-panel.js?v=0.17.64';
import html2canvas from 'html2canvas';
import { captureReport, setupReportPanel } from './report-panel.js?v=0.17.64';
import { createSkeletonLayer, createAvatarCameraPointSource } from './skeleton.js?v=0.17.64';
import { practiceLayout } from './devices/display/practice-layout.js?v=0.17.64';
import { setupFullscreen } from './devices/display/fullscreen.js?v=0.17.64';
import { COURSES, LESSONS, COURSE, ALL_LESSONS, COURSE_DURATION, courseFrame, lessonStart, createPlayback, reducePlayback, formatTime, useCourse, motionAt, coachTurn } from './course.js?v=0.17.64';
import { prepareStandingCoach } from './rig.js?v=0.17.64';
import { setupPosePanel } from './pose-panel.js?v=0.17.64';
import { setupVoicePanel } from './voice-panel.js?v=0.17.64';
import { setupPlayMode } from './play-mode.js?v=0.17.64';
import { setupLevels } from './play-levels.js?v=0.17.64';
import { createSoundOut } from './devices/sound-out/index.js?v=0.17.64';
import { createMic, createHearing } from './devices/mic/index.js?v=0.17.64';
import { captureRest } from './show-rig.js?v=0.17.64';
import { versioned } from './versioned.js?v=0.17.64';
import { el, one, all } from './devices/display/dom.js?v=0.17.64';

const runtimeLog=setupRuntimeLog({win:window,doc:document});
// Full failures (message, stack, stage, context), kept across reloads: the debug bundle's `failures`.
const failureLog=setupFailureLog({win:window});
// Everything the coach does stops and goes on together (pause.js, issue 578: 「暫停應該是一個模組，menu 開啟時就要
// 通知暫停，所有的事情都可以暫停」). Whoever needs it holds it by name; these are the things that stand still.
const pause=createPause({onChange:(on,reasons)=>runtimeLog.record('pause',{phase:on?'on':'off',code:reasons.join('+')||'none'}),onError:(name,what,error)=>failureLog.record('pause','PART_FAILED',{error,stage:`${name}.${what}`})});
{
  let lesson=false;
  pause.register('lesson',{pause(){lesson=Boolean(state.playing);if(lesson)dispatch({type:'pause',by:'pause'});},resume(){if(lesson)dispatch({type:'play'});lesson=false;}});
  pause.register('levels',{pause:()=>levels?.pause(),resume:()=>levels?.resume()}); // a show and its music, a dance show's end
  // Her voice is left out of 'hearing' (devices/mic/rules.js, rule 3): while the person talks everything stops, and she answers.
  pause.register('voice',{pause:()=>voicePanel?.hush(),resume:()=>voicePanel?.unhush()},{except:['hearing']}); // she stops talking; nothing new is said
  pause.register('sound',{pause:()=>soundOut.pause(),resume:()=>soundOut.resume()}); // the cheer music
  // Walking, turning and dancing stand still in the frame loop (animate: no time passes for them while paused).
}
// 聲音輸出 (devices/sound-out): the shows' music, the cheer music, her voice. iPhone: the first tap starts them.
// 麥克風 (devices/mic): the recogniser the browser or the app gives.
const mic=createMic({window});
const soundOut=createSoundOut({window,onRuntime:(type,data)=>runtimeLog.record(type,data)}),sound=soundOut.music; window.__yoga2Sound=()=>sound.last; window.__yoga2SoundContext=()=>sound.context;window.__yoga2SoundPause=()=>sound.pauseLikePhone();
window.yogaAppStarted = true;
const $ = (id) => el(document, id);
const state = { ...createPlayback(), ready: false, powerSaving: false };
const activityLog=createActivityLog({getState:()=>state});
trackActivityControls({doc:document,log:activityLog});
const recordActivity=(type,data)=>{runtimeLog.record(type,data);activityLog.record(type,data);if(type==='camera'||type==='camera-fps'||type==='ai-context')memoryLog.mark(type==='camera'&&data?.phase==='error'?'error':'boundary',{module:type.startsWith('camera')?'camera':'ai',phase:data?.phase,code:type==='camera'&&data?.phase==='error'?'CAMERA_PIPELINE_ERROR':undefined});};
let activeLesson = -1;
let posePanel,taskPanel,renderCompletion,hintDisplay;
const taskLog=new TaskPerformance({active:!document.hidden});
let voicePanel,defaultMedia;
let coachStage,coachEnvelope,autoFraming,autoInsets;
let coachSkeleton,coachSkeletonSource;
let lights, playMode, levels, coachRest, coachModel, lastPlay = 0, turn = 0;
let cameraGestures=null,soundWish=null;
// iPhone/iPad web page (not an app): the AI and the 3D share about 1.5 GB (issue 372).
const IOS_WEB=!window.__yoga2App&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1));
let contextLostTimer=null;
// iPhone web: building the town while the AI loads got the page killed (issue 377: AI loading at 05:09:28,
// the map at 05:09:32, the page gone by 05:09:36; the AI then stayed off as a killed load). Entering the
// town stops a load still under way; back in the hall it starts again.
let aiHeldForTown=false;
function aiAroundTown(on){
  if(!IOS_WEB||!voicePanel)return;
  if(on&&voicePanel.contextState.status==='loading'){aiHeldForTown=true;voicePanel.stopAI();runtimeLog.record('ai-held',{reason:'town'});}
  else if(!on&&aiHeldForTown){aiHeldForTown=false;runtimeLog.record('ai-held',{reason:'hall'});voicePanel.startAI();}
}
let renderer, picture /* 顯示 (devices/display/picture.js): drawing a frame, its size, the canvas */, gpuBytes, camera, scene, controls, stageCamera /* 場景鏡頭 (devices/stage-camera): every write to the camera goes through it */, pose, lastFrame = 0, lastRender = 0,sceneTask=null,scenePhase='scheduler',sceneErrorInfo=null;
const performancePreference=performancePreferences();
const adaptive=new DualWorkload({onChange:d=>{runtimeLog.record('workload',{phase:'factor-change',code:`cpu-${d.cpuFactor}-gpu-${d.gpuFactor}`});posePanel?.updatePolicy();applyRenderQuality();updatePerformanceStatus();}});
// The automatic load control may slow the 3D, but not below 15 FPS (or the person's own lower setting):
// on a Pixel 4 it went to 5–8 FPS after the AI ran, though the phone draws 60 FPS when the AI is idle.
function effectiveRenderFPS(p){return Math.max(Math.min(15,p.renderFPS),p.renderFPS*Math.min(adaptive.cpuFactor,adaptive.gpuFactor));}
function renderProfile(){const p=performancePreference.value;return scheduler.profile({renderFPS:effectiveRenderFPS(p),renderCap:60,powerSaving:state.powerSaving});}
// The longest side the 3D is ever drawn at on this screen (the pixel ratio's cap, before the adaptive scale lowers it): her pictures are cut to fit it (texture-budget.js, issue 585).
// 顯示卡的帳 (devices/gpu): who holds how much; for now a record (the debug bundle), not yet a gate.
const gpuLedger=createLedger({onChange:e=>runtimeLog.record('gpu-ledger',{phase:e.fits?'fits':'over',code:`${e.who}:${Math.round(e.bytes/1e6)}:${Math.round(e.used/1e6)}`})});window.__yoga2Gpu=()=>({used:gpuLedger.used,holders:gpuLedger.holders});
const coachTextureLimit=()=>textureLimit(Math.max(window.innerWidth||0,window.innerHeight||0)*Math.min(window.devicePixelRatio||1,IOS_WEB?1.25:1.75));
function applyRenderQuality(){if(renderer)picture.setPixelRatio(Math.min(window.devicePixelRatio||1,state.powerSaving?1:IOS_WEB?1.25:1.75)*adaptive.caps.pixelScale);} // iPhone web: fewer pixels leave the AI room (issue 372)
function updatePerformanceStatus(){const p=performancePreference.value;$('workload-status').textContent=`CPU factor ${adaptive.cpuFactor.toFixed(2)} · GPU factor ${adaptive.gpuFactor.toFixed(2)} · 3D 上限 ${effectiveRenderFPS(p)} FPS · AI 等待 ${p.responseSeconds} 秒`;}
const scheduler=new WorkloadScheduler({onEvent:e=>{if(e.kind!=='vision-frame')runtimeLog.record('scheduler',{phase:e.phase,source:e.kind});if(e.phase==='start'&&e.startedAt>e.queuedAt)taskLog.record(e.kind.startsWith('ai-')?'ai.wait':'vision.wait',e.queuedAt,e.startedAt);if(e.phase==='finish')taskLog.record(['ai-inference','ai-guidance'].includes(e.kind)?'ai.wall':e.kind==='ai-load'?'ai.load':e.kind==='vision-frame'?'vision.wall':'load.wall',e.startedAt,e.atMs);}});
scheduler.setHidden(document.hidden);adaptive.setHidden(document.hidden);
const memoryLog=setupMemoryDiagnostics({collect:()=>({taskPerformance:{...taskLog.memoryStatus,gpuCompletion:gpuCompletionState()},scheduler:{...scheduler.diagnostics,preferences:performancePreference.value,adaptive:adaptive.diagnostics},ai:voicePanel?.memoryStatus||null,webgl:webglMemory(renderer,scene),gpuBytes:gpuBytes?.snapshot(),camera:posePanel?.memoryStatus||null}),requestWorker:()=>voicePanel?.requestMemory()});
function gpuCompletionState(){return {render:renderCompletion?.diagnostics||{status:'initializing'},llm:voicePanel?.memoryStatus?.gpuCompletion||{status:'initializing'}};}
// Only the coach is shown; the camera judges the person's pose without drawing them.
function currentLayout(){return practiceLayout({aspect:camera.aspect,fov:camera.fov});}
// How many lessons the course in use has, in words (兩個, 三個, …; a pack may have more than ten).
const countWord = () => LESSONS.length === 2 ? '兩' : '一二三四五六七八九十'[LESSONS.length - 1] || String(LESSONS.length);
const lessonButtons = [];
// The coach leads on her own (issue 210: 「學員選完課程，就開始，不應該還被'繼續' 卡住」): a chosen
// lesson or course starts at once.
function startLesson(index) { dispatch({ type: 'seek', time: lessonStart(index) }); dispatch({ type: 'play' }); }
// The course's title, lesson list and length; again when a level of 娛樂模式 swaps its lessons in.
function renderCourse(){
lessonButtons.length = 0; $('lesson-list').replaceChildren(); activeLesson = -1;
// Course picker: each course is its own page address, so a switch reloads cleanly.
$('course-title').textContent = `${COURSE.name}的${countWord()}個動作`;
$('course-length').textContent = `1× 約 ${Math.floor(COURSE_DURATION / 60) ? `${Math.floor(COURSE_DURATION / 60)} 分 ` : ''}${COURSE_DURATION % 60} 秒`;
// One link per course in src/courses/; each course is its own page address.
$('course-picker').replaceChildren(...COURSES.map((course) => {
  const link = document.createElement('a'); link.href = `?course=${encodeURIComponent(course.id)}`; link.textContent = course.name;
  if (course.id === COURSE.id) link.setAttribute('aria-current', 'page');
  return link;
}));
for (const [index, lesson] of LESSONS.entries()) {
  const button = document.createElement('button');
  button.type = 'button'; button.disabled = true; button.dataset.lessonIndex=String(index);
  button.innerHTML = `<span class="lesson-number">${index + 1}</span><span class="lesson-item-name">${lesson.name}</span><span class="lesson-length">${formatTime(lesson.duration)}</span>`;
  button.setAttribute('aria-label', `選擇${lesson.name}`);
  button.addEventListener('click', () => startLesson(index));
  button.disabled = !state.ready;
  $('lesson-list').appendChild(button); lessonButtons.push(button);
}
$('seek').max = COURSE_DURATION;
$('course-total').textContent = formatTime(COURSE_DURATION);
renderStageCourse();
}
// 右下角的「課程」(the person, 2026-12-12: 「右下角改成課程，課程的按鈕會展開課堂，選擇。所以可以語音也可以觸控」):
// the button opens every course with its lessons. A lesson of this course jumps there; a lesson of
// another course opens that course's page at that lesson (?course=…&lesson=…), as 換到… does by voice.
function renderStageCourse(){
  const panel = $('stage-course-panel'), inCourses = COURSES.some(c => c.id === COURSE.id);
  const groups = (inCourses ? COURSES : [COURSE]).map((course) => {
    const here = course.id === COURSE.id, lessons = here ? LESSONS : course.lessons.map(id => ALL_LESSONS[id]).filter(Boolean);
    const group = document.createElement('details'); group.open = here; if (here) group.dataset.current = '';
    const title = document.createElement('summary'); title.textContent = course.name; group.appendChild(title);
    lessons.forEach((lesson, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.course = course.id; button.dataset.lessonIndex = String(index);
      button.innerHTML = `<span class="lesson-number">${index + 1}</span><span class="lesson-item-name">${lesson.name}</span><span class="lesson-length">${formatTime(lesson.duration)}</span>`;
      button.addEventListener('click', () => {
        if (!here) { location.href = `?course=${encodeURIComponent(course.id)}&lesson=${index + 1}`; return; }
        if (!state.ready) return;
        startLesson(index); showStageCourse(false);
      });
      group.appendChild(button);
    });
    return group;
  });
  panel.replaceChildren(...groups);
}
function showStageCourse(open){ $('stage-course-panel').hidden = !open; $('stage-course').setAttribute('aria-expanded', String(open)); }
$('stage-course').addEventListener('click', () => showStageCourse($('stage-course-panel').hidden));
onDocument(document, 'pointerdown', (event) => { if (!$('stage-course-panel').hidden && !event.target.closest?.('.stage-course')) showStageCourse(false); });
onDocument(document, 'keydown', (event) => { if (event.key === 'Escape' && !$('stage-course-panel').hidden) showStageCourse(false); });
renderCourse();
// The last course actions, with who did them (the full test prints them when a lesson does not end).
const courseActions=[];window.__yoga2CourseActions=()=>courseActions.slice();
function dispatch(action) {
  Object.assign(state, reducePlayback(state, action));
  // Who stopped it (issue 420): the action's own source, and whether the page was in the background.
  if(action.type!=='tick'){courseActions.push({at:Math.round(performance.now()),type:action.type,by:action.by||null,playing:state.playing,hidden:document.hidden||undefined,...(window.__yoga2Probe?{stack:new Error().stack.split('\n').slice(2,9).map(l=>l.trim().replace(/https?:\/\/[^/]+\//,'')).join(' | ')}:{})});if(courseActions.length>30)courseActions.shift();}
  if(action.type!=='tick')recordActivity('course',{phase:action.type,lesson:courseFrame(state.time).lesson.id,...(action.by?{by:action.by}:{}),...(document.hidden?{hidden:true}:{})});
  if(action.type==='speed')all(document, '[data-speed]').forEach((button)=>button.setAttribute('aria-pressed',Number(button.dataset.speed)===state.speed));
  if (state.ready) { syncPlayback(); syncTime(); }
  voicePanel?.playbackChanged(action);
}

let framePending = false;

function showError(title, detail, code='not-ready') {
  renderCompletion?.stop();scheduler.block('scene-error');posePanel?.stop();voicePanel?.stopAI();runtimeLog.record('scene-error',{code});memoryLog.mark('error',{module:'scene',code});
  voicePanel?.silence();
  coachSkeleton?.dispose();coachSkeleton=null;
  state.playing = false;
  state.ready = false;
  $('loading').hidden = false;
  $('loading-title').textContent = title;
  $('loading-detail').textContent = detail;
  one(document, '.spinner').hidden = true;
  $('retry').hidden = false;
  $('playback-status').textContent = '尚未就緒';
  for (const id of ['play', 'restart', 'seek', 'stage-play']) $(id).disabled = true;
  lessonButtons.forEach((button) => { button.disabled = true; });
}
$('retry').addEventListener('click', () => location.reload());

function syncPlayback() {
  $('stage-play').textContent=state.playing?'暫停':state.time>=COURSE_DURATION?'再練一次':state.time>0?'繼續':'開始帶練';
  $('play-icon').textContent = state.playing ? 'Ⅱ' : '▶';
  $('play-label').textContent = state.playing ? '暫停課程' : state.time >= COURSE_DURATION ? '再練一次' : state.time > 0 ? '繼續課程' : '開始帶練';
  $('playback-status').textContent = state.playing ? '帶練中' : state.time >= COURSE_DURATION ? '課程完成' : state.time > 0 ? '已暫停' : '準備就緒';
}
function syncTime() {
  const frame = courseFrame(state.time);
  activityLog.course(frame);
  const stageText=`${frame.lesson.name} · ${formatTime(COURSE_DURATION-state.time)}`;
  if($('stage-lesson').textContent!==stageText)$('stage-lesson').textContent=stageText;
  $('seek').value = state.time;
  $('elapsed').textContent = formatTime(Math.floor(state.time));
  $('course-remaining').textContent = formatTime(COURSE_DURATION - state.time);
  $('movement-remaining').textContent = formatTime(frame.remaining);
  $('lesson-count').textContent = `${frame.index + 1} / ${LESSONS.length}`;
  if (activeLesson !== frame.index) {
    activeLesson = frame.index;
    $('lesson-title').textContent = frame.lesson.name;
    $('lesson-english').textContent = frame.lesson.english;
    $('lesson-description').textContent = frame.lesson.description;
    $('lesson-duration').textContent = `${frame.lesson.duration} 秒`;
  }
  lessonButtons.forEach((button, index) => {
    if (index === frame.index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    button.classList.toggle('done', index < frame.index || frame.complete);
  });
  const initial = state.time === 0 && !state.playing;
  $('phase-label').textContent = frame.complete ? '今天的練習完成了' : initial ? '站立準備' : frame.label;
  $('phase-cue').textContent = frame.complete ? `${countWord()}個動作已完成，教練回到站姿。可以重播再看一次。` : initial ? `教練已正面站好，按開始進入${countWord()}個動作的帶練。` : frame.cue;
  $('next-lesson').textContent = frame.complete ? `完成 · ${LESSONS.length} / ${LESSONS.length}` : frame.index < LESSONS.length - 1 ? `下一個：${LESSONS[frame.index + 1].name}` : '最後一個動作，慢慢收回。';
  posePanel?.contextChanged();hintDisplay?.refresh();
}
$('auto-frame')?.addEventListener('change',()=>{if(!$('auto-frame').checked)camera?.clearViewOffset();autoInsets?.refresh();autoFraming?.reset();});
$('stage-play').addEventListener('click',()=>{if(state.ready)dispatch({type:'toggle',by:'stage-button'});});
$('play').addEventListener('click', () => { if (state.ready) dispatch({ type: 'toggle', by: 'button' }); });
$('restart').addEventListener('click', () => { if (state.ready) dispatch({ type: 'restart' }); });
$('seek').addEventListener('input', (event) => { if (state.ready) dispatch({ type: 'seek', time: Number(event.target.value) }); });
for (const button of all(document, '[data-speed]')) {
  button.addEventListener('click', () => {
    dispatch({ type: 'speed', speed: Number(button.dataset.speed) });
    all(document, '[data-speed]').forEach((b) => b.setAttribute('aria-pressed', b === button));
  });
}
function setView(view) {
  if (!camera || !controls) return;
  const distance = camera.position.distanceTo(controls.target);
  const angles = { front: 0, side: Math.PI / 2, back: Math.PI };
  const angle = angles[view];
  stageCamera.setPosition(Math.sin(angle) * distance, currentLayout().targetY, Math.cos(angle) * distance);
  stageCamera.setTarget(0, currentLayout().targetY, 0);
  stageCamera.update();
  all(document, '[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
}
all(document, '[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
$('reset-view').addEventListener('click', () => { resize(true); setView('front'); });
// 相機遠近 changed (issue 222): the practice view at the new distance (auto-framing reads it every
// frame), and in the town or a show the program's shot again.
document.addEventListener('yoga2-camera-zoom', () => { if (playMode?.active()) playMode.rezoom?.(); else if (!$('auto-frame')?.checked) resize(true); });
$('quality').addEventListener('click', () => {
  state.powerSaving = !state.powerSaving;
  $('quality').setAttribute('aria-pressed', state.powerSaving);
  $('quality').textContent = state.powerSaving ? '省電模式：開' : '省電模式';
  if (renderer) applyRenderQuality();
  resize();
});


function resize(resetCamera = false) {
  if (!renderer) return;
  const { width, height } = $('viewport').getBoundingClientRect();
  if (!width || !height) return;
  picture.setSize(width, height, false);
  stageCamera.aspect = width / height;
  // Frame raised hands as well as the full body, including on narrow phones. Not in the town or a
  // level: the iPhone resizes the page as its address bar comes and goes, and this reset dropped the
  // camera to the practice view at the mat while she walked (the person, 2026-12-12: 「走路畫面很破」).
  if ((resetCamera || !state.ready) && !playMode?.active()) {
    const distance=currentLayout().distance*cameraZoom(); // 相機遠近 (issue 222)
    stageCamera.setPosition(0, currentLayout().targetY, distance);
    stageCamera.setTarget(0, currentLayout().targetY, 0);
    stageCamera.limits.minDistance = distance * 0.7;
    stageCamera.limits.maxDistance = distance * 1.65;
  }
  stageCamera.project(); stageCamera.update();autoInsets?.refresh();autoFraming?.reset();
}

async function init() {
  scenePhase='webgl-context';sceneErrorInfo=null;runtimeLog.record('scene-start',{phase:scenePhase});
  memoryLog.mark('model-load-before',{module:'webgl'});
  ({ renderer, scene, coachStage, camera, controls, lights, gpuBytes } = createPracticeScene({ lowPower: Boolean(state.powerSaving), onUserOrbit: () => all(document, '[data-view]').forEach((b) => b.setAttribute('aria-pressed', 'false')) }));
  picture = createPicture(renderer);
  stageCamera = createStageCamera({ camera, controls });
  renderCompletion=trackWebGLCompletion(renderer.getContext(),{onComplete:s=>{adaptive.recordGPU(s);taskLog.record('render.gpu',s.startMs,s.completedMs,{submittedMs:s.submittedMs,source:s.source});}});
  scenePhase='scene-setup';
  applyRenderQuality();
  playMode = setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera, lights, cheer: soundOut.cheer, lowPower: Boolean(state.powerSaving), onRuntime: (type, data) => runtimeLog.record(type, data),
    // Back in the hall from the town (「回到瑜伽館，繼續練習」) the lesson goes on by itself.
    // A new scene: the person's adjustment goes back to zero (issue 305: 「人的調整換場景時就歸零」).
    onChange: on => { aiAroundTown(on); cameraGestures?.reset(); autoFraming?.reset(); if (on && state.playing) dispatch({ type: 'pause', by: 'play-mode' }); const own = levels ? levels.playModeChanged(on) : true; if (!on) setView('front'); /* after the room's angle limits are back (issue 457) */ if (!on && own) dispatch({ type: 'play' }); } });
  window.__yoga2Tools = playMode.api; window.__yoga2PlayTimeline = () => playMode.timeline;
  if (soundWish && !soundWish.value) playMode.cheer.setMuted(true); // the sound wish is off (issue 219)
  // 娛樂模式的關卡: a level teaches its own lessons through the same course engine.
  levels = setupLevels({ document, scene, renderer, picture, sound, stageCamera, voice: { /* rule 1 (devices/mic/rules.js): the microphone stays on through a show; only her lesson talk stops for it */ pause: () => { voicePanel?.quiet(); return true; }, resume: () => { voicePanel?.unquiet(); } }, quality: () => (state.powerSaving ? 'low' : 'normal'), camera, controls, getCoach: () => (coachModel ? { model: coachModel, stage: coachStage, rest: coachRest } : null), playMode, getScores: () => posePanel?.latestScores, onRuntime: (type, data) => runtimeLog.record(type, data), say: text => voicePanel?.say(text), sayInTurn: text => voicePanel?.sayInTurn(text), speaking: () => Boolean(voicePanel?.speaking),
    course: {
      use: c => { dispatch({ type: 'pause', by: 'level-course' }); useCourse(c); renderCourse(); dispatch({ type: 'seek', time: 0, pause: true }); setView('front'); },
      leave: () => { dispatch({ type: 'pause', by: 'level-leave' }); useCourse(null); renderCourse(); dispatch({ type: 'seek', time: 0, pause: true }); },
      start: () => dispatch({ type: 'restart' }),
      resume: () => dispatch({ type: 'play' }),
      playing: () => state.playing,
      complete: () => state.time >= COURSE_DURATION && !state.playing,
    } });
  window.__yoga2Levels = levels;
  playMode.setLevelTool(step => levels.command(step));
  onStageTap(picture.canvas, (x, y) => levels?.tap(x, y));
  $('viewport').appendChild(picture.canvas);
  // 顯示卡 (devices/gpu): the system took the 3D away, and gave it back.
  onContext(picture.canvas, {
    lost: () => {
    runtimeLog.record('webgl-context-lost',voicePanel?.contextState);failureLog.record('webgl','CONTEXT_LOST',{stage:scenePhase,context:{ai:voicePanel?.contextState||null,playing:state.playing}});memoryLog.mark('error',{module:'webgl',code:'context-lost'});
    // iPhone takes the 3D's memory back for a moment while the AI runs (issue 372: three losses in 45 s, each
    // one stopped the AI and asked for a reload). The browser usually gives it back: wait for that with
    // the AI still on; only a 3D that stays lost asks for a reload.
    clearTimeout(contextLostTimer);$('loading').hidden=false;$('loading-title').textContent='3D 畫面正在恢復';$('loading-detail').textContent='手機暫時收回顯示記憶體，馬上恢復。';one(document, '.spinner').hidden=false;
    contextLostTimer=setTimeout(()=>showError('3D 畫面已暫停', '裝置暫時無法繼續顯示 3D。請重新載入後再試。'),10000);
    },
    restored: () => {
    clearTimeout(contextLostTimer);contextLostTimer=null;runtimeLog.record('webgl-context-restored');
    if(state.ready)$('loading').hidden=true;resize(true);
    // Her pictures again (issue 533: on the iPhone she came back black).
    if(coachModel)refreshCoachTextures(coachModel,coachModelUrl,{textureLimit:coachTextureLimit()}).then(count=>runtimeLog.record('webgl-coach-textures',{count})).catch(error=>{runtimeLog.record('webgl-coach-textures',{error:String(error?.message||error)});failureLog.record('webgl','COACH_TEXTURES',{stage:scenePhase,error});});
    },
  });
  resize(true);
  new ResizeObserver(() => resize(true)).observe($('viewport'));
  animate(0);

  const started = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    scenePhase='model-download';
    // 換教練: a GLB saved in this browser replaces Luna; if it cannot load, Luna it is.
    let model = null, coachName = null;
    try { const saved = await loadSavedCoach(); if (saved) { model = saved.model; coachName = saved.name; } }
    catch (error) { runtimeLog.record('coach-glb-error', { message: String(error?.message || error).slice(0, 120) }); failureLog.record('scene', 'COACH_GLB_ERROR', { stage: 'saved-coach', error }); }
    setupCoachPanel({ document, current: coachName });
    if (!model) {
      model = await loadCoachModel(coachModelUrl, { signal: controller.signal, textureLimit: coachTextureLimit(), onTextures: r => (window.__yoga2CoachTextures = () => ({ ...r }) /* checks, issue 585 */, gpuLedger.reserve('coach', r.bytesAfter), runtimeLog.record('coach-textures', { phase: r.cut ? 'cut' : 'kept', code: `${r.limit}:${r.cut}:${Math.round(r.bytesBefore / 1e6)}:${Math.round(r.bytesAfter / 1e6)}` })), onDownloaded: () => { $('loading-detail').textContent = '角色已下載，正在準備材質與骨架。'; scenePhase = 'model-decode'; } });
    } else prepareCoachMeshes(model);
    // iOS 27 compiles her shader about ten times slower than iOS 17 (16-19 s on the simulator).
    // Compiled in one blocking call, Safari gives up and drops the 3D ("3D 畫面已暫停"); the
    // iPhone sat on 「正在準備你的練習空間」. Compile it in the background first
    // (KHR_parallel_shader_compile), with the stage's lights, and only then add her.
    scenePhase='shader-compile';
    if (renderer.compileAsync) await picture.compileAsync(model, camera, scene).catch(error => { runtimeLog.record('shader-compile-async', { message: String(error?.message || error).slice(0, 120) }); failureLog.record('scene', 'SHADER_COMPILE_ASYNC', { stage: 'shader-compile', error }); });
    coachStage.add(model);
    coachRest = captureRest(model); coachModel = model; // the show rig calibrates from the loaded pose (show-rig.js)
    pose = prepareStandingCoach(model);coachEnvelope=createAvatarEnvelope(model);memoryLog.mark('model-load-after',{module:'webgl'});
    coachSkeletonSource=createAvatarCameraPointSource(model,coachStage);
    window.__yoga2CoachLook=()=>{const out=[];coachModel?.traverse(o=>{for(const m of [o.material].flat())if(m)out.push({name:m.name,look:m.userData.coachLook?(m.userData.coachLookUsed?.baked?'baked':'studio'):'',fog:m.fog,normalMap:Boolean(m.normalMap)});});return out;}; // issue 454: her look in every scene
    window.__yoga2CoachSkeleton=()=>coachSkeletonSource?{...coachSkeletonSource(),arms:coachSkeletonSource.armJoints()}:null; // full test (issue 285)
    voicePanel?.attachModel(model);
    state.time = 0; state.playing = false;
    setView('front');
    scenePhase='shader-compile';
    picture.compile(scene, camera);
    autoInsets?.dispose();autoInsets=observeStageInsets({document,viewport:$('viewport')});
    cameraGestures?.dispose();cameraGestures=setupCameraGestures(picture.canvas,{enabled:()=>Boolean($('auto-frame')?.checked&&!playMode?.active()&&!$('practice-settings')?.open),onReset:()=>{setView('front');autoFraming?.reset();runtimeLog.record('camera-reset',{place:'hall',reason:'double-tap'});},onGesture:()=>runtimeLog.record('camera-person',{place:'hall',...autoFraming?.diagnostics.camera,zoom:cameraGestures?.zoom})});
    autoFraming=createAutoFraming({fill:.97,getZoom:()=>Math.max(.5,cameraZoom()*(cameraGestures?.zoom||1)) /* up to twice as close as her whole body; it was never closer (issue 341) until 2026-12-14: 「都可以再zoom in 一點，之前是怕圖不漂亮」 */,camera,controls,getPoints:()=>coachEnvelope?.update().points||[],getSize:()=>autoInsets.size,getInsets:()=>autoInsets.value});
    scenePhase='ready';runtimeLog.record('scene-ready');
    state.ready = true;
    $('loading').hidden = true;
    for (const id of ['play', 'restart', 'seek', 'stage-play']) $(id).disabled = false;
    lessonButtons.forEach((button) => { button.disabled = false; });
    // A course or lesson chosen on another page (its own address): it starts as soon as she is ready.
    { const q = new URLSearchParams(location.search), n = Number(q.get('lesson'));
      if (Number.isInteger(n) && n >= 1 && n <= LESSONS.length) startLesson(n - 1); else if (q.has('course')) dispatch({ type: 'play' }); }
    syncPlayback(); syncTime();
    console.info(`Yoga2: model ready in ${((performance.now() - started) / 1000).toFixed(2)}s`);
  } finally { clearTimeout(timeout); }
}
function animate(now) {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame((time) => { framePending = false; animate(time); });
  if (document.hidden) { lastFrame = now; return; }
  const delta = lastFrame ? Math.max(0, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  if (state.ready && state.playing && !playMode?.active()) {
    dispatch({ type: 'tick', delta });
    // A finished session: into 娛樂模式 with a short dance (can be turned off in the ⋯ menu).
    if (state.time >= COURSE_DURATION && !state.playing && $('play-after-course')?.checked && playMode && !levels?.inLevel()) {
      playMode.setMode(true); playMode.run([{ name: 'dance', arguments: { style: 'homerun', seconds: 10 } }]);
      runtimeLog.record('play-mode', { phase: 'after-course' });
      voicePanel?.sayAfter('這一節做完了，辛苦了！我們來跳個舞。接下來可以叫我走路、轉身、跳舞，或說「回瑜伽館」。');   // after 「完成了，放鬆肩膀，休息一下」
    }
  }
  const interval = 1000 / renderProfile().renderFPS;
  if (now - lastRender < interval) return;

  lastRender = now-(now-lastRender)%interval;
  const cpuStarted=performance.now();
  if (levels?.drivesCoach()) {
    // A level's show (show-rig.js): the show poses the coach and moves the camera.
    lastPlay = 0; levels.frame();
  } else if (pose && playMode?.active()) {
    // 娛樂模式: the coach's own walk / turn / jump / dance pose (play-motion.js) instead of the course.
    const dt = lastPlay && !pause.paused ? Math.min(.25, (now - lastPlay) / 1000) : 0; lastPlay = now; // paused: she stands still mid-step
    pose(0, 'reach', playMode.update(dt));
  } else if (pose) {
    lastPlay = 0;
    const frame = courseFrame(state.time);
  activityLog.course(frame);
    // The coach turns to her side for folds, squats and front-back lunges (course.js coachTurn);
    // set before posing, since the pose reads her stage's facing.
    turn = coachTurn(motionAt(frame.lesson.id, frame.localTime));
    if (coachStage && !playMode?.active()) coachStage.rotation.y = turn;
    pose(frame.localTime, frame.lesson.id);
  }
  levels?.update();
  // Who has the camera, decided here and nowhere else (issue 579: the show and the menu each put back what they had
  // found, and together left it off for good): the person, unless a show runs or everything is paused.
  const mine = !pause.paused && !levels?.drivesCoach();
  stageCamera.personCanMove = mine;
  stageCamera.update();
  if (!pause.isPaused('voice')) voicePanel?.update(now);
  const sceneStart=performance.now();
  if(coachStage&&state.ready&&!playMode?.active()){coachStage.position.set(0,0,0);coachStage.rotation.y=levels?.drivesCoach()?0:turn;}
  if(state.ready&&coachSkeletonSource&&$('coach-skeleton-toggle').checked){
    coachSkeleton ||= createSkeletonLayer({parent:coachStage,color:0xb25813,name:'Yoga2CoachSkeleton'});
    coachSkeleton.update(coachSkeletonSource());
  }
  const fitStarted=performance.now();
  if(state.ready&&$('auto-frame')?.checked&&!playMode?.active()){stageCamera.limits.enableZoom=false;stageCamera.limits.enablePan=false;stageCamera.limits.minDistance=.05;stageCamera.limits.maxDistance=100;autoFraming?.update(now);}else{stageCamera.limits.enableZoom=true;stageCamera.limits.enablePan=!playMode?.active();}
  taskLog.record('framing.cpu',fitStarted,performance.now());
  const submitAt=performance.now();
  try{picture.draw(scene,camera);}finally{const ended=performance.now();taskLog.record('render.cpu',cpuStarted,sceneStart);taskLog.record('render.submit',submitAt,ended);adaptive.recordCPU(ended-cpuStarted);}
  renderCompletion?.capture(submitAt,performance.now());taskLog.point('render.frame');
}
document.addEventListener('visibilitychange', () => {
  if(document.hidden)renderCompletion?.suspend();taskLog.setActive(!document.hidden);scheduler.setHidden(document.hidden);adaptive.setHidden(document.hidden);if(!document.hidden)startScene();
  lastFrame = 0;
  if (document.hidden && state.playing) dispatch({ type: 'pause', by: 'hidden' });
});
$('coach-skeleton-toggle').addEventListener('change',()=>{if(!$('coach-skeleton-toggle').checked){coachSkeleton?.dispose();coachSkeleton=null;}});
setupPackPanel();
const fullscreenTools=setupFullscreenTools({document});
const fullscreen=setupFullscreen({document,window,startActive:true,only:true,native:!window.__yoga2App,nativeOnFirstTap:!window.__yoga2App,onChange:active=>{fullscreenTools.setActive(active);resize(true);}});
posePanel = setupPosePanel({scheduler,onFailure:(module,code,data)=>failureLog.record(module,code,data),onHintChange:()=>{hintDisplay?.refresh();voicePanel?.refreshHints?.();},onEvaluationTiming:(start,end)=>taskLog.record('evaluation.cpu',start,end),getCaps:()=>adaptive.caps,onSourceFrame:()=>taskLog.point('camera.frame'),onTiming:d=>{if(d.durationMs>1000)adaptive.pressure('cpu','vision-latency');adaptive.recordCPU(Math.max(0,Number(d.timings?.poseMs)||0));if(d.accepted)taskLog.point('vision.frame');let end=performance.now();for(const [key,kind] of [['maskMs','mask.cpu'],['portraitMs','portrait.cpu'],['poseMs','pose.cpu'],['copyMs','copy.cpu']]){const ms=d.timings[key];if(Number.isFinite(ms)&&ms>=0){taskLog.record(kind,end-ms,end);end-=ms;}}},onObservation:(data,observation,stable)=>activityLog.pose(data,observation,stable),onRuntime:recordActivity,  onMediaState:()=>defaultMedia?.refresh(), getFrame: () => courseFrame(state.time), isPlaying: () => state.playing, isPowerSaving: () => state.powerSaving });
// The apps' self-tests read the camera and pose state from here (nothing is sent anywhere).
window.__yoga2Camera = () => posePanel.diagnostics;
window.__yoga2Gestures = () => cameraGestures?.zoom ?? null; window.__yoga2Framing = () => autoFraming?.diagnostics ?? null; // full test (issue 241)
hintDisplay=setupHintDisplay({document,getInterval:()=>adaptive.caps.hintMs,getHint:()=>posePanel.displayHint,getFrame:()=>courseFrame(state.time),isPlaying:()=>state.playing,isCameraActive:()=>posePanel.active,onEvent:(type,data)=>runtimeLog.record(type,data)});
function getCoachContext(){
  const now=performance.now(),frame=courseFrame(state.time);
  if(state.ready&&pose&&!levels?.drivesCoach())pose(frame.localTime,frame.lesson.id);
  coachStage?.updateWorldMatrix(true,true);
  return {capturedAtMs:now,human:posePanel?.aiContext,coach:coachContext(state.ready&&coachSkeletonSource?coachSkeletonSource():null,{now,names:HUMAN_JOINT_ORDER,lesson:frame.lesson.id,time:state.time,ready:state.ready})};
}
voicePanel = setupVoicePanel({hearing:createHearing({hold:r=>pause.hold(r),release:r=>pause.release(r)}),mic,speech:soundOut.speech,mouthOpen:()=>Boolean(posePanel?.mouthTalking?.()),soundWanted:()=>soundWish?.value!==false,failureLog,play:{setMode:on=>playMode?playMode.setMode(on):'3D 還在準備，好了再試一次。',active:()=>Boolean(playMode?.active()),run:(steps,said)=>playMode?.run(steps,{afterSpeech:true,said})??null,speech:on=>playMode?.speech(on),level:step=>levels?.command(step)??null,levels:()=>levels?.state.levels||[],inLevel:()=>Boolean(levels&&levels.state.phase!=='map')},getBudget:()=>({...adaptive.caps,optionalLLM:adaptive.caps.optionalLLM&&!(renderCompletion?.diagnostics.pending>=2)}),getHint:()=>posePanel?.displayHint,publishHint:(hint,token)=>posePanel?.publishHint(hint,token),scheduler,onGPUCompletion:event=>{if(event?.clock!=='epoch-ms')return;for(const s of (event.samples||[]).slice(0,64)){const start=s.startMs-performance.timeOrigin,end=s.completedMs-performance.timeOrigin,submitted=s.submittedMs-performance.timeOrigin;adaptive.recordGPU({submittedMs:submitted,completedMs:end});taskLog.record('ai.gpu',start,end,{submittedMs:submitted,source:'webgpu-queue'});}},responseDeadlineMs:performancePreference.value.responseSeconds*1000,onMemoryEvent:({phase,code})=>{if(['LLM_RESPONSE_DEADLINE','GPU_MEMORY_ERROR','GPU_DEVICE_LOST'].includes(code))adaptive.pressure('gpu',code);memoryLog.mark(phase==='error'?'error':'boundary',{module:'ai',phase,code});},getContext:getCoachContext, onMediaState:()=>defaultMedia?.refresh(),onRuntime:recordActivity, getState: () => state, dispatch, getPose: () => posePanel?.summary });
// The same bundle as 回報問題, for the Android tester to pull after each run (issue 338: 「測試的過程有相關的log，要抓回來分析」).
const reportCapture=(id,options)=>captureReport({id,...options,memory:()=>{memoryLog.mark('boundary',{module:'report',phase:'capture-ready'});return memoryLog.diagnostics;},stage:one(document, '.studio'),render:()=>{if(renderer&&scene&&camera){picture.draw(scene,camera);return picture.canvas;}return null;},screenshot:html2canvas,diagnostics:()=>({failures:failureLog.diagnostics,soundOutput:{...(soundWish?.diagnostics||{}),showMusicBlocked:sound.blocked,unlocked:sound.unlocked,speaking:soundOut.speech.speaking,muted:soundOut.muted},play:{state:playMode?.active()?playMode.state:null,timeline:playMode?.timeline||[]},sceneStartup:{phase:scenePhase,error:sceneErrorInfo},taskPerformance:{...taskLog.exportTimeline(),gpuCompletion:gpuCompletionState()},scheduler:{...scheduler.diagnostics,preferences:performancePreference.value,adaptive:adaptive.diagnostics},runtime:runtimeLog.diagnostics,activity:activityLog.diagnostics,hintDisplay:hintDisplay?.diagnostics,autoFraming:$('auto-frame')?.checked?autoFraming?.diagnostics:{enabled:false},voice:voicePanel.diagnostics,camera:posePanel.diagnostics,course:{...state,lesson:courseFrame(state.time).lesson.id},skeleton:{coach:$('coach-skeleton-toggle').checked},models:{coach:'luna-v2',pose:'pose_landmarker_lite/float16/1',segmentation:'disabled-default',mediapipe:'0.10.32'},errors:[$('loading').hidden?null:$('loading-title').textContent,$('camera-feedback').textContent].filter(Boolean)})});window.__yoga2Capture=(options={images:false})=>reportCapture(crypto.randomUUID(),options);
setupReportPanel({onEvent:(type,data)=>{runtimeLog.record(type,data);memoryLog.mark(type.includes('error')?'error':'boundary',{module:'report',phase:type});},endpoint:reportEndpoint({search:location.search,fallback:document.documentElement.dataset.reportUrl||''}),capture:reportCapture});
startScene();
soundWish=soundOut.wish({document,button:$('sound-toggle')});
defaultMedia=setupDefaultMedia({soundWanted:()=>soundWish.value,document,camera:posePanel,voice:voicePanel,onError:()=>{ $('media-start-status').textContent='自動啟用未完成，請點擊啟用相機與語音。'; }});
function startScene(){
  if(document.hidden||sceneTask)return;
  sceneTask=scheduler.run('scene-load',()=>init()).catch(error=>{
    if(error.name==='AbortError'){sceneTask=null;return;}
    console.error('Yoga2 initialization failed:',error);
    const code=scenePhase==='scheduler'?'SCENE_SCHEDULER_FAILED':scenePhase==='webgl-context'?'WEBGL_CONTEXT_FAILED':scenePhase.includes('download')?'SCENE_DOWNLOAD_FAILED':scenePhase.includes('decode')?'SCENE_DECODE_FAILED':'SCENE_SETUP_FAILED';
    sceneErrorInfo={phase:scenePhase,code,name:/^[a-zA-Z]+Error$/.test(error?.name||'')?error.name:'Error'};runtimeLog.record('scene-start-failed',sceneErrorInfo);failureLog.record('scene',code,{stage:scenePhase,error});
    const detail=scenePhase==='scheduler'?'場景排程初始化失敗，請點版號更新後重試。':scenePhase==='webgl-context'?'無法建立 WebGL 2 畫面，請關閉其他 3D 分頁後重新載入。':scenePhase.includes('download')?'3D 模型下載失敗，請確認網路後重試。':scenePhase.includes('decode')?'3D 模型或貼圖解碼失敗，請更新網頁後重試。':'3D 場景設定失敗，請更新網頁後重試。';
    showError('暫時無法載入 3D 教練',detail,code);
  });
}

for(const [id,key] of [['render-fps','renderFPS'],['response-seconds','responseSeconds'],['auto-workload','auto'],['cpu-factor','cpuFactor'],['gpu-factor','gpuFactor']]){const input=$(id);if(key==='auto')input.checked=performancePreference.value.auto;else input.value=String(performancePreference.value[key]);input.addEventListener('change',()=>{const p=performancePreference.set({[key]:key==='auto'?input.checked:Number(input.value)});adaptive.configure(p);voicePanel?.setResponseDeadline(p.responseSeconds*1000);posePanel?.updatePolicy();updatePerformanceStatus();runtimeLog.record('workload-setting',{phase:key,code:String(p[key])});});}
adaptive.configure(performancePreference.value);

// A bounded 1-second controller runs independently of rendering/vision/LLM.
let budgetAt=performance.now();
setInterval(()=>{const at=performance.now(),heap=performance.memory;adaptive.sample({loopDelayMs:Math.max(0,at-budgetAt-1000),renderBudgetMs:1000/Math.max(1,renderProfile().renderFPS),completion:renderCompletion?.diagnostics,memoryRatio:heap?.jsHeapSizeLimit>0?heap.usedJSHeapSize/heap.jsHeapSizeLimit:null});budgetAt=at;},1000);
window.addEventListener('pagehide',()=>{adaptive.setHidden(true);});
window.addEventListener('pageshow',()=>{adaptive.setHidden(document.hidden);budgetAt=performance.now();});

taskPanel=setupTaskPerformancePanel({log:taskLog,getSettings:()=>({preferences:performancePreference.value,scheduler:renderProfile(),budget:adaptive.diagnostics,currentTask:scheduler.diagnostics.active,camera:posePanel?.diagnostics?.settings,effectiveCamera:posePanel?.diagnostics?.pipeline?.fps,gpuCompletion:gpuCompletionState()})});
window.addEventListener('pagehide',()=>{renderCompletion?.suspend();taskPanel.stop();});

window.addEventListener('pageshow',()=>taskPanel?.start());

// Issue 343 (「選項在scrolling動，後面的教練也在動」): while the … menu is open the lesson pauses and the 3D
// takes no touch; closing it resumes the lesson if it was playing.
{
  const menu = $('practice-settings'); let isOpen = false;
  menu?.addEventListener('toggle', () => {
    if (Boolean(menu.open) === isOpen) return; // toggle events can come late, after it changed back
    isOpen = Boolean(menu.open);
    // The menu only says it is open: pause.js stops everything the coach does and starts it again (issue 578).
    if (isOpen) pause.hold('menu'); else pause.release('menu');
    runtimeLog.record('menu', { phase: isOpen ? 'open' : 'close' });
  });
  window.__yoga2MenuOpen = () => Boolean(menu?.open);
  window.__yoga2Pause = () => ({ paused: pause.paused, reasons: pause.reasons, parts: pause.parts, pausedMs: Math.round(pause.pausedMs) }); // checks, the debug bundle
  window.__yoga2Controls = () => controls ? Boolean(controls.enabled) : null; // the person can turn the camera (checks, issue 579)
  setupKeyboardRoom({ onChange: cover => runtimeLog.record('keyboard', { phase: cover ? 'up' : 'down', code: String(cover) }) });
  // Demo (the person, 2026-12-14): every level once, then it ends. The same button stops it.
  const demoButton = $('demo-start');
  const demoLabel = on => { demoButton.textContent = on ? '停止 Demo' : 'Demo：每一關走一次'; demoButton.setAttribute('aria-pressed', String(on)); };
  demoButton?.addEventListener('click', async () => {
    if (!levels) { voicePanel?.say('3D 還在準備，好了再試一次。'); return; }
    if (levels.demoRunning) { levels.stopDemo(); demoLabel(false); return; }
    if (menu) menu.open = false;
    demoLabel(true);
    try { const r = await levels.demo(); runtimeLog.record('demo', { phase: r.stopped ? 'stopped' : 'done', code: `${r.walked}/${r.of}` }); }
    catch (error) { failureLog.record('levels', 'DEMO_ERROR', { error }); }
    finally { demoLabel(false); }
  });
}
