import { createPoseDraft } from './coach/lesson/adjust.js?v=0.21.42';
import { placed } from './coach/lesson/pose-places.js?v=0.21.42';
import { skeletonNow } from './coach/watch/skeleton-now.js?v=0.21.42';
import { createSoundSession, createCallTold } from './devices/platform/sound-session.js?v=0.21.42';
import { createHeat, heatWords } from './devices/platform/heat.js?v=0.21.42';
import { createYogaAI, HOLD_LEFT } from './flow/ai-for-yoga.js?v=0.21.42';
import { holdLeft } from './coach/watch/pose-rules.js?v=0.21.42';
import { frontOf } from './devices/display/front.js?v=0.21.42';
import { createPracticeScene, loadCoachModel, fitCoachModel, refreshCoachTextures, downloadText, createPicture, ORBIT, turnPracticeMat, placeStage } from './devices/display/index.js?v=0.21.42';
const coachModelUrl = coachUrl(); // early.js asked for it already
// The town's taxi lies beside the coach's model (public/models/taxi/).
const carModelUrl = versioned(new URL('taxi/taxi.glb', new URL(document.documentElement.dataset.modelUrl || './models/luna-v2.glb', location.href)).href);
import { net, createNet } from './devices/net/index.js?v=0.21.42';
import { coachUrl } from './flow/early.js?v=0.21.42';
import { loadSavedCoach, renewSavedCoach, setupCoachPanel, setCoachWearer, coachReady } from './coach/model/coach-glb.js?v=0.21.42';
import { disposeAvatar } from './coach/model/glb-avatar.js?v=0.21.42';
import { createHallKittens } from './coach/roam/play-kittens.js?v=0.21.42';
import { createCarCameras } from './coach/roam/car-cameras.js?v=0.21.42';
import { createKittenLook } from './coach/roam/kitten-look.js?v=0.21.42';
import { createOutfit } from './coach/model/outfit.js?v=0.21.42';
import { createHop } from './coach/lesson/hop.js?v=0.21.42';
import { createDissolve } from './flow/dissolve.js?v=0.21.42';
import { createClothes } from './coach/model/clothes.js?v=0.21.42';
import { createMyOutfit } from './flow/my-outfit.js?v=0.21.42';
import { createMySongs } from './flow/my-songs.js?v=0.21.42';
import { createMyBuildings, closedOn } from './flow/my-buildings.js?v=0.21.42';
import { wireCustom } from './flow/custom.js?v=0.21.42';
import { createAwake } from './devices/display/awake.js?v=0.21.42';
import { setShadowQuality } from './devices/display/lighting.js?v=0.21.42';
import { setupDeveloper } from './devices/platform/developer.js?v=0.21.42';
import { createMyPets } from './flow/my-pets.js?v=0.21.42';
import { createHost, isHostCall } from './devices/net/host.js?v=0.21.42';
import { coachFile, coachNow, coachUnder } from './coach/model/coaches.js?v=0.21.42'; import { withPicture } from './coach/model/glb-picture.js?v=0.21.42'; import { LOOK_EDITOR, createLookEditor } from './flow/look-editor.js?v=0.21.42';
import { createAvatarEnvelope, createAutoFraming, observeStageInsets, createAim, createStageCamera, EYES_OVER_HEAD, LEAD } from './devices/stage-camera/index.js?v=0.21.42';
import { setupCameraGestures, createStageGestures, createStageOwner, dropSecondTaps } from './devices/touch/index.js?v=0.21.42';
import { setupKeyboardRoom } from './devices/display/keyboard-room.js?v=0.21.42';
import { createPause } from './flow/pause.js?v=0.21.42';
import { registerPauseParts } from './flow/pause-parts.js?v=0.21.42'; import { createHerLine } from './flow/her-line.js?v=0.21.42';
import { createCameraRetry } from './flow/camera-retry.js?v=0.21.42';
import { createCourseDispatch } from './flow/course-dispatch.js?v=0.21.42';
import { createRecordActivity, aiOnLedger as aiOnLedgerOf } from './flow/app-records.js?v=0.21.42';
import { personMayMove, sceneName, screenAwake, cameraNeeded } from './flow/stage-rules.js?v=0.21.42'; import { createMemoryPhases } from './flow/memory-phases.js?v=0.21.42'; import { createMemoryTrace } from './flow/memory-trace.js?v=0.21.42'; import { freeMemory } from './devices/platform/free-memory.js?v=0.21.42';
import { createShowWalk } from './flow/show-walk.js?v=0.21.42';
import { textureLimit, texturesMax, onContext, createLedger, ledgerLimit, groupTextureBytes, createDrawnPictures, createOwners, ownersLine, rest } from './devices/gpu/index.js?v=0.21.42';
import { setupHintDisplay } from './devices/bars/hint.js?v=0.21.42';
import { createEffort, stageBones, standFloor } from './coach/body/effort.js?v=0.21.42';
import { createBodyMarks, rememberSwitch } from './coach/body/marks.js?v=0.21.42';
import { createWarningMarks, stepBack } from './coach/body/warning-marks.js?v=0.21.42';
import { trackWebGLCompletion } from './devices/gpu/completion.js?v=0.21.42';
import { TaskPerformance } from './logs/task-performance.js?v=0.21.42';
import { setupTaskPerformancePanel } from './logs/task-performance-panel.js?v=0.21.42';
import { WEB_MODEL_BYTES } from './devices/ai/index.js?v=0.21.42';
import { createPacing } from './devices/gpu/pacing.js?v=0.21.42';
import { setupMemoryDiagnostics } from './logs/memory-diagnostics.js?v=0.21.42';
import { webglMemory } from './devices/gpu/memory.js?v=0.21.42';
import { coachContext, HUMAN_JOINT_ORDER } from './coach/talk/coach-context.js?v=0.21.42';
import { createActivityLog, trackActivityControls } from './logs/activity-log.js?v=0.21.42';
import { setupRuntimeLog } from './logs/runtime-log.js?v=0.21.42';
import { setupFailureLog } from './logs/failure-log.js?v=0.21.42';
import { reportEndpoint } from './flow/report-core.js?v=0.21.42';
import { createAskPerson } from './devices/platform/ask-person.js?v=0.21.42';
import { setupDefaultMedia } from './flow/default-media.js?v=0.21.42';
import { keepSwitches } from './flow/visit-switches.js?v=0.21.42';
import { setupFullscreenTools } from './devices/display/fullscreen-tools.js?v=0.21.42';
import { setupPackPanel } from './flow/pack-panel.js?v=0.21.42';
import { captureReport, setupReportPanel } from './flow/report-panel.js?v=0.21.42';
import { createSkeletonLayer, createAvatarCameraPointSource } from './coach/watch/skeleton.js?v=0.21.42';
import { createPracticeView } from './devices/stage-camera/practice-view.js?v=0.21.42';
import { createBars } from './devices/bars/index.js?v=0.21.42';
import { setupTalkButton } from './devices/bars/talk-button.js?v=0.21.42';
import { createLoadingScreen } from './devices/display/loading-screen.js?v=0.21.42';
import { setupFullscreen } from './devices/display/fullscreen.js?v=0.21.42';
import { LESSONS, COURSE, COURSE_DURATION, courseFrame, createPlayback, reducePlayback, useCourse, motionAt, coachTurn, coachMotionAt, pageChoice, begunURL, lessonURL, matAcross, laterAt } from './coach/lesson/course.js?v=0.21.42';
import { headTilt, chestUpright } from './coach/model/head-tilt.js?v=0.21.42';
import { createCodeFiles, isCodeLoadFailure } from './devices/code/index.js?v=0.21.42';
import { createLessonPanel } from './coach/lesson/panel.js?v=0.21.42';
import { APP_VERSION } from './release.js?v=0.21.42';
import { setupMenu, ownPolicy } from './flow/menu.js?v=0.21.42';
import { remoteNative, leftOn, cloudChosen } from './devices/platform/remote-switch.js?v=0.21.42';
import { blinkCoach, lifeClock } from './coach/lesson/life.js?v=0.21.42';
import { prepareStandingCoach } from './coach/lesson/rig.js?v=0.21.42';
import { setupPosePanel } from './coach/watch/pose-panel.js?v=0.21.42';
import { callCoach } from './coach/model/coaches.js?v=0.21.42';
import { setupVoicePanel } from './coach/talk/voice-panel.js?v=0.21.42';
import { crouched } from './coach/roam/play-motion.js?v=0.21.42';
import { setupPlayMode } from './coach/roam/play-mode.js?v=0.21.42';
import { setupLevels } from './flow/play-levels.js?v=0.21.42';
import { createSoundOut } from './devices/sound-out/index.js?v=0.21.42';
import { createMic, createHearing, micNeeded, mouthWanted, createPressToTalk, HEARING } from './devices/mic/index.js?v=0.21.42';
import { captureRest } from './coach/show/show-rig.js?v=0.21.42';
import { versioned } from './versioned.js?v=0.21.42';
import { el, one, all } from './devices/display/dom.js?v=0.21.42';
import { appOf, inApp, isIOS } from './devices/platform/index.js?v=0.21.42';

const runtimeLog=setupRuntimeLog({win:window,doc:document});
// Full failures (message, stack, stage, context), kept across reloads: the debug bundle's `failures`.
const failureLog=setupFailureLog({win:window}); window.__yoga2Failures=()=>failureLog.diagnostics.failures; // the apps' stability rounds (ios/device-test.sh)
// Everything the coach does stops and goes on together (pause.js, issue 578: 「暫停應該是一個模組，menu 開啟時就要
// 通知暫停，所有的事情都可以暫停」). Whoever needs it holds it by name; these are the things that stand still.
let pauseTold=()=>{}; // an AI outside is told too, once it is there (flow/remote.js)
const pause=createPause({onChange:(on,reasons)=>{runtimeLog.record('pause',{phase:on?'on':'off',code:reasons.join('+')||'none'});pauseTold(reasons);},onError:(name,what,error)=>failureLog.record('pause','PART_FAILED',{error,stage:`${name}.${what}`})});
const showWalk=createShowWalk({pause,start:(x,y)=>levels?.walkTo?.(x,y)}); // a tap on the floor in a show: she walks there and back (issue 1298)
const pauseParts=registerPauseParts(pause,{letGo:()=>{menu.close();kittenLook?.giveBack();},state:{get playing(){return state.playing;}},dispatch:(a)=>dispatch(a),levels:()=>levels,voice:()=>voicePanel,soundOut:{pause:()=>soundOut.pause(),resume:()=>soundOut.resume()}}); // flow/pause-parts.js
// An AI's line (`say`): what goes on stands till she has said it (flow/her-line.js).
const herLine=createHerLine({pause,heard:()=>voicePanel?.audible!==false,asked:()=>Boolean(voicePanel?.lineFor),aloud:()=>Boolean(voicePanel?.speaking),ready:()=>!sound.ran||!soundOut.floor.wanted||sound.context==='running'});
// 聲音輸出 (devices/sound-out): the shows' music, the cheer music, her voice. iPhone: the first tap starts them.
// 麥克風 (devices/mic): the recogniser the browser or the app gives.
const mic=createMic({window});
const soundOut=createSoundOut({window,onRuntime:(type,data)=>runtimeLog.record(type,data)}),sound=soundOut.music; const soundSession=createSoundSession({window,onRuntime:(type,data)=>runtimeLog.record(type,data)}); window.__yoga2Sound=()=>sound.last; window.__yoga2SoundContext=()=>sound.context;window.__yoga2SoundPause=()=>sound.pauseLikePhone();
window.yogaAppStarted = true;
const $ = (id) => el(document, id);
const loadingScreen = createLoadingScreen({ document }); let practiceView = null;
// 程式檔 (devices/code, issue 627): why a code file did not load, and starting the page again when iOS 27 will not load it again.
// 網路 (devices/net): every file that comes down, in the run log from the first one on (early.js asked before this ran).
net.listen(({ phase, file, got, total, tries, at }) => runtimeLog.record('net', { phase, code: `${file}:${got}:${total}:${tries}:${at}` }));
const codeFiles = createCodeFiles({ onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
window.__yoga2Code = { load: (name, fn) => codeFiles.load(name, fn), serverAnswers: () => codeFiles.serverAnswers() }; // checks (issue 627)
const cameraCodeFailed=createCameraRetry({codeFiles,record:(t,d)=>runtimeLog.record(t,d),busy:()=>Boolean(state.playing||levels?.drivesCoach()||levels?.inLevel())}); // flow/camera-retry.js (issue 627)
// 上下兩列 (devices/bars): the scores belong to the yoga lesson only; in the town, a level's show and its result the place is free.
const bars = createBars(document);
bars.scores.when(() => (stageCamera?.source ?? 'lesson') === 'lesson');
// 觸控的主人 (devices/touch): the fingers on the stage belong to whoever the camera follows.
dropSecondTaps(document);
const stageOwner = createStageOwner(() => stageCamera?.source ?? null);
const state = { ...createPlayback(), ready: false, powerSaving: false };
const activityLog=createActivityLog({getState:()=>state});
trackActivityControls({doc:document,log:activityLog});
const recordActivity=createRecordActivity({runtimeLog,activityLog,memory:()=>memoryLog}); // flow/app-records.js
let posePanel,taskPanel,renderCompletion,hintDisplay;
const taskLog=new TaskPerformance({active:!document.hidden});
let voicePanel,defaultMedia,talkButton;
let coachStage,coachEnvelope,autoFraming,autoInsets,lessonAhead=null;
let coachSkeleton,coachSkeletonSource,coachEffort=null,coachMarks=null,warningMarks=null;
const marksOn=rememberSwitch($('body-marks-toggle')); // 受力點和肌肉 (coach/body/marks.js)
// The way she faces, radians, 0 to +z: across her hips. On her side it cannot be told: as it was.
const herHeading = (() => { let was = 0; return () => { const [l, r] = ['LeftUpLeg', 'RightUpLeg'].map(n => coachStage?.getObjectByName(n)?.matrixWorld.elements); if (l && r) { const x = r[12] - l[12], z = r[14] - l[14]; if (Math.hypot(x, z) > .04) was = Math.atan2(z, -x); } return was; }; })();
const herEyes = () => { const m = coachStage?.getObjectByName('Head')?.matrixWorld.elements; return m ? { x: m[12], y: m[13] + EYES_OVER_HEAD, z: m[14] } : null; }; // where the coach's eyes are now, in the world
let hallCats = { group: {}, update() {} }, kittenLook = null, carCameras = null, outfit = null, kittenTurn = 0;
const clothes = createClothes({ lunaOutfit: () => outfit, onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) }); // her top and her trousers
// 我的造型 (flow/my-outfit.js): the coach in clothes of the person's own, made by our host.
const freeNow = () => !state.playing && !levels?.drivesCoach() && (!levels?.inLevel() || Boolean(levels?.changing())); // a moment when the page may start again
const onHerWay = () => { const s = playMode?.state; return Boolean(levels?.leaving?.() || s?.active && (s.busy || s.ride)); }; // sent somewhere, on foot or in the taxi: a start of the page would lose it
const atSomething = () => Boolean(pause.reasons.length || levels?.tourRunning || !playMode?.active() && !levels?.changing() && state.time > 0); // a lesson that waits or its result, the menu, a question, between two of Yoga's courses
const host = createHost({ fixed: reportEndpoint({ search: location.search, fallback: document.documentElement.dataset.reportUrl || '' }) });
const wired = wireCustom({ app: appOf(), host }); // flow/custom.js (#1650, #1751): what this app takes, and what was asked of the host
// 我的街區 (flow/my-buildings.js): buildings of the player's own, made by Claude, fetched by their ID.
const myBuildings = createMyBuildings({ closed: closedOn(appOf()), host, free: () => freeNow() && !onHerWay() && !atSomething(), inRoom: () => Boolean(levels?.changing()), grown: () => levels?.grown?.(), changed: () => levels?.redraw?.(), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
setupDeveloper({ document }); // 開發者選項: the developer's parts of the menu (#1577)
const awake = createAwake({ onRuntime: (type, data) => runtimeLog.record(type, data) });
const custom = wired.custom; // the apps take nothing made for one player
window.__yoga2Custom = wired.report; window.__yoga2LookEditor = () => lookEditor.selfTest(); // the apps' self-tests
const myPets = createMyPets({ custom, host, along: pet => playMode?.setPet(pet), changed: () => levels?.redraw?.(), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) }); // 寵物店 (issue 1220): the one that walks with her
const myOutfit = createMyOutfit({ clothes, free: () => freeNow() && !pause.reasons.length /* a question or the menu in the middle of a lesson is no free moment */, base: () => (coachNow(coachName) || coachUnder(coachName))?.id || 'luna', host, changed: () => levels?.redraw?.(), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
// 造型編輯 (flow/look-editor.js): the editor lies over the whole page: what is behind it stands still and is not drawn, and its microphone is shut.
const lookEditor = createLookEditor({ url: document.documentElement.dataset.lookEditorUrl || '', scripts: custom /* a store's app runs no program a person was given */, document, name: () => coachName, clothes, limit: () => Math.max(2048, coachTextureLimit()),
  glb: async () => { const look = outfit?.picture, bytes = typeof coachSource === 'string' ? await net.get(coachSource, { what: 'Model' }) : coachSource; return look ? withPicture(bytes, 'Body', await net.get(coachFile(look.file, look.sha), { bytes: look.bytes, what: 'Picture' })) : bytes; },
  hidden: () => (['top', 'bottom'].some(kind => clothes.worn(kind) && !clothes.worn(kind).shape) ? '換上的衣服和褲子不在模型裡，這裡改的是教練原本的樣子。' : ''),
  held: on => { if (on) pause.hold(LOOK_EDITOR); else pause.release(LOOK_EDITOR); defaultMedia?.check(); }, tell: text => levels?.tellChanging(text), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
const mySongs = createMySongs({ host, changed: () => levels?.redraw?.(), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
let lights, playMode, levels, coachRest, coachModel, wearCoach, coachSource = null, lastPlay = 0, turn = 0, onFloor = 0, matTurned = 0; // coachSource: her GLB's url or saved Blob (issue 652)
let framedLesson = false, lunaFrame = null, coachName = null; // the name the person's coach GLB is kept under (coach-glb.js); null: Luna
let soundWish=null;
// iPhone/iPad web page (not an app): the AI and the 3D share about 1.5 GB (issue 372).
// An iPhone or iPad (page or app): its open microphone silences the page's music (issue 609).
const IOS=isIOS(window);
// Rule 1 (devices/mic/rules.js): in a lesson the microphone is open, everywhere else a press opens it.
let micNeed=true,pressWas='';
// The self-test's look during a show (issue 609), and the graphics card's ledger on this device.
function showSoundProbe(){
  const v=voicePanel?.mediaStatus,need=micNeededNow(),micOpen=Boolean(v?.wanted),context=sound.context;
  const mb=n=>Math.round(n/1e6);
  return {ok:(['running','none'].includes(context)||!soundOut.floor.wanted||soundOut.floor.hers)&&(!IOS||need||!micOpen),ios:IOS,micNeed:need,micOpen,mouth:Boolean(posePanel?.mouthTalking?.()),context,music:sound.last?String(sound.last.src||sound.last).split('?')[0].split('/').slice(-2).join('/'):null,muted:soundOut.muted,gpu:{usedMB:mb(gpuLedger.used),limitMB:Number.isFinite(gpuLedger.limit)?mb(gpuLedger.limit):null,holdersMB:Object.fromEntries(Object.entries(gpuLedger.holders).map(([k,b])=>[k,mb(b)]))}};
}
/** A yoga lesson, or the hall where one begins, stops and ends: no hand is free for the phone. */
const handsFree=()=>!playMode?.active()&&(!levels||['to-mat','lesson'].includes(levels.state.phase)||levels.state.phase==='map'&&!levels.inLevel()),micNeededNow=()=>!lookEditor.isOpen&&micNeeded({lesson:handsFree(),pressed:press.listening,half:press.half,seen:Boolean(posePanel?.mouthSeen?.()),moving:Boolean(posePanel?.mouthTalking?.()),silent:IOS&&Boolean(levels?.drivesCoach())});
const press=createPressToTalk({place:()=>Boolean(levels)&&!handsFree(),free:()=>!soundSession.call,busy:()=>voicePanel?.mediaStatus.phase==='thinking',camera:()=>Boolean(posePanel?.mouthSeen?.()&&defaultMedia?.mayListen),begin:()=>voicePanel?.listenNow(),nothing:()=>voicePanel?.heardNothing(),release:()=>pause.release(HEARING),hurry:()=>voicePanel?.hurry()}); // devices/mic/tap.js
// AI 只在瑜伽時 (flow/ai-for-yoga.js, issue 1189; it took over issue 377's iPhone-web-only hold for the town): away
// from yoga the AI is shut off and the app lets go of the model, so the 3D has the graphics card; back, it loads again.
window.__yoga2YogaAI=()=>yogaAI.wanted; /* checks (release test, issue 1189) */ window.__yoga2HostCall=isHostCall; /* the apps' self-tests: a call to our host is not a file from outside */
const yogaAI=createYogaAI({still:()=>state.time>0&&(!state.playing||holdLeft(courseFrame(state.time))>=HOLD_LEFT) /* begun, and she stands still (issue 2199) */,onChange:on=>{if(!voicePanel)return;runtimeLog.record('ai-held',{reason:on?'yoga':'not-yoga'});if(on)voicePanel.startAI();else{voicePanel.stopAI('AI 只在練瑜伽時開，省下記憶體給 3D；基本指令仍可使用。');aiOnLedger();}}});
let renderer, picture /* 顯示 (devices/display/picture.js): drawing a frame, its size, the canvas */, gpuBytes, camera, scene, controls, stageCamera /* 場景鏡頭 (devices/stage-camera): every write to the camera goes through it */, pose, lastFrame = 0,sceneTask=null,scenePhase='scheduler',sceneErrorInfo=null;
// 顯示卡的步調 (devices/gpu/pacing.js): the scheduler, the automatic load control, the person's settings, the pixel ratio.
const heat=createHeat({window}) /* how hot the phone is, from the app (issue 2262) */,pacing=createPacing({heat,document,window,powerSaving:()=>state.powerSaving,iosWeb:IOS /* an iPhone, web or app: the AI needs the room in both (issue 1189) */,onRuntime:(type,data)=>runtimeLog.record(type,data),onTask:(name,start,end)=>taskLog.record(name,start,end),onChange:()=>{posePanel?.updatePolicy();applyRenderQuality();},onSetting:p=>{voicePanel?.setResponseDeadline(p.responseSeconds*1000);posePanel?.updatePolicy();},completion:()=>renderCompletion?.diagnostics,place:()=>levels?.state.phase??null});
const {scheduler,adaptive,renderProfile}=pacing,performancePreference=pacing.preferences;
function applyRenderQuality(){if(renderer){picture.setPixelRatio(pacing.pixelRatio());setShadowQuality(lights,pacing.shadow());}} // shadow: #1593
// The longest side the 3D is ever drawn at on this screen (the pixel ratio's cap, before the adaptive scale lowers it): her pictures are cut to fit it (texture-budget.js, issue 585).
// 顯示卡的帳 (devices/gpu): who holds how much; for now a record (the debug bundle), not yet a gate.
const drawn=createDrawnPictures({renderer:()=>renderer});
const gpuLedger=createLedger({limit:ledgerLimit({ios:IOS,deviceMemoryGB:navigator.deviceMemory}),onChange:e=>runtimeLog.record('gpu-ledger',{phase:e.fits?'fits':'over',code:`${e.who}:${Math.round(e.bytes/1e6)}:${Math.round(e.used/1e6)}`})});window.__yoga2Gpu=()=>({used:gpuLedger.used,limit:Number.isFinite(gpuLedger.limit)?gpuLedger.limit:null,holders:gpuLedger.holders});
const owners=createOwners({card:()=>gpuBytes,renderer:()=>renderer,scene:()=>scene}),memoryPhases=createMemoryPhases({read:owners.read,ledger:gpuLedger,record:(type,data)=>runtimeLog.record(type,data),line:ownersLine});window.__yoga2Memory={now:phase=>memoryPhases.look(phase||'check'),get last(){return memoryPhases.last;},peak:()=>gpuBytes?.takePeak?.()??null,check:ids=>import('./flow/memory-check.js?v=0.21.42').then(m=>m.checkMemory({read:phase=>memoryPhases.look(phase),count:owners.pictureCount,textures:()=>renderer.info.memory.textures,peak:()=>gpuBytes?.takePeak?.()??null,levels,playMode,ids:Array.isArray(ids)?ids:null}))}; // the full test's memory check (docs/BUILD-TEST.md)
// The AI's model on the graphics card (the browser's own model only: an app's runs outside the page).
function aiOnLedger(){aiOnLedgerOf(gpuLedger,voicePanel?.memoryStatus);} // flow/app-records.js (issue 1189)
const coachTextureLimit=()=>textureLimit(Math.max(window.innerWidth||0,window.innerHeight||0)*pacing.maxPixelRatio(),{max:texturesMax()});
// Kept with the failure when the system takes the 3D away (docs/DEBUGGING.md 「3D 被收走時」).
const stepNow=()=>levels?.inLevel()?`${levels.state.phase}:${levels.state.level}`:!renderer?'start':playMode?.active()?'town':'hall';let lostAt=null,aiMadeRoom=false;
const memoryTrace=createMemoryTrace({card:()=>gpuBytes,step:stepNow,media:()=>({camera:Boolean(posePanel?.mediaStatus?.open),microphone:Boolean(voicePanel?.mediaStatus?.active)}),ai:()=>{const m=voicePanel?.memoryStatus;return m?{phase:m.phase,bytes:m.modelBytes||m.downloadedShardBytes}:null;},free:freeMemory,counts:()=>renderer?.info.memory,hidden:()=>document.hidden});frontOf(document,window).on(memoryTrace.front);
const memoryLog=setupMemoryDiagnostics({free:freeMemory,collect:()=>(memoryTrace.sample(),{taskPerformance:{...taskLog.memoryStatus,gpuCompletion:gpuCompletionState()},scheduler:{...scheduler.diagnostics,preferences:performancePreference.value,adaptive:adaptive.diagnostics,frames:pacing.frames},ai:voicePanel?.memoryStatus||null,webgl:webglMemory(renderer,scene),gpuBytes:gpuBytes?.snapshot(),camera:posePanel?.memoryStatus||null}),requestWorker:()=>voicePanel?.requestMemory()});
function gpuCompletionState(){return {render:renderCompletion?.diagnostics||{status:'initializing'},llm:voicePanel?.memoryStatus?.gpuCompletion||{status:'initializing'}};}
// Only the coach is shown; the camera judges the person's pose without drawing them.
// 瑜伽課的畫面 (coach/lesson/panel.js): the course's list, the bottom bar's 課程, play / pause / seek, the time and cue.
const lessonPanel=createLessonPanel({document,state,dispatch:action=>dispatch(action),onCourseFrame:frame=>activityLog.course(frame),afterTime:()=>{posePanel?.contextChanged();hintDisplay?.refresh();}});
const {syncPlayback,syncTime}=lessonPanel,startLesson=index=>lessonPanel.start(index),renderCourse=()=>lessonPanel.render();
// The lesson's one way to change (flow/course-dispatch.js, #1785): kept with who did it (the full test prints them when a lesson does not end).
// Made at the first action: a function declaration, as it was, so a part made above may call it.
let courseDispatch=null;window.__yoga2CourseActions=()=>courseDispatch?.actions()||[];
function dispatch(action){(courseDispatch??=createCourseDispatch({state,record:recordActivity,speedButtons:()=>all(document,'[data-speed]'),page:{hidden:()=>document.hidden,now:()=>performance.now(),probe:()=>Boolean(window.__yoga2Probe)},after:a=>{if(state.ready){syncPlayback();syncTime();}voicePanel?.playbackChanged(a);pauseParts.course(a);}})).dispatch(action);}

let framePending = false;
let framesDrawn = 0; window.__yoga2FramesDrawn = () => framesDrawn; // checks (issue 618: none while the menu is open)

function showError(title, detail, code='not-ready') {
  renderCompletion?.stop();scheduler.block('scene-error');posePanel?.stop();voicePanel?.stopAI();runtimeLog.record('scene-error',{code});memoryLog.mark('error',{module:'scene',code});
  voicePanel?.silence();
  coachSkeleton?.dispose();coachSkeleton=null;
  state.playing = false;
  state.ready = false; state.failed = true;
  loadingScreen.failed(title, detail);
  $('playback-status').textContent = '尚未就緒';
  for (const id of ['play', 'restart', 'seek', 'stage-play']) $(id).disabled = true;
  lessonPanel.enable(false);
}

$('auto-frame')?.addEventListener('change',()=>{if(!$('auto-frame').checked)stageCamera?.shift();autoInsets?.refresh();autoFraming?.reset();});
// 上課的視角 (devices/stage-camera/practice-view.js), there once the 3D is.
function setView(view) { practiceView?.set(view); }
all(document, '[data-view]').forEach((b) => b.addEventListener('click', () => { kittenLook?.giveBack(); setView(b.dataset.view); })); // a side of her asked for by voice while a kitten is looked at: the look is over
$('reset-view').addEventListener('click', () => { kittenLook?.giveBack(); resize(true); setView('front'); stageCamera.person.set({ zoom: 1 }); if (stageOwner.is('lesson')) autoFraming?.reset(); }); // how near too: it was 「正面」 once more, and one pinched too near stayed so
// 相機遠近 changed (issue 222): the practice view at the new distance (auto-framing reads it every
// frame), and in the town or a show the program's shot again.
// 「3D 相機遠近」 changed in the camera settings (pose-panel.js onZoomChange; issue 656: it was a DOM event).
const cameraZoomChanged = () => { if (playMode?.active()) playMode.rezoom?.(); else if (!$('auto-frame')?.checked) resize(true); };
$('quality').addEventListener('click', () => {
  state.powerSaving = !state.powerSaving;
  $('quality').setAttribute('aria-pressed', state.powerSaving);
  $('quality').textContent = state.powerSaving ? '省電模式：開' : '省電模式';
  if (renderer) applyRenderQuality();
  resize();
});


function resize(resetCamera = false) { practiceView?.resize(resetCamera); }

async function init() {
  scenePhase='webgl-context';sceneErrorInfo=null;runtimeLog.record('scene-start',{phase:scenePhase});
  memoryLog.mark('model-load-before',{module:'webgl'});
  ({ renderer, scene, coachStage, camera, controls, lights, gpuBytes } = createPracticeScene({ lowPower: Boolean(state.powerSaving) }));
  picture = createPicture(renderer);
  stageCamera = createStageCamera({ camera, controls });
  // Whom the camera follows, and whose the fingers on the stage are: one answer, asked whenever someone writes
  // (docs/MODULES.md: 場景鏡頭的 follow、觸控的單一主人).
  stageCamera.follow(() => levels?.holdsCamera() ? 'show' : kittenLook?.on ? 'kitten' : playMode?.active() ? 'map' : 'lesson');
  window.__yoga2CameraSource = () => ({ source: stageCamera.source, refused: stageCamera.refused, fingers: stageOwner.owner, eyes: herEyes(), camera: camera.position.toArray(), target: controls.target.toArray(), lens: { world: camera.matrixWorld.toArray(), projection: camera.projectionMatrix.toArray() }, person: stageCamera.person.value, mayMove: stageCamera.personCanMove }); // checks, the debug bundle
  stageCamera.subject = () => { const eyes = herEyes(); return eyes && { eyes, heading: herHeading() }; };
  practiceView = createPracticeView({ document, picture, stageCamera: stageCamera.as('lesson'), camera, eyes: herEyes, resets: asked => (asked || !state.ready) && !playMode?.active(), after: () => { autoInsets?.refresh(); autoFraming?.reset(); } });
  renderCompletion=trackWebGLCompletion(renderer.getContext(),{onComplete:s=>{adaptive.recordGPU(s);taskLog.record('render.gpu',s.startMs,s.completedMs,{submittedMs:s.submittedMs,source:s.source});}});
  scenePhase='scene-setup';
  applyRenderQuality();
  hallCats = createHallKittens(); scene.add(hallCats.group);
  playMode = setupPlayMode({ document, scene, coachStage, camera, controls, stageCamera: stageCamera.as('map'), lights, cheer: soundOut.cheer, lowPower: Boolean(state.powerSaving), carUrl: carModelUrl, prepare: group => picture.prepare(group, camera, scene), say: text => voicePanel?.say(text), onRuntime: (type, data) => runtimeLog.record(type, data),
    // Back in the hall from the town (「回到瑜伽館，繼續練習」) the lesson goes on by itself.
    // Town or hall is a new scene: the person's adjustment goes to zero there (sceneNow, issue 305).
    onChange: on => { autoFraming?.reset(); if (on) dispatch({ type: 'pause', by: 'play-mode' }); /* always: a lesson that waits to go on is left too */ const own = levels ? levels.playModeChanged(on) : true; if (own) memoryPhases.at(on ? 'town' : 'hall'); yogaAI.town(on || Boolean(levels?.inLevel())); /* a level turns play mode off for its lesson: that is not the hall (issue 2199) */ if (!on) setView('front'); if (!on && own) dispatch({ type: 'play' }); } });
  window.__yoga2Tools = playMode.api; window.__yoga2PlayTimeline = () => playMode.timeline;
  if (!soundOut.heard('music')) playMode.cheer.setMuted(true); // the sound wish is off (issue 219)
  // 娛樂模式的關卡: a level teaches its own lessons through the same course engine.
  await myBuildings.restore().catch(() => 0); // the player's own buildings, in the town before it is laid out
  levels = setupLevels({ pause, onPhase: (phase, level) => { memoryPhases.at(phase === 'map' ? 'town' : `${phase}:${level?.id ?? ''}`); defaultMedia?.check(); /* at the door the camera is shut before the level's place loads, on the way to the mat it is opened again (stage-rules.js cameraNeeded) */ }, document, scene, clothes, mine: custom ? myOutfit : null, edit: lookEditor.there ? lookEditor : null, songs: custom ? mySongs : null, buildings: myBuildings, pets: myPets, coachName: () => coachName, practiceView: () => practiceView?.front(ORBIT.fov), lessonView: () => lessonAhead?.() ?? null, code: codeFiles, onFailure: (module, code, data) => failureLog.record(module, code, data), selfProbe: showSoundProbe, ledger: gpuLedger, venueBytes: groupTextureBytes, renderer, picture, sound, cheer: soundOut.cheer, stageCamera, voice: { /* rule 1 (devices/mic/rules.js): the microphone stays on through a show; only her lesson talk stops for it */ pause: () => { voicePanel?.quiet({ others: true }); return true; }, resume: () => { voicePanel?.unquiet(); }, over: () => voicePanel?.linesOver(), hears: () => defaultMedia?.hears !== false && !soundSession.call }, quality: () => (state.powerSaving ? 'low' : 'normal'), camera, controls, getCoach: () => (coachModel ? { model: coachModel, stage: coachStage, rest: coachRest, pose, who: () => (coachNow(coachName) || coachUnder(coachName))?.id || 'luna' } : null), coachReady, playMode, getScores: () => posePanel?.latestScores, onRuntime: (type, data) => runtimeLog.record(type, data), say: text => voicePanel?.say(text), sayInTurn: (text, how) => voicePanel?.sayInTurn(text, how), sayMore: () => soundOut.speech.expect(), speaking: () => Boolean(voicePanel?.speaking),
    course: {
      use: c => { dispatch({ type: 'pause', by: 'level-course' }); useCourse(c); renderCourse(); dispatch({ type: 'seek', time: 0, pause: true, by: 'level-course' }); yogaAI.lesson(Boolean(levels?.inLevel())); /* the hall's own course (its door, Tour, Yoga) is the hall's; after the seek: still() must not read the paused course she comes from (issue 2199) */ setView('front'); /* a new scene: sceneNow (COURSE.id) */ },
      leave: () => { yogaAI.lesson(false); dispatch({ type: 'pause', by: 'level-leave' }); useCourse(null); renderCourse(); dispatch({ type: 'seek', time: 0, pause: true, by: 'level-leave' }); },
      start: () => dispatch({ type: 'restart', by: 'level-course' }),
      resume: () => dispatch({ type: 'play', by: 'level-course' }), still: () => dispatch({ type: 'pause', by: 'level-course' }),
      playing: () => state.playing, holding: () => holdLeft(courseFrame(state.time)) > 0, speed: () => state.speed, lasts: () => COURSE_DURATION * 1000,
      complete: () => state.time >= COURSE_DURATION && !state.playing,
    } });
  window.__yoga2Levels = levels;
  window.__yoga2AiCheck = () => import('./coach/talk/ai-check.js?v=0.21.42').then(check => check.askTheAi()); // the apps' self-tests (issue 2433)
  if (custom) myOutfit.watch(false); myBuildings.watch(); myPets.watch(); if (custom) mySongs.watch(false); playMode?.setPet(myPets.pet); // one sent before and made while the app was closed: looked for now, worn at the first free moment (the person: 「10 mins 回來就有新的GLB」)
  playMode.setLevelTool(step => levels.command(step, 'tool'));
  $('viewport').appendChild(picture.canvas);
  // The fingers on the stage (devices/touch): a move only past MOVE, a tap otherwise; every gesture to the run log.
  // Her pet: in the town as its cats; in a level's lesson as the hall's, the lesson held; not in a show, where the camera and the taps are the show's (issue 2529).
  const petPlace = () => { const p = levels?.holdsCamera() ? null : playMode?.api.petPlace; return p && (p.hold ? p : { ...p, busy: state.playing, hold: () => pause.hold('kitten'), letGo: () => pause.release('kitten') }); };
  kittenLook = createKittenLook({ camera, controls, stageCamera, onRuntime: (type, data) => runtimeLog.record(type, data), height: () => picture.canvas.clientHeight || innerHeight,
    places: () => [hallCats.group.visible && !playMode?.active() && !levels?.inLevel() && { key: 'hall', cats: hallCats, blockers: [], bare: true, busy: state.playing, hold: () => pause.hold('kitten'), letGo: () => pause.release('kitten') }, !levels?.inLevel() && playMode?.api.kittens, petPlace()].filter(Boolean).map(p => ({ ...p, eyes: herEyes() ?? { x: 0, y: 1.5, z: 0 } })) });
  carCameras = createCarCameras({ camera, scene, picture, small: Boolean(state.powerSaving), each: state.powerSaving ? 1 : 2, height: () => picture.canvas.clientHeight || innerHeight, onRuntime: (type, data) => runtimeLog.record(type, data), place: () => (!levels?.inLevel() && !kittenLook?.on && playMode?.api.taxi) || null });
  outfit = createOutfit({ camera, coach: () => (!coachName && !kittenLook?.on ? coachModel : null), room: () => Boolean(levels?.changing('wardrobe')), height: () => picture.canvas.clientHeight || innerHeight, limit: coachTextureLimit, tell: text => levels?.tellChanging(text), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
  createStageGestures({ element: picture.canvas, onTap: (x, y) => menu.close() || (carCameras?.on && carCameras.tap(x, y)) || outfit?.tap(x, y) || kittenLook?.tap(x, y, performance.now() / 1000) || carCameras?.tap(x, y) || playMode?.taxiStops.tap(x, y, picture.canvas.clientHeight || innerHeight) || levels?.tap(x, y) || showWalk.tap(x, y), onRuntime: (type, data) => runtimeLog.record(type, data) });
  // What a move or a pinch does to the camera, in every place (devices/touch/camera-gestures.js, issue 907).
  let moved = null; const tellMoved = () => { moved ||= setTimeout(() => { moved = null; runtimeLog.record('camera-set', { place: stageCamera.source, ...stageCamera.person.value }); }, 600); };
  setupCameraGestures(picture.canvas, { person: stageCamera.person, enabled: () => stageCamera.personCanMove, onChange: () => { levels?.endGlide(); practiceView?.unset(); tellMoved(); },
    onReset: () => { if (stageOwner.is('lesson')) { setView('front'); autoFraming?.reset(); } runtimeLog.record('camera-reset', { place: stageCamera.source, reason: 'double-tap' }); } });
  // 顯示卡 (devices/gpu): the system took the 3D away, and gave it back.
  onContext(picture.canvas, { front: frontOf(document, window),
    // Not over (issue 2940): the phone may give it back later still, and all goes on from there. The card has 重新載入 for who does not want to wait, and
    // the phone's own AI (2.6 GB on the same card) makes room till the 3D is back.
    late: () => { runtimeLog.record('webgl-late'); if (['loading', 'ready', 'busy'].includes(voicePanel?.memoryStatus?.phase)) { aiMadeRoom = true; voicePanel.stopAI('AI 先停下來，把記憶體讓給 3D；畫面回來就會再開。'); aiOnLedger(); } loadingScreen.late('3D 畫面還沒回來', '手機還沒把 3D 還回來，一回來就會自己繼續。不想等的話，請按「重新載入」。'); },
    lost: () => {
    lostAt=Date.now();    runtimeLog.record('webgl-context-lost',voicePanel?.contextState);failureLog.record('webgl','CONTEXT_LOST',{stage:scenePhase,each:true,context:{ai:voicePanel?.contextState||null,playing:state.playing,...memoryTrace.lost()}});memoryLog.mark('error',{module:'webgl',code:'context-lost'});
    // iPhone takes the 3D's memory back for a moment while the AI runs (issue 372: three losses in 45 s, each
    // one stopped the AI and asked for a reload). The browser usually gives it back: wait for that with
    // the AI still on; only a 3D that stays lost asks for a reload.
    soundOut.lost('3d'); /* the page's sound went with it (sound-out/music.js) */ picture.gone();pause.hold('3d'); // whatever she is doing stands still till she can be seen again (a show began, and ran on, behind the card: report 2999)
    loadingScreen.away('3D 畫面正在恢復','手機暫時收回顯示記憶體，馬上恢復。');
    },
    restored: () => {
    runtimeLog.record('webgl-context-restored');if(lostAt!=null){failureLog.add('webgl','CONTEXT_LOST',{backAfterSeconds:Math.round((Date.now()-lostAt)/100)/10});lostAt=null;}
    runtimeLog.record('webgl-drawn',{count:drawn.restore()}); // the street, the signs: before the next frame uploads them (issue 796)
    // Its shaders in the background first, the card still there; then it is seen and all goes on.
    void picture.again(scene,camera).then(here=>{if(!here)return;runtimeLog.record('webgl-again');pause.release('3d');loadingScreen.back();resize(true);picture.wiped(2);if(aiMadeRoom){aiMadeRoom=false;voicePanel?.startAI();}});
    // Her pictures again (issue 533: on the iPhone she came back black).
    if(coachModel)refreshCoachTextures(coachModel,coachSource,{textureLimit:coachTextureLimit()}).then(count=>{runtimeLog.record('webgl-coach-textures',{count});picture.wiped();return outfit?.refreshed();}).catch(error=>{runtimeLog.record('webgl-coach-textures',{error:String(error?.message||error)});failureLog.record('webgl','COACH_TEXTURES',{stage:scenePhase,error});});
    },
  });
  resize(true);
  new ResizeObserver(() => { resize(true); if (state.ready && picture.owes) { if (levels?.drivesCoach()) levels.frame(); else if (pose && !playMode?.active()) poseLesson(performance.now()); if (stageCamera.source === 'lesson') { if ($('auto-frame')?.checked) autoFraming?.update(performance.now()); else practiceView?.step(); } else if (!levels?.drivesCoach()) levels?.clearPicture(); /* laid out for the new size, not the plain front view: she stood small for one refresh as the person's camera came on (issue 2198) */ picture.draw(scene, camera); } /* it comes after this refresh's own frame: the screen would show an empty one */ }).observe($('viewport'));
  animate(0);

  const started = performance.now();
  {
    scenePhase='model-download';
    window.__yoga2CoachDownload = ({ onEvent, ...options }) => createNet(options).get(coachModelUrl, { onEvent }); // full test (issue 761): a net of its own
    // 換教練: a GLB saved in this browser replaces Luna; if it cannot load, Luna it is.
    // One way to put a coach on the stage, at the start and at every change (issue 1107: 「換GLB 不需要退出，可能要久一點」):
    // the one there goes first (a phone holds one coach), then the saved GLB or Luna comes as at the start; the page stays.
    const stepAside = () => new Promise(done => setTimeout(done)); // the picture and a finger get their turn
    wearCoach = async ({ luna = null /* her file, already here (coach-glb.js luna()) */ } = {}) => {
    const old = coachModel; if (old) { coachModel = null; pose = null; coachEnvelope = null; coachSkeletonSource = null; coachEffort = null; warningMarks?.dispose(); warningMarks = null; coachMarks?.dispose(); coachMarks = null; disposeAvatar(old); runtimeLog.record('coach-change', { phase: 'in-place' }); }
    let model = null, name = null; coachSource = coachModelUrl;
    try { const saved = await loadSavedCoach({ hostMade: !custom, onAgain: error => { runtimeLog.record('coach-glb-again', {}); failureLog.record('scene', 'COACH_GLB_FETCHED_AGAIN', { stage: 'saved-coach', error }); } }); if (saved) { model = saved.model; name = saved.name; coachSource = saved.glb; } }
    catch (error) { runtimeLog.record('coach-glb-error', { message: String(error?.message || error).slice(0, 120) }); failureLog.record('scene', 'COACH_GLB_ERROR', { stage: 'saved-coach', error }); }
    // Luna or the person's GLB: the same texture size and the same GPU ledger entry (issue 652).
    const coachFit = { textureLimit: coachTextureLimit(), onTextures: r => (window.__yoga2CoachTextures = () => ({ ...r }) /* checks, issue 585 */, gpuLedger.reserve('coach', r.bytesAfter), runtimeLog.record('coach-textures', { phase: r.cut ? 'cut' : 'kept', code: `${r.limit}:${r.cut}:${Math.round(r.bytesBefore / 1e6)}:${Math.round(r.bytesAfter / 1e6)}` })) };
    if (!model) {
      model = await loadCoachModel(coachModelUrl, { ...coachFit, ...(luna ? { download: async () => luna } : {}), onProgress: p => loadingScreen.detail(downloadText(p)),
        // Issue 761: each break and where it went on, so one bundle tells what the network did.
        onEvent: ({ phase, got, total, tries, ms, error }) => { const code = `${got}/${total}:${tries}:${ms}ms`; if (error) { loadingScreen.detail(`網路中斷，會從 ${(got / 1e6).toFixed(1)} MB 接著下載。`); failureLog.record('scene', phase === 'stalled' ? 'COACH_DOWNLOAD_STALLED' : 'COACH_DOWNLOAD_BROKEN', { stage: code, error }); } },
        onDownloaded: () => { loadingScreen.detail('Luna 已載入，正在準備材質與骨架。'); scenePhase = 'model-decode'; } });
    } else fitCoachModel(model, coachFit);
    // iOS 27 compiles her shader about ten times slower than iOS 17 (16-19 s on the simulator).
    // Compiled in one blocking call, Safari gives up and drops the 3D (「3D 畫面還沒回來」); the
    // iPhone sat on the loading title (then 「正在準備你的練習空間」). Compile it in the background first
    // (KHR_parallel_shader_compile), with the stage's lights, and only then add her.
    coachName = name; callCoach(name); const garments = clothes.arrive(model, name); await stepAside(); // her clothes, her pose and her marks each in a turn of its own (issue 2148)
    if (name && !lunaFrame) import('./coach/watch/luna-frame.js?v=0.21.42').then(m => { lunaFrame = m.createLunaFrame(); }).catch(error => failureLog.record('scene', 'LUNA_FRAME_FAILED', { stage: 'saved-coach', error }));
    scenePhase='shader-compile';
    if (renderer.compileAsync) await picture.compileAsync(model, camera, scene).catch(error => { runtimeLog.record('shader-compile-async', { message: String(error?.message || error).slice(0, 120) }); failureLog.record('scene', 'SHADER_COMPILE_ASYNC', { stage: 'shader-compile', error }); });
    // On the stage but not drawn till she stands in her pose: getting her ready takes several turns (issue 2148), and the file's own pose is not hers.
    model.visible = false; coachStage.add(model);
    const rest = captureRest(model); // the show rig calibrates from the loaded pose (show-rig.js)
    // She breathes and keeps her balance (coach/lesson/life.js). Issue 640: in v0.17.75 this note sat on the same line
    // as the envelope below and turned it into a comment: no envelope, no automatic framing, the camera left close up.
    const standing = prepareStandingCoach(model, { life: lifeClock }); await stepAside();
    const envelope = createAvatarEnvelope(model); await stepAside();
    coachRest = rest; coachModel = model; pose = standing; coachEnvelope = envelope; model.userData.dressing = true; const dressed = Promise.all([garments, outfit?.arrive()]);
    memoryLog.mark('model-load-after',{module:'webgl'});
    coachSkeletonSource=createAvatarCameraPointSource(model,coachStage);
    { const at=stageBones(model,coachStage),rest=standFloor(at); coachEffort=createEffort({positions:at,floor:()=>rest,mirrored:()=>!courseFrame(state.time).lesson.side}); } // 現在用力 (#1498)
    // Her frame first, then what glows on her: together they held the picture still on the phone when Luna came back (issue 2148).
    await stepAside(); if (coachModel !== model) return;
    coachMarks=createBodyMarks({stage:coachStage,model}); window.__yoga2BodyMarks=()=>coachMarks?.shown??null; // full test
    warningMarks=createWarningMarks({stage:coachStage,model}); window.__yoga2WarningMarks=()=>warningMarks?.shown??null; // full test
    window.__yoga2CoachLook=()=>{const out=[];coachModel?.traverse(o=>{for(const m of [o.material].flat())if(m)out.push({name:m.name,look:m.userData.coachLook?(m.userData.coachLookUsed?.baked?'baked':'studio'):'',fog:m.fog,normalMap:Boolean(m.normalMap)});});return out;}; // issue 454: her look in every scene
    // Checks (issue 617): how far her head is tipped back (coach/model/head-tilt.js).
    window.__yoga2HeadTilt=()=>headTilt(coachModel);window.__yoga2ChestUpright=()=>chestUpright(coachModel);
    window.__yoga2CoachSkeleton=()=>coachSkeletonSource?{...coachSkeletonSource(),arms:coachSkeletonSource.armJoints()}:null; // full test (issue 285)
    // In the clothes of last time before she is seen: for a moment she stood there in her own. Without a network she does not wait long for them.
    await Promise.race([dressed, new Promise(done => setTimeout(done, 1500))]); if (coachModel !== model) return;
    model.userData.dressing = false; model.visible = true; voicePanel?.attachModel(model); shownUntil = performance.now() + 1500; // the menu may be open: she is seen there at once
    };
    await wearCoach(); setCoachWearer(wearCoach, { free: () => !levels?.drivesCoach() && !['enter', 'show'].includes(levels?.state.phase), luna: () => net.get(coachModelUrl, { what: 'Model' }) }); setupCoachPanel({ document, current: () => coachName }); if (coachName) void renewSavedCoach().then(id => id && runtimeLog.record('coach-change', { phase: 'renewed', code: id }), () => {} /* no network: the next visit */);
    const asked = state.playing; // begun while she was loading: it starts now that she is here
    state.time = 0; state.playing = false;
    setView('front');
    scenePhase='shader-compile';
    picture.compile(scene, camera);
    autoInsets?.dispose();autoInsets=observeStageInsets({document,viewport:$('viewport')});
    const seenBy={getEyes:herEyes,getPoints:()=>[...(coachEnvelope?.update().points||[]),...(coachMarks?.points()||[]),...(warningMarks?.points()||[])],getSize:()=>autoInsets.size,getInsets:()=>autoInsets.value,getSoon:soonPoints};
    autoFraming=createAutoFraming({fill:.97,stageCamera:stageCamera.as('lesson'),...seenBy});
    // The same framing on a camera of its own, nowhere drawn: where the lesson will stand, for the glide that leads to it (coach/show/player.js).
    const own=camera.clone(),aim=createAim(own),stage=createStageCamera({camera:own,controls:aim}),framing=createAutoFraming({fill:.97,stageCamera:stage,...seenBy}),unframed=createPracticeView({document,picture,stageCamera:stage,camera:own,eyes:herEyes});stage.person=stageCamera.person;
    lessonAhead=()=>{Object.assign(own,{fov:ORBIT.fov,aspect:camera.aspect,near:camera.near,far:camera.far});own.updateProjectionMatrix();stage.walls=stageCamera.walls;stage.ground=stageCamera.ground;stage.reach=stageCamera.reach;stage.overlooks=stageCamera.overlooks;
      // 自動取景 off: before a wall its lens is wider too; the glide led to the narrow one, she grew to twice her size and sprang back.
      if(!$('auto-frame')?.checked){stage.shift();unframed.step();}else{framing.reset();if(!framing.update(performance.now()))return null;}
      const v=own.view?.enabled?own.view:null;return {pos:own.position.clone(),target:aim.target.clone(),fov:own.fov,zoom:own.zoom,shift:v?{x:v.offsetX,y:v.offsetY,width:v.fullWidth,height:v.fullHeight}:null};};
    drawn.look(scene,{all:true});scenePhase='ready';runtimeLog.record('scene-ready');
    state.ready = true; state.failed = false;
    loadingScreen.hide();
    levels.stockNext();
    for (const id of ['play', 'restart', 'seek', 'stage-play']) $(id).disabled = false;
    lessonPanel.enable(true);
    // A course or lesson chosen on another page (its own address): it starts as soon as she is ready.
    const choice = pageChoice(location.search), early = lessonPanel.chosenEarly();
    if (early !== null && !asked && !playMode?.active()) lessonPanel.start(early);
    else if (choice.lesson !== null) lessonPanel.start(choice.lesson, 'address'); else if (choice.fresh) dispatch({ type: 'play', by: 'address' });
    if (choice.fresh) history.replaceState(history.state, '', begunURL(location.href)); // once: a reload goes back to where she was
    syncPlayback(); syncTime();
    if (asked && !state.playing) dispatch({ type: 'restart', by: 'level-course' });
    // Back after a restart for a level that would not load (issue 627): go there again.
    // Back after an update or a reload: in the street she stands where she stood (issue 787).
    { const at = codeFiles.takePlace(); if (at && !choice.fresh && early === null) { levels.standOnMap(at); runtimeLog.record('play-mode', { phase: 'kept-place' }); } codeFiles.keepPlace(() => levels.whereOnMap()); const view = codeFiles.takeView(); if (view && !choice.fresh /* another course is a new scene: from the front */) { practiceView.back(view); runtimeLog.record('play-mode', { phase: 'kept-view' }); } codeFiles.keepView(() => stageCamera.person.value); }
    { const resume = codeFiles.takeResume(); if (resume?.level) { const l = levels.state.levels.find(x => x.id === resume.level); if (l) { runtimeLog.record('code-load', { phase: 'resumed', code: l.id }); setTimeout(() => levels.command({ name: 'go_level', arguments: { number: l.number } }), 1500); } } }
    console.info(`Yoga2: model ready in ${((performance.now() - started) / 1000).toFixed(2)}s`);
  }
}
// May the person move the camera: decided here and nowhere else, the same in every place (issues 579, 907): always, unless
// the camera glides to a kitten or back (there, they turn round it). The camera's glide from a show to the lesson gives way at their touch (the person, 2026-12-19:
// 「這些rule 都很奇怪」). Paused too (the person, 2026-12-19: 「暫停也可以動鏡頭」). Asked each frame, also while
// the picture stands still: it was not, and a drag behind the open menu turned the view once the menu closed.
function whoMoves() {
  stageCamera.personCanMove = personMayMove({ ready: state.ready, gliding: kittenLook?.gliding, fingersForGame: levels?.fingersForGame() }); // flow/stage-rules.js
}
const sceneNow = () => sceneName({ town: playMode?.active(), level: levels?.scene(), course: COURSE.id }); // flow/stage-rules.js (issue 305)
/** Her pose in the lesson now. Also in the very frame a show ended in, and where a new size of the picture draws one more: her bones were back as they
 *  stood before the show, and for one frame at the end of every show her arms were at her sides and she looked elsewhere (issue 2253). */
const poseDraft = createPoseDraft({ placed }) /* her joints as an AI tries them, where the lesson stands still (issue 2477) */, coachDoes = (id, time) => (state.playing ? coachMotionAt(id, time) : poseDraft.on(coachMotionAt(id, time), id, time));
let fades = null; const hop = createHop({ model: () => coachModel, dissolve: { hold: () => (fades ??= createDissolve({ document, picture, scene, camera })).hold(), fade: () => fades.fade() } }); // 「下一個」 in the middle of a movement
/** Her mat as the lesson has it; out in the town it lies as at first. */
function layMat(now, across = false, back = 0) { if (coachStage) turnPracticeMat(coachStage, across, Math.min(.1, (now - matTurned) / 1000), back); matTurned = now; }
// Where all of her will be LEAD seconds of the lesson from now (devices/stage-camera/framing.js), ten times a second; [] in between, null while she waits.
let soonAt = -Infinity;
function soonPoints(now) {
  if (!state.playing || !pose?.ahead || !coachStage || !coachEnvelope || kittenLook?.crouch || levels?.turnLeft) return null;
  if (now - soonAt < 100) return []; soonAt = now;
  const { lesson, localTime } = courseFrame(laterAt(state.time, LEAD * state.speed)), does = coachDoes(lesson.id, localTime), way = coachStage.rotation.y, at = coachStage.position.clone();
  placeStage(coachStage, coachTurn(does), does.floor?.on || 0);
  const points = pose.ahead(localTime, lesson.id, does, () => coachEnvelope.update().points.map(p => p.clone()));
  coachStage.rotation.set(0, way, 0); coachStage.position.copy(at); coachStage.updateMatrixWorld(true); return points;
}
function poseLesson(now) {
  lastPlay = 0;
  const frame = courseFrame(state.time);
  hop.before({ time: state.time, now, floor: Boolean(frame.lesson.side), drawn: !pause.reasons.includes('menu') });
  activityLog.course(frame);
  // The coach turns to her side for folds, squats and front-back lunges (course.js coachTurn);
  // set before posing, since the pose reads her stage's facing.
  turn = coachTurn(coachDoes(frame.lesson.id, frame.localTime)); if (warningMarks) turn = warningMarks.facing(turn); // Luna does the person's mirror image (course.js 鏡子跟練)
  const down = kittenLook?.crouch || 0, cat = down && kittenLook.at; // before a kitten of the hall: she turns to it and crouches
  if (cat) kittenTurn = Math.atan2(cat.x, cat.z); if (down) turn += Math.atan2(Math.sin(kittenTurn - turn), Math.cos(kittenTurn - turn)) * down;
  levels?.arriveOff(); const toFront = levels?.turnLeft || 0; turn += toFront; // out of a show she turns on the spot to the front (coach/show/player.js)
  layMat(now, matAcross(frame.lesson.id), frame.lesson.side ? pose.matBack() : 0);
  onFloor = coachDoes(frame.lesson.id, frame.localTime).floor?.on || 0; if (coachStage && !playMode?.active()) placeStage(coachStage, turn, onFloor);
  pose(frame.localTime, frame.lesson.id, down ? crouched(coachDoes(frame.lesson.id, frame.localTime), down) : coachDoes(frame.lesson.id, frame.localTime));
  hop.after(now); levels?.arrive(toFront); // her joints come from the show's last pose too (issue 2253)
}
let shownUntil = 0; // a coach just put on, or what is drawn on her switched: till then frames are drawn beside the open menu too (the one before stood there)
let pausedAdjust = null; // the person's camera adjustment at the last frame with the menu open (null: it is shut)
function animate(now) {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame((time) => { framePending = false; animate(time); });
  if (document.hidden) { lastFrame = now; return; }
  const delta = lastFrame ? Math.max(0, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  if (state.ready && state.playing && !playMode?.active()) {
    dispatch({ type: 'tick', delta });
    // A finished course ends there: no dance, no 娛樂模式 (issue 1423, the person: 「瑜珈練完不要再跳舞了」; 1391 had it off for 第 1 關 and Yoga).
  }
  if (!pacing.due(now) && !(picture.owes && state.ready)) return; // devices/gpu/pacing.js decides (issue 1255); a new size or sharpness has emptied the screen: drawn at once, or she was gone for up to three refreshes
  if (state.ready) stageCamera.scene(sceneNow()); // before any place lays its shot this frame
  if (lookEditor.isOpen && now >= shownUntil) { lastPlay = 0; return; } // nobody sees it
  // The menu is open, a show is paused: the last frame stays (issue 618); one that was lost is drawn again, nobody moving (issue 834).
  // The person may turn the camera while paused: the picture is drawn again when the camera moved.
  // The menu is open (issue 618: 「Menu 開啟的時候，沒有把畫布停下」): the last frame stays; a show lays its shot again at the
  // moment it stands, with the person's turn and zoom, only when they changed, and a frame is drawn only when the camera moved.
  herLine.look();
  { const was = voicePanel?.mouth?.amount ?? 0; voicePanel?.update(now); if ((voicePanel?.mouth?.amount ?? 0) !== was) picture.wiped(); } // her mouth goes with her voice, paused or not, the menu open or not; a held picture owes the frame it moved in (issue 1347)
  awake.set(screenAwake({ playing: state.playing, show: levels?.drivesCoach(), held: pause.reasons, ai: remoteActs() })); // the screen stays on while something plays (flow/stage-rules.js), asked with the menu open too
  if (now < shownUntil && !levels?.drivesCoach()) { /* the frame as always, beside the open menu too */ } else if (pause.reasons.includes('menu')) { lastPlay = 0; whoMoves(); const was = camera.matrixWorld.clone(), adj = JSON.stringify(stageCamera.person.value); pausedAdjust ??= adj; /* as it was when the menu opened */ if (levels?.drivesCoach() && (adj !== pausedAdjust || picture.owes)) levels.frame(); pausedAdjust = adj; if (!kittenLook?.on) stageCamera.update(); camera.updateMatrixWorld(); if (picture.owes || camera.matrixWorld.elements.some((v, i) => Math.abs(v - was.elements[i]) > 1e-6)) { framesDrawn++; if(!picture.away)drawn.look(scene); picture.draw(scene, camera); } return; }
  pausedAdjust = null; // the menu is shut: the next time it opens starts from what is there then (one frame was drawn at the opening, release test 618)
  const cpuStarted=performance.now();
  blinkCoach(coachModel);
  if (levels?.drivesCoach()) {
    // A level's show (show-rig.js): the show poses the coach and moves the camera.
    lastPlay = 0; levels.frame();
  } else if (pose && playMode?.active()) {
    // 娛樂模式: the coach's own walk / turn / jump / dance pose (play-motion.js) instead of the course.
    const dt = lastPlay && !pause.paused ? Math.min(.25, (now - lastPlay) / 1000) : 0; lastPlay = now; // paused: she stands still mid-step
    layMat(now); pose(0, 'reach', crouched(playMode.update(dt, kittenLook?.at), kittenLook?.crouch));
  } else if (pose) {
    poseLesson(now);
  }
  { const show = levels?.drivesCoach(); levels?.update(); if (show && !levels.drivesCoach() && pose && !playMode?.active()) poseLesson(now); }
  playMode?.follow(Boolean(levels?.inLevel() && levels.state.phase !== 'enter' /* still at the door */), levels?.state.phase === 'show'); // her pet goes where she is, whoever moved her (the town, a level's show or lesson; issue 1264)
  // The yoga hall's kittens are in the hall only (not on the map, not in a level).
  { const here = Boolean(coachModel) && !playMode?.active() && !levels?.inLevel(); if (hallCats.group.visible && !here) rest(hallCats.group); /* off the graphics card with her out of the hall */ hallCats.group.visible = here; }
  if (hallCats.group.visible) { hallCats.floor?.(Boolean(courseFrame(state.time).lesson.side)); hallCats.update(now / 1000); }
  kittenLook?.update(performance.now() / 1000); const ownEyes = Boolean(kittenLook?.inside || levels?.fromEyes); if (coachModel && !coachModel.userData.dressing && coachModel.visible === ownEyes) coachModel.visible = !ownEyes; // from her own eyes she is not drawn: a kitten, a show's eyes part (「看…都是第一人視角」)
  whoMoves();
  if (!kittenLook?.on) stageCamera.update();
  bars.scores.refresh();
  // The need for the microphone changed (a show's music began or ended, the mouth moved): act on it now, not at the next 3 s check.
  { const v = voicePanel?.mediaStatus; press.tick({ open: Boolean(v?.active), refused: Boolean(v?.denied || v?.phase === 'unsupported') }); talkButton?.look(); if (press.state !== pressWas) { pressWas = press.state; defaultMedia?.refresh(); } }
  { const need = micNeededNow(); if (need !== micNeed) { micNeed = need; runtimeLog.record('mic-need', { phase: need ? 'on' : 'off', code: levels?.drivesCoach() ? 'show' : 'none' }); defaultMedia?.check(); } }
  const sceneStart=performance.now();
  if(coachStage&&state.ready&&!playMode?.active())placeStage(coachStage,...(levels?.drivesCoach()?[0,0]:[turn,onFloor]));
  if(state.ready&&coachSkeletonSource&&$('coach-skeleton-toggle').checked){
    coachSkeleton ||= createSkeletonLayer({parent:coachStage,color:0xb25813,name:'Yoga2CoachSkeleton'});
    coachSkeleton.update(coachSkeletonSource());
  }
  // In a lesson, from its start to its end, paused too: where her weight rests and which muscles hold her (coach/body/marks.js).
  // What can hurt (coach/body/warning-marks.js) is drawn whatever the switch says; the legs it is about do not glow meanwhile.
  const inLesson=state.ready&&(stageCamera.source==='lesson'||(levels?.state.phase==='lesson'&&!levels.drivesCoach()) /* the glide to the mat: the lesson's camera leaves room for the marks under her feet, so they are there before it */)&&state.time>0&&state.time<COURSE_DURATION,warning=inLesson?posePanel?.warning:null;
  coachMarks?.update(inLesson&&marksOn()?stepBack(coachEffort?.result(),warning):null,now/1000);warningMarks?.update(warning,now/1000,inLesson);
  const fitStarted=performance.now();
  if(state.ready&&stageCamera.source==='lesson'){if(!framedLesson)autoInsets?.refresh(true); /* out of a show: the lesson's own bars at once, not the show's for a moment (issue 2198) */ framedLesson=true;if($('auto-frame')?.checked)autoFraming?.update(now);else practiceView?.step();}
  else if(framedLesson){framedLesson=false;stageCamera?.shift();} // moved over for the lesson's bars: whole again where another takes the picture (the town's map stood 7 to 10 % too low)
  if(!framedLesson&&!levels?.drivesCoach())levels?.clearPicture(); // a level's end: between its own bars from its very first frame, not the second (for one she stood 1.4 times as large, on every screen)
  taskLog.record('framing.cpu',fitStarted,performance.now());
  const submitAt=performance.now();
  framesDrawn++;if(!picture.away)drawn.look(scene);try{picture.draw(scene,camera);carCameras?.draw();}finally{const ended=performance.now();taskLog.record('render.cpu',cpuStarted,sceneStart);taskLog.record('render.submit',submitAt,ended);adaptive.recordCPU(ended-cpuStarted);}
  renderCompletion?.capture(submitAt,performance.now());taskLog.point('render.frame');
}
frontOf(document, window).on({ // in front or in the background (devices/display/front.js)
  away() { renderCompletion?.suspend(); taskLog.setActive(false); lastFrame = 0; if (state.playing) dispatch({ type: 'pause', by: 'hidden' }); },
  back() { taskLog.setActive(true); taskPanel?.start(); lastFrame = 0; startScene(); },
  gone() { taskPanel?.stop(); },
});
for(const [id,on] of [['coach-skeleton-toggle','change'],['body-marks-toggle','change'],['seek','input'] /* the course's slider: she goes along */])$(id)?.addEventListener(on,()=>{shownUntil=performance.now()+(id==='seek'?3000:1500);}); // switched in the menu, seen beside it
$('coach-skeleton-toggle').addEventListener('change',()=>{if(!$('coach-skeleton-toggle').checked){coachSkeleton?.dispose();coachSkeleton=null;}});
setupPackPanel();
const fullscreenTools=setupFullscreenTools({document});
ownPolicy(document,inApp());
const fullscreen=setupFullscreen({document,window,startActive:true,only:true,native:!inApp(),nativeOnFirstTap:!inApp(),onChange:active=>{fullscreenTools.setActive(active);resize(true);}});
posePanel = setupPosePanel({mouthWanted:()=>mouthWanted({listening:voicePanel?.mediaStatus?.wanted,lesson:handsFree(),wished:defaultMedia?.mayListen}) /* #1592; devices/mic/rules.js */,inShow:()=>Boolean(levels?.drivesCoach()||levels?.state.phase==='enter') /* SHOW_GAP; on the way into a level too: no lesson is on, and the phone waits seconds for its picture (issue 2331) */,showStill:()=>Boolean(pause.reasons.length||levels?.offered().length),coachPoints:()=>{if(!state.ready||!coachSkeletonSource)return null;if(lunaFrame&&coachName&&!levels?.drivesCoach()){const f=courseFrame(state.time);const l=lunaFrame(f.lesson.id,f.localTime);l.points.shown=coachSkeletonSource().points;return l;}const s=coachSkeletonSource(),f=coachSkeletonSource.fingers?.()||{};for(const i in f)s.points[i]=f[i];return s;} /* issue 1445: her 17 points and her fingers; Luna's build whoever teaches (coach/watch/luna-frame.js), and points.shown: his own arms (pose-compare.js asShown) */,scheduler,onZoomChange:cameraZoomChanged,onFailure:(module,code,data)=>{failureLog.record(module,code,data);if(module==='camera'&&isCodeLoadFailure(data?.error))cameraCodeFailed();},onHintChange:()=>{hintDisplay?.refresh();voicePanel?.refreshHints?.();},onEvaluationTiming:(start,end)=>taskLog.record('evaluation.cpu',start,end),getCaps:()=>adaptive.caps,onSourceFrame:()=>taskLog.point('camera.frame'),onTiming:d=>{if(d.durationMs>1000&&renderProfile().mode!=='ai-loading' /* read beside the AI's load (issue 2267): over by itself */)adaptive.slowVision();adaptive.recordCPU(Math.max(0,Number(d.timings?.poseMs)||0),{worker:d.worker});if(d.accepted)taskLog.point('vision.frame');let end=performance.now();for(const [key,kind] of [['maskMs','mask.cpu'],['portraitMs','portrait.cpu'],['poseMs','pose.cpu'],['copyMs','copy.cpu']]){const ms=d.timings[key];if(Number.isFinite(ms)&&ms>=0){taskLog.record(kind,end-ms,end);end-=ms;}}},onObservation:(data,observation,stable)=>activityLog.pose(data,observation,stable),onRuntime:recordActivity,  onMediaState:()=>defaultMedia?.refresh(), getFrame: () => courseFrame(state.time), isPlaying: () => state.playing, isPowerSaving: () => state.powerSaving });
// The apps' self-tests read the camera and pose state from here (nothing is sent anywhere).
window.__yoga2Camera = () => posePanel.diagnostics;
window.__yoga2Mouth = (say) => (say && voicePanel?.say(say), { ...(voicePanel?.mouth || { supported: false, amount: 0 }), speaking: Boolean(voicePanel?.speaking) }); // issue 1347: her mouth while she speaks; a test may hand her a line
window.__yoga2Gestures = () => stageCamera?.person.value.zoom ?? null; window.__yoga2Framing = () => autoFraming?.diagnostics ?? null; // full test (issue 241)
hintDisplay=setupHintDisplay({getWait:()=>pause.reasons.includes('hearing')&&voicePanel?.mediaStatus.phase==='thinking'?'教練正在想，請等一下。':'',getCoachLine:()=>$('voice-reply')?.textContent||'' /* #1585 */,getCoachLines:()=>voicePanel?.answers||0,document,getEffort:()=>coachEffort?.()||'',getInterval:()=>adaptive.caps.hintMs,getHint:()=>posePanel.displayHint,getWent:()=>posePanel.went,getRoom:()=>levels?.state.phase==='choose'?levels.state.level:null,getFrame:()=>courseFrame(state.time),fromBehind:()=>Math.cos((stageCamera?.person.value.turnDeg||0)*Math.PI/180)<-.2,isPlaying:()=>state.playing,isCameraActive:()=>Boolean(posePanel?.mediaStatus.open),noCamera:()=>Boolean(posePanel?.noCamera),isReady:()=>state.ready,onEvent:(type,data)=>runtimeLog.record(type,data)});
function getCoachContext(){
  const now=performance.now(),frame=courseFrame(state.time);
  if(state.ready&&pose&&!levels?.drivesCoach())pose(frame.localTime,frame.lesson.id,coachDoes(frame.lesson.id,frame.localTime));
  coachStage?.updateWorldMatrix(true,true);
  return {capturedAtMs:now,human:posePanel?.aiContext,coach:coachContext(state.ready&&coachSkeletonSource?coachSkeletonSource():null,{now,names:HUMAN_JOINT_ORDER,lesson:frame.lesson.id,time:state.time,ready:state.ready})};
}
let outsideAI=false,cloudAI=cloudChosen(window) /* the AI in the cloud is chosen: the phone's own is not loaded (flow/remote.js) */,remoteSaid=()=>{},remoteTalk=null /* an AI outside that talks with the person through her (flow/remote-talk.js) */,remoteActs=()=>false;
voicePanel = setupVoicePanel({press,outside:()=>remoteTalk,sung:()=>{const g=levels?.game,t=g?.trackTime;return (g?.song?.lyrics||[]).filter(([a,b])=>t>=a-1&&t<b+6).map(l=>l[2]).join(' ');},micLent:()=>soundSession.call&&Boolean(defaultMedia?.micWish),onVoiceUnseen:()=>posePanel.heardVoice(),onListenOff:()=>defaultMedia?.stopListening() /* 「停止聆聽」: the microphone alone (issue 1428) */,onCamera:on=>defaultMedia?.setCamera(on),onMove:()=>{menu.close();kittenLook?.giveBack();},aiMayLoad:()=>gpuLedger.free>=WEB_MODEL_BYTES,aiWanted:()=>yogaAI.wanted&&!outsideAI&&!cloudAI /* an AI outside has it off (flow/remote.js) */,onTalk:(who,words)=>remoteSaid(who,words),hearing:createHearing({hold:r=>pause.hold(r),release:r=>{if(!press.listening)pause.release(r);},onChange:on=>press.heard(on)}),mic,speech:soundOut.speech,mouthOpen:()=>Boolean(posePanel?.mouthTalking?.()),mouthSeen:()=>press.place||Boolean(posePanel?.mouthSeen?.()),mouthUnseen:()=>Boolean(posePanel?.mouthUnseen?.()),soundWanted:()=>soundOut.heard('coach'),failureLog,play:{setMode:on=>playMode?playMode.setMode(on):'3D 還在準備，好了再試一次。',active:()=>Boolean(playMode?.active()),run:(steps,said)=>playMode?.run(steps,{afterSpeech:true,said})??null,speech:on=>playMode?.speech(on),lineComes:()=>herLine.lineComes(),level:step=>levels?.command(step)??null,levels:()=>levels?.state.levels||[],inLevel:()=>Boolean(levels&&levels.state.phase!=='map'),showing:()=>['show','choose','result'].find(p=>p===levels?.state.phase)||null,tourWait:on=>Boolean(levels?.tourWait(on)),offered:()=>levels?.offered?.()||[],wish:()=>Boolean(levels?.asks?.()?.wish)},getBudget:()=>({...adaptive.caps,optionalLLM:adaptive.caps.optionalLLM&&!(renderCompletion?.diagnostics.pending>=2)}),getHint:()=>posePanel?.displayHint,publishHint:(hint,token)=>posePanel?.publishHint(hint,token),scheduler,onGPUCompletion:event=>{if(event?.clock!=='epoch-ms')return;for(const s of (event.samples||[]).slice(0,64)){const start=s.startMs-performance.timeOrigin,end=s.completedMs-performance.timeOrigin,submitted=s.submittedMs-performance.timeOrigin;adaptive.recordGPU({submittedMs:submitted,completedMs:end});taskLog.record('ai.gpu',start,end,{submittedMs:submitted,source:'webgpu-queue'});}},responseDeadlineMs:performancePreference.value.responseSeconds*1000,onMemoryEvent:({phase,code})=>{aiOnLedger();if(['LLM_RESPONSE_DEADLINE','GPU_MEMORY_ERROR','GPU_DEVICE_LOST'].includes(code))adaptive.pressure('gpu',code);memoryLog.mark(phase==='error'?'error':'boundary',{module:'ai',phase,code});},getContext:getCoachContext, onMediaState:()=>defaultMedia?.refresh(),onRuntime:recordActivity, getState: () => state, dispatch, getPose: () => posePanel?.summary });
{ const words=heatWords({mac:appOf()==='mac'}); heat.on(level=>{const said=words(level);if(said)voicePanel.notice(said);}); } // too hot: shown at once, said once when it is its turn
const callTold=createCallTold({call:()=>soundSession.call,wants:()=>Boolean(defaultMedia?.micWish)&&!document.hidden,say:text=>voicePanel.notice(text)});
soundSession.onReset(()=>soundOut.lost('reset'));
soundSession.on(call=>{if(call)press.drop();callTold.look();defaultMedia?.check();if(!call)soundOut.floor.wake();/* the music the call had stopped (issue 2526) */}); // a call in another app goes first; after it the microphone is the person's wish again
// The same bundle as 回報問題, for the Android tester to pull after each run (issue 338: 「測試的過程有相關的log，要抓回來分析」).
const reportCapture=(id,options)=>captureReport({id,...options,memory:()=>{memoryLog.mark('boundary',{module:'report',phase:'capture-ready'});return memoryLog.diagnostics;},stage:one(document, '.studio'),render:()=>drawStage(),screenshot:(...args)=>import('html2canvas').then(m=>m.default(...args)) /* #1597: 410 KB loaded only when a report is made */,diagnostics:()=>({failures:failureLog.diagnostics,network:net.diagnostics,soundOutput:{...(soundWish?.diagnostics||{}),showMusicBlocked:sound.blocked,unlocked:sound.unlocked,speaking:soundOut.speech.speaking,muted:soundOut.muted},play:{state:playMode?.active()?playMode.state:null,timeline:playMode?.timeline||[]},sceneStartup:{phase:scenePhase,error:sceneErrorInfo},taskPerformance:{...taskLog.exportTimeline(),gpuCompletion:gpuCompletionState()},scheduler:{...scheduler.diagnostics,preferences:performancePreference.value,adaptive:adaptive.diagnostics,frames:pacing.frames},runtime:runtimeLog.diagnostics,activity:activityLog.diagnostics,hintDisplay:hintDisplay?.diagnostics,autoFraming:$('auto-frame')?.checked?autoFraming?.diagnostics:{enabled:false},voice:voicePanel.diagnostics,camera:posePanel.diagnostics,course:{...state,lesson:courseFrame(state.time).lesson.id},skeleton:{coach:$('coach-skeleton-toggle').checked},models:{coach:'luna-v2',pose:'pose_landmarker_lite/float16/1',segmentation:'disabled-default',mediapipe:'0.10.32'},errors:[$('loading').hidden?null:$('loading-title').textContent,$('camera-feedback').textContent].filter(Boolean)})});window.__yoga2Capture=(options={images:false})=>reportCapture(crypto.randomUUID(),options);
const reportPanel=setupReportPanel({onEvent:(type,data)=>{runtimeLog.record(type,data);memoryLog.mark(type.includes('error')?'error':'boundary',{module:'report',phase:type});},endpoint:reportEndpoint({search:location.search,fallback:document.documentElement.dataset.reportUrl||''}),capture:reportCapture});
keepSwitches({ document, window, state, dispatch }); // the switches of this visit, into the next course's page
startScene();
soundWish=soundOut.wish({document,button:$('sound-toggle'),onChange:()=>defaultMedia?.refresh?.()});
const askPerson=createAskPerson({document,onRuntime:(type,data)=>runtimeLog.record(type,data)}); // the one card only the person answers
defaultMedia=setupDefaultMedia({press,askPerson,need:()=>({camera:cameraNeeded({phase:lookEditor.isOpen?'enter':levels?.state.phase,hears:defaultMedia?.mayListen!==false,opensAlone:inApp()||!IOS}),mic:micNeededNow()&&!soundSession.call}),micOn:on=>soundSession.listens(on),micOff:now=>soundSession.microphoneOff(now),startsShut:()=>leftOn(window),micAsked:()=>callTold.look(true),checked:()=>callTold.look(),soundWanted:()=>soundOut.heard('coach')||soundOut.heard('music'),soundLacks:()=>soundOut.lacks,document,camera:posePanel,voice:voicePanel,onError:()=>{ $('media-start-status').textContent='自動啟用未完成，請點擊啟用相機與語音。'; }});
talkButton=setupTalkButton({document,press,onPress:()=>{defaultMedia.pressTalk();talkButton.look();},shown:()=>levels?.state.phase!=='enter'&&voicePanel?.mediaStatus.phase!=='unsupported'});
function startScene(){
  if(document.hidden||sceneTask)return;
  sceneTask=scheduler.run('scene-load',()=>init()).catch(error=>{
    if(error.name==='AbortError'){sceneTask=null;return;}
    console.error('Yoga2 initialization failed:',error);
    const code=scenePhase==='scheduler'?'SCENE_SCHEDULER_FAILED':scenePhase==='webgl-context'?'WEBGL_CONTEXT_FAILED':scenePhase.includes('download')?'SCENE_DOWNLOAD_FAILED':scenePhase.includes('decode')?'SCENE_DECODE_FAILED':'SCENE_SETUP_FAILED';
    sceneErrorInfo={phase:scenePhase,code,name:/^[a-zA-Z]+Error$/.test(error?.name||'')?error.name:'Error'};runtimeLog.record('scene-start-failed',sceneErrorInfo);failureLog.record('scene',code,{stage:scenePhase,error});
    const again=inApp()?'請關掉 App 再重新打開':'請重新載入網頁'; // the app's own words (#1577: 「分頁」「更新網頁」 in an app)
    const detail=scenePhase==='scheduler'?`3D 畫面沒有準備好，${again}。`:scenePhase==='webgl-context'?`無法建立 3D 畫面，請先關掉其他用到 3D 的${inApp()?' App':'分頁'}，${again}。`:scenePhase.includes('download')?'3D 模型下載失敗，請確認網路後重試。':scenePhase.includes('decode')?`3D 模型讀取失敗，${again}。`:`3D 場景設定失敗，${again}。`;
    showError('暫時無法載入 3D 教練',detail,code);
  });
}



taskPanel=setupTaskPerformancePanel({log:taskLog,getSettings:()=>({preferences:performancePreference.value,scheduler:renderProfile(),budget:adaptive.diagnostics,currentTask:scheduler.diagnostics.active,camera:posePanel?.diagnostics?.settings,effectiveCamera:posePanel?.diagnostics?.pipeline?.fps,gpuCompletion:gpuCompletionState()})});

// The ⋯ menu (menu.js): open, it holds the one pause; its Tour button.
const menu = setupMenu({ document, pause, letGo: () => kittenLook?.giveBack(), keep: href => { const at = courseFrame(state.time); return state.time > 0 && !at.complete && !playMode?.active() ? lessonURL(href, at.index) : href; }, levels: () => levels, say: text => voicePanel?.say(text), onRuntime: (type, data) => runtimeLog.record(type, data), onFailure: (module, code, data) => failureLog.record(module, code, data) });
document.body.classList.remove('starting'); // from here everything has its place; before, only 正在準備小鎮 was seen (index.html)
// 讓 AI 操作 (issue 2271, docs/REMOTE.md): in an app whose native side has the server, and on the web page.
const drawStage = () => { if (!renderer || !scene || !camera) return null; picture.draw(scene, camera); carCameras?.draw(); return picture.canvas; };
// What the app knows of its own work, for the AI that is let in (issue 2477): measured, or null with the reason; nothing is guessed.
function performanceNow() {
  const of = ms => { const s = taskLog.summary(ms), rate = kind => { const t = s.tasks.find(t => t.kind === kind); return t?.count ? +t.rate.toFixed(1) : null; }, share = v => (Number.isFinite(v) ? Math.round(v) : null); return { frames_3d: rate('render.frame'), camera: rate('camera.frame'), pose: rate('vision.frame'), app_cpu_percent: share(s.loading.cpuPercent), app_gpu_percent: share(s.loading.gpuPercent) }; };
  const heap = performance.memory, MB = n => (Number.isFinite(n) ? Math.round(n / 1e6) : null), fps = posePanel?.diagnostics?.pipeline?.fps;
  return { last_5_seconds: of(5000), last_5_minutes: of(300000), limits: { frames_3d: renderProfile().renderFPS, camera: fps?.requested ?? null, camera_gives: fps?.negotiated ?? null, cpu_factor: adaptive.cpuFactor, gpu_factor: adaptive.gpuFactor },
    memory: { graphics_mb: MB(gpuBytes?.bytes ?? gpuLedger.used) /* what the card holds, all of it */, phone_free_mb: MB(freeMemory() ?? NaN), graphics_limit_mb: MB(gpuLedger.limit), page_mb: MB(heap?.usedJSHeapSize), by_owner_mb: Object.fromEntries(Object.entries(memoryPhases.look('asked') ?? {}).map(([who, b]) => [who, MB(b)])) }, heat: heat.level, failures: failureLog.diagnostics?.failures?.slice?.(-10) ?? [], sound: soundOut.diagnostics,
    not_known: ['整支手機的 CPU 和 GPU 負載：系統不告訴 App，app_cpu_percent 和 app_gpu_percent 是 App 自己做事的時間佔多少（估算）', '電池剩多少和耗電：沒有接', ...(heap ? [] : ['page_mb：iPhone 的 WebKit 不提供']), ...(heat.level ? [] : ['heat：App 沒有回報'])] };
}
if (remoteNative(window) || !inApp(window)) import('./flow/remote.js?v=0.21.42').then(m => m.setupRemote({ document, window, web: !inApp(window) /* the web page: WebMCP, or through the host (issue 2784) */, version: APP_VERSION, person: askPerson, report: reportPanel, mine: { pets: myPets, outfits: custom ? myOutfit : null, buildings: myBuildings }, state, dispatch, lessonPanel, menu, levels: () => levels, playMode: () => playMode, carCameras: () => carCameras, voice: () => voicePanel, stands: () => herLine.holds, paused: () => pause.reasons, goesOn: () => pauseParts.goesOn, stage: () => (scene && camera ? { scene, camera, eyes: herEyes() } : null), figure: { draft: poseDraft, read: () => (coachModel && coachStage ? (getCoachContext(), skeletonNow(coachModel, coachStage)) : null), turned: () => { const v = camera.matrixWorldInverse.elements, [l, r] = ['LeftArm', 'RightArm'].map(n => { const m = coachStage?.getObjectByName(n)?.matrixWorld.elements; return m ? v[0] * m[12] + v[4] * m[13] + v[8] * m[14] : 0; }); return l < r; } /* her left is on the picture's left: seen from behind */ }, kittens: () => kittenLook, performance: { now: performanceNow, mark: action => { if (action === 'reset') taskLog.reset(); else taskLog.markBaseline(300000, { preferences: performancePreference.value }); taskPanel?.refresh(true); } }, look: { hold: what => stageCamera.hold(what, { still: matchMedia('(prefers-reduced-motion: reduce)').matches }), reset: () => { stageCamera.release(); if (stageOwner.is('lesson')) { setView('front'); autoFraming?.reset(); } }, now: () => stageCamera?.round ?? null, kitten: () => Boolean(kittenLook?.on) }, draw: drawStage, pose: () => posePanel, media: () => defaultMedia, sensors: getCoachContext, effort: () => coachEffort?.() || '', call: () => soundSession.call, sound: soundOut, quietAI: quiet => { outsideAI = quiet; }, usesCloud: on => { cloudAI = on; }, device: () => ({ app: appOf() || 'web', screen: `${innerWidth}×${innerHeight}`, language: navigator.language, heat: heat.level, reduced_motion: matchMedia('(prefers-reduced-motion: reduce)').matches }), coachName: () => coachName, onRuntime: (type, data) => runtimeLog.record(type, data) })).then(r => { remoteSaid = r.said; remoteTalk = r.talk; pauseTold = r.talk.paused; remoteActs = r.acting; }).catch(error => failureLog.record('remote', 'REMOTE_LOAD_FAILED', { error }));
window.__yoga2At = (x, y) => kittenLook?.what(x, y) || carCameras?.what(x, y) || playMode?.taxiStops.what(x, y, picture.canvas.clientHeight || innerHeight) || levels?.what(x, y) || null; // what is there to tap in the 3D (scripts/random-person.mjs)
window.__yoga2MenuOpen = () => menu.open;
window.__yoga2Pause = () => ({ paused: pause.paused, reasons: pause.reasons, parts: pause.parts, pausedMs: Math.round(pause.pausedMs) }); // checks, the debug bundle
window.__yoga2Frames = () => pacing.frames; /* checks (issue 1255) */ window.__yoga2Coach = () => coachModel; window.__yoga2Controls = () => controls ? Boolean(controls.enabled) : null; // the person can turn the camera (checks, issue 579)
setupKeyboardRoom({ onChange: cover => runtimeLog.record('keyboard', { phase: cover ? 'up' : 'down', code: String(cover) }) });
