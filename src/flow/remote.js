// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2271): the page's side of the app's server, put together: the switch in the menu
// (devices/platform/remote-switch.js), the commands (remote-commands.js) and the answers (remote-http.js). Loaded only in an app that has the
// server. The native side calls window.__yoga2Remote.handle(request); an app whose WebView cannot wait for a promise (Android, Windows) calls
// handleFor(id, request) and gets it back by its number (remote-switch.js giveAnswer).
import { createRemoteLog } from './remote-log.js?v=0.21.37';
import { createRemoteTalk } from './remote-talk.js?v=0.21.37';
import { createRemoteSpeech } from './remote-speech.js?v=0.21.37';
import { townMap } from '../coach/roam/town-map.js?v=0.21.37';
import { createAskPerson } from '../devices/platform/ask-person.js?v=0.21.37';
import { createRemoteThings } from './remote-things.js?v=0.21.37';
import { COURSE, COURSES, ALL_LESSONS, COURSE_DURATION, LESSONS, courseFrame, courseOf, courseURL } from '../coach/lesson/course.js?v=0.21.37';
import { el } from '../devices/display/dom.js?v=0.21.37';
import { frontOf } from '../devices/display/front.js?v=0.21.37';
import { ofDevice, ofWeb, onComputer } from '../devices/platform/index.js?v=0.21.37';
import { setupRemoteSwitch, giveAnswer, takeLater, remoteNative, LEFT_ON, SHUT, cloudChosen, keepCloudChosen } from '../devices/platform/remote-switch.js?v=0.21.37';
import { CALL_NO } from '../devices/platform/sound-session.js?v=0.21.37';
import { setupCloudSwitch } from '../devices/platform/cloud-switch.js?v=0.21.37';
import { createWebLine } from '../devices/net/web-line.js?v=0.21.37';
import { setupWebMcpSwitch } from '../devices/platform/web-mcp.js?v=0.21.37';
import { askConsent, AGREED } from '../devices/platform/ai-consent.js?v=0.21.37';
import { createRemoteCommands } from './remote-commands.js?v=0.21.37';
import { createPages, createRemoteDiary } from './remote-diary.js?v=0.21.37';
import { createRemoteCoach } from './remote-coach.js?v=0.21.37';
import { createRemoteEvents } from './remote-events.js?v=0.21.37';
import { createRemoteHttp, onlySetsUp } from './remote-http.js?v=0.21.37';
import { createRemoteMenu } from './remote-menu.js?v=0.21.37';
import { barWords } from '../devices/bars/index.js?v=0.21.37';
import { screenWords, thingsOn, whereOn } from './screen-words.js?v=0.21.37';
import { createRemoteBody } from './remote-body.js?v=0.21.37';
import { createRemotePacks } from './remote-packs.js?v=0.21.37';
import { setupAIButton } from '../devices/platform/ai-button.js?v=0.21.37';
import { setupAIMode } from './ai-mode.js?v=0.21.37';

const LINES = 500 /* what happened is looked at so often: each line with its second */, CONNECTED = 60000 /* an AI that asked something so lately is shown as here */, IDLE = 10 * 60000, LOOK = 2000, SHOWN = 6000, TOLD = 12000, STAYS = 3 * 60000, BEFORE = 'yoga2.remote.before', HERE = 'yoga2.remote.here', OLD_MODE = 'yoga2.mac.ai.agreed-2'; // an AI that asks nothing for so long is gone; between two poses kept; how long the mark stays, and the line how to stop her; how long the screen stays on after the AI last did something
const BEHIND = '#e6efe4', // the hall's 3D has no background of its own: the page's colour behind it, not a JPEG's black
  WIDEST = 1024, SOON = 400; // the picture's longer side; ms the answer gets to leave before another course's page loads
/** A picture (the 3D's canvas, the camera's video) as a JPEG: drawn and read in one go (the canvas keeps nothing after its turn). */
export function pictureOf(canvas, document, widest = WIDEST) {
  const wide = canvas?.videoWidth ?? canvas?.width, high = canvas?.videoHeight ?? canvas?.height; if (!wide || !high) return null;
  const by = Math.min(1, widest / Math.max(wide, high)), small = document.createElement('canvas');
  small.width = Math.round(wide * by); small.height = Math.round(high * by);
  const paper = small.getContext('2d'); paper.fillStyle = BEHIND; paper.fillRect(0, 0, small.width, small.height); paper.drawImage(canvas, 0, 0, small.width, small.height);
  return { mime: 'image/jpeg', base64: small.toDataURL('image/jpeg', .85).split(',')[1] };
}

/** What the AI turned over, given back when it is gone: the sound and the app's own AI as the person had them (not the camera and the microphone: they stay shut until the person opens them). Only what still is as the AI left
 *  it, so a press of the person's own meanwhile stays. Kept in the storage too: an app killed meanwhile gives it back when it opens. */
export function createBorrowed({ storage = globalThis.localStorage, set }) {
  let held = {}; try { held = JSON.parse(storage?.getItem(BEFORE) || '{}') || {}; } catch { /* storage off */ }
  const keep = () => { try { if (Object.keys(held).length) storage?.setItem(BEFORE, JSON.stringify(held)); else storage?.removeItem(BEFORE); } catch { /* storage off */ } };
  return {
    turn(what, was, on) { if (held[what] ? held[what].was === on : was === on) delete held[what]; else held[what] = { was: held[what]?.was ?? was, on }; keep(); set(what, on); },
    giveBack(now) { const back = held; held = {}; keep(); for (const [what, { was, on }] of Object.entries(back)) if (now(what) === on) set(what, was); return Object.keys(back).length > 0; },
    /** The person's own press on it: it is theirs now, on the next page too. */
    theirs(what) { if (held[what]) { delete held[what]; keep(); } },
    get any() { return Object.keys(held).length > 0; },
    /** A page loaded again while the AI is still there (another course): what lives in the page is turned as the AI had it. */
    again(what) { if (held[what]) set(what, held[what].on); },
  };
}

/** She walks, turns or jumps, is to begin when she has spoken, or is on her way (a level, a taxi). A dance is no way to anywhere. */
export const onHerWay = s => Boolean(s && (s.going || s.ride || s.waiting || (s.busy && s.doing !== 'dance')));
/** An AI has come: how to stop her, and what it can have, said and shown once (issues 2650, 2774). */
export const HOW_TO_STOP = '外部 AI 連上了，相機和麥克風先關掉了。要停請按「暫停」；要打開，按相機或麥克風，再按同意。', ARRIVED = '外部 AI 連上了。要停請按「暫停」。'; // the second: the person has agreed to one already

/** Said where the phone's own AI is shown, and to an AI that asks for it (docs/REMOTE.md 「兩個 AI」). */
export const CLOUD_HAS_IT = '現在用的是雲端 AI，手機上的 AI 不載入，記憶體留給 3D。', NOT_WITH_CLOUD = '現在用的是雲端 AI，手機上的 AI 不載入。使用者在選單改選「手機上的 AI」才會打開。';

/** state: the playback; levels(), playMode(), voice(): read when asked (they load late); draw() → the stage's canvas just drawn, or null. */
const COACH_SOUND = { ready: '教練的聲音可以出來。', off: '教練的聲音是使用者自己關的，要他說好再打開。', off_by_ai: '教練的聲音是你用 set_sound 關的，可以再打開。', needs_tap: '教練的聲音要請使用者點一下畫面才出得來。' };
const MUSIC_SOUND = { playing: '音樂重新開始播了。', waiting: '教練還在說話，說完音樂就會接著播。', none: '現在這裡沒有要放的音樂，表演和跳舞時才有。', off: '音樂是使用者自己關的，要他說好再打開。', off_by_ai: '音樂是你用 set_sound 關的，可以再打開。', call: '別的 App 正在通話，手機還不讓音樂出來；通話結束後會自己接著播。', needs_tap: '音樂還沒起來，請使用者點一下畫面。' };
export function setupRemote({ document, window, web = false /* the web page: WebMCP and the host's line, not an app's server (issue 2784) */, version, state, dispatch, lessonPanel, menu, person = createAskPerson({ document }) /* the card the person answers on, the same one the camera's and the microphone's buttons use */, report = null /* flow/report-panel.js: { fill(note), written } */, mine = {} /* the person's own { pets, outfits, buildings } */, levels, playMode, carCameras = () => null /* coach/roam/car-cameras.js */, voice, stands = () => false /* all stands for a line of the AI's (flow/her-line.js) */, paused = () => [] /* why all stands still now (flow/pause.js) */, goesOn = () => false /* and the lesson goes on after it */, stage = () => null /* { scene, camera, eyes: hers in the world } */, figure = null /* { draft, read(), draw() }: her joints (coach/lesson/adjust.js createPoseDraft, coach/watch/skeleton-now.js) */, kittens = () => null /* coach/roam/kitten-look.js */, performance: measured = null /* { now(), mark(action) } */, look = null /* the camera on her: { hold(what), reset(), now(), kitten() } */, draw, coachName = () => null, onRuntime = () => {}, pose = () => null /* the pose panel */, media = () => null /* flow/default-media.js */, sensors = () => null /* human and coach, as the app's own AI has them */, effort = () => '', call = () => false /* another app has a call (devices/platform/sound-session.js) */, sound = null /* { heard(part), turn(part, on) } (devices/sound-out) */, quietAI = () => {} /* the app's own AI is not wanted now */, usesCloud = () => {} /* the AI in the cloud is the one chosen */, onOpen = () => {} /* an AI may come in now, or not any more */, device = () => ({}) }) {
  const inTown = () => Boolean(playMode()?.active()) && !levels()?.inLevel(), inHall = () => !playMode()?.active() && !levels()?.inLevel() && !levels()?.tourRunning;
  const phase = () => levels()?.state.phase ?? 'map', inLesson = () => state.ready && (levels()?.inLevel() ? phase() === 'lesson' : !inTown());
  const press = id => el(document, id)?.click();
  const button = id => ({ on: el(document, id)?.getAttribute('aria-pressed') === 'true', press: () => press(id) }), box = id => ({ on: Boolean(el(document, id)?.checked), press: () => press(id) });
  const speaking = () => ({ speaking: Boolean(voice()?.speaking), waiting: Boolean(voice()?.linesWaiting) });
  // What she says and is about to say, and the wait for what happens (remote-speech.js).
  const talks = createRemoteSpeech({ voice, state, inLesson: () => inLesson(), show: () => levels()?.comingLines?.() ?? [], taxi: () => (inTown() ? playMode()?.api.arrival ?? null : null), talk: () => diary.since(0).talk, moving: () => inTown() && onHerWay(playMode()?.state) });
  const diary = createRemoteDiary(), pages = createPages(); let logging = false, aiQuiet = false, asked = Date.now(), mark = null, told = 0, telling = '', did = -Infinity;
  const video = () => { const v = el(document, 'camera-video'); return pose()?.mediaStatus?.open && v?.readyState >= 2 && !v.paused ? v : null; };
  // While an AI takes the camera's picture or what was said, the person sees it.
  const takes = what => { const chip = el(document, 'ai-takes'); if (!chip) return; const left = told - Date.now(), lines = [left > 0 ? telling : '', what ? `外部 AI 正在看${what}` : ''].filter(Boolean); chip.textContent = lines.join('\n'); chip.hidden = !lines.length; window.clearTimeout(mark); mark = window.setTimeout(() => { if (told > Date.now()) takes(''); else chip.hidden = true; }, what ? SHOWN : Math.max(0, left)); };
  const PARTS = { coach: 'coach-voice', music: 'music' }, partOf = what => (what === PARTS.coach ? 'coach' : what === PARTS.music ? 'music' : null);
  const is = what => (partOf(what) ? Boolean(sound?.heard(partOf(what))) : !aiQuiet);
  const borrowed = createBorrowed({ set: (what, on) => { if (partOf(what)) return sound?.turn(partOf(what), on); if (what === 'microphone') return; /* kept by an app before 0.20.113 */ aiQuiet = !on; quietAI(aiQuiet); if (on) voice()?.startAI?.(); else voice()?.stopAI?.('外部 AI 連著，App 自己的 AI 先關著。連線結束會自己打開。'); } });
  // The app's own AI as it is, its talk from the moment the person agreed on, as everything else that was said (remote-diary.js).
  const earlier = new Set(), ownAI = () => { const ai = voice()?.localAI; return ai ? { ...ai, talk: (ai.talk ?? []).filter(m => !earlier.has(m.who + m.text)) } : null; };
  // The camera and the microphone are shut as the person turns this on, before anybody can come in (ChengYeh, 2026-12-27; flow/default-media.js shutOut), and again as the
  // app is opened anew with it on. `SHUT` lives as long as the app is open: the page of another course does not shut what the person has agreed to since.
  // When the AI asked last is kept the same way.
  const visit = () => { try { return window.sessionStorage; } catch { return null; } }, last = Number(visit()?.getItem(HERE)) || 0;
  let here = Date.now() - last < IDLE, fresh = Boolean(visit()) && !here; if (here) asked = last; sound?.onPerson?.(() => { for (const what of Object.values(PARTS)) borrowed.theirs(what); });
  // The app was opened anew, not a course's page loaded: no AI is there yet, so what the last one had turned off is as the person had it, at once (issue 2649).
  const newlyOpened = () => { if (!fresh) return; fresh = false; borrowed.giveBack(is); };
  let shutHere = false; const wasShut = () => { try { return shutHere || visit()?.getItem(SHUT) === 'yes'; } catch { return shutHere; } };
  const shutBoth = () => { shutHere = true; try { visit()?.setItem(SHUT, 'yes'); } catch { /* storage off */ } media()?.shutOut(); };
  const letGo = () => { shutHere = false; try { visit()?.removeItem(SHUT); } catch { /* storage off */ } media()?.letGo(); };
  const before = async () => { shutBoth(); for (let i = 0; i < 30 && media()?.shut === false; i++) await new Promise(done => window.setTimeout(done, 100)); return media()?.shut !== false; };
  const arrives = () => { try { visit()?.setItem(HERE, String(asked)); } catch { /* storage off */ } if (here) return; newlyOpened(); here = true; if (!wasShut()) shutBoth(); telling = pose()?.mediaStatus?.open || media()?.wish ? ARRIVED : HOW_TO_STOP; told = Date.now() + TOLD; takes(''); voice()?.notice?.(telling); };
  // The AI in the cloud is chosen: the phone's own is not loaded, and lets go of what it has; another choice, and it comes back where there is yoga.
  let theCloud = null; const cloudAI = on => { if (on === theCloud) return; const was = theCloud ?? cloudChosen(window); theCloud = on; keepCloudChosen(on, window); usesCloud(on); if (on) voice()?.stopAI?.(CLOUD_HAS_IT); else if (was) voice()?.startAI?.(); };
  const things = createRemoteThings({ ...mine, ask: person, changed: () => levels()?.redraw?.() });
  const giveBack = () => { talk.end(); here = false; did = -Infinity; person.drop(); try { visit()?.removeItem(HERE); } catch { /* storage off */ } return borrowed.giveBack(is); };
  // The two numbers at the top left, by their names (issue 2539: an AI that saw only 「平均 50%」 took it for them).
  const scoresNow = () => { const s = pose()?.shownScores; if (!s) return null; const n = v => (Number.isFinite(v) ? v : null), said = (name, v) => `${name} ${n(v) ?? '—'}（0 到 9）`; if (s.wrong) return { in_frame: null, like_coach: null, wrong: true, of: 9, words: '姿勢不對，沒有分數：左上角兩個都是紅色的 X' }; return { in_frame: n(s.inFrame), like_coach: n(s.match), of: 9, words: `${said('在鏡頭', s.inFrame)}，${said('像教練', s.match)}` }; };
  const poseNow = () => { const s = sensors() || {}; return { at: Date.now(), camera: pose()?.mediaStatus?.phase ?? 'off', scores: pose()?.scores ?? null, says: pose()?.summary?.message ?? null, person: s.human ?? null, coach: s.coach ?? null }; };
  const lessonBlock = (l, i) => ({ part: 'lesson', number: i + 1, id: l.id, name: l.name, english: l.english, seconds: l.duration, about: l.description, tips: l.tip, breath: l.breath, hold: l.hold, muscles: l.muscle, caution: l.caution, cue: l.poseCue, steps: (l.guidance || []).map(([at, says]) => ({ at, says })), checks: (l.checks || []).map(({ measure, min, max, say }) => ({ measure, min, max, says: say })) });
  const chunks = (part, list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => ({ part, items: list.slice(i * n, i * n + n) }));
  const packs = createRemotePacks({ open: course => window.setTimeout(() => { window.location.href = courseURL(window.location.href, course); }, SOON) });
  const body = createRemoteBody({ figure, packs, state, dispatch });
  // What is asked on the screen, as the person sees it. In a room some of it takes a thing away, shows a code of theirs or sends a picture of theirs: that stays theirs.
  const THEIRS = /拿掉|放走|移走|移除|綁定|字串|ID|上傳|(?<!不用)照片|重做|複製/;
  const question = () => {
    const l = levels(), q = l?.asks?.(); if (!q) return null; const room = l.state.phase === 'choose';
    return { ask: q.ask ?? '', acting: Boolean(q.acting), ...(q.step ? { step: q.step, of: q.steps } : {}), ...(q.ended ? { ended: true, title: q.title, points: q.points ?? null } : {}), scores: (q.meters || []).map(({ name, value, max }) => ({ name, value, max })), ...(q.warning ? { warning: q.warning } : {}),
      options: (q.options || []).map((o, i) => ({ number: i + 1, text: o.text, ...(o.side ? { note: o.side } : {}), ...(o.lacks ? { why_not: o.lacks } : {}), ...(o.lesson ? { starts_lesson: true } : {}), ...(o.tap || room && THEIRS.test(`${o.text}${o.side || ''}`) ? { person_only: true } : {}) })) };
  };
  // The picture in words, as it is this moment (screen-words.js).
  function screen() {
    const at = stage(); if (!at?.camera) return null; const l = levels()?.state, here = l && levels().inLevel() ? l.levels.find(x => x.id === l.level) : null, round = look?.now(), cat = Boolean(kittens()?.at), things = thingsOn({ scene: at.scene, camera: at.camera, extra: kittens()?.places ?? [] });
    const p = at.eyes && !cat ? at.camera.position.clone().set(at.eyes.x, at.eyes.y - .1, at.eyes.z).project(at.camera) : null, high = round ? 1.7 / (2 * round.distance * Math.tan(round.lens * Math.PI / 360)) : 0;
    const f = courseFrame(state.time), told = [['show', '正在表演。'], ['choose', '正在選。'], ['result', '這一關過了。']].find(([k]) => here && phase() === k)?.[1];
    const place = here ? `第 ${here.number} 關：${here.name}。${told || ''}` : inTown() ? '外面的小鎮。' : '瑜伽館裡，教練的瑜伽墊前。', doing = cat ? '從教練的眼睛近看一隻貓。' : inLesson() ? `課程「${COURSE.name}」，${state.playing ? '正在做' : '停在'}「${f.lesson.name}」：${f.cue}` : playMode()?.state?.doing ? `教練正在${{ walk: '走路', turn: '轉身', jump: '跳', dance: '跳舞' }[playMode().state.doing] || '動'}。` : '';
    return { words: screenWords({ place, coach: cat ? null : { name: coachName() || 'Luna', on: Boolean(p) && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1.1 && p.z < 1, x: p?.x ?? 0, turn: round?.turn ?? 0, high }, things, doing, bar: inTown() ? '' : barWords(document, here && phase() === 'show'), question: question(), menuOpen: menu.open, person: Boolean(pose()?.mediaStatus?.open) && inLesson() }),
      things: things.slice(0, 20).map(t => ({ name: t.name, where: whereOn(t.x), x: t.x, y: t.y, high: t.high, metres: t.far })) };
  }
  // 「MCP 的時候，先關閉，等人點打開」 (ChengYeh, 2026-12-27): the AI opens neither and brings no card; the coach asks the person to press.
  const please = (name, state) => { voice()?.notice?.(`要打開${name}，請按上面的${name}圖，再按「同意」。`); return { ok: true, text: `教練請使用者自己按${name}圖了。他按了、再按「同意」才會開，也可以不開；你不能代按。看 get_state 的 ${state}。` }; };
  const computer = onComputer(window), words = text => (web ? ofWeb(text) : ofDevice(text, window)); document.body?.classList?.toggle('on-web', web); document.body?.classList?.toggle('on-computer', computer); // the menu and the consent say it (src/index.html, of-phone and of-computer)
  // Its words are on the screen in a show and an MV too, over the show's own line, as long as they take to read (style.css data-ai-line).
  let unwrite = null; const written = text => { const page = document.documentElement; if (!page) return; page.dataset.aiLine = ''; window.clearTimeout(unwrite); unwrite = window.setTimeout(() => { delete page.dataset.aiLine; }, Math.max(8000, 2000 + text.length * 250)); };
  const commands = createRemoteCommands({ ...(computer || web ? { words } : {}),
    camera: () => { const image = pictureOf(video(), document, 768); if (image) takes('相機'); return image; }, pose: () => { if (pose()?.mediaStatus?.open) takes('姿勢'); return poseNow(); },
    talk: (since = 0) => { takes('說過的話'); return { at: Date.now(), talk: diary.since(since).talk }; },
    context: ({ since, next }) => {
      if (next) return pages.page(next); takes('姿勢和說過的話');
      const at = Date.now(), new_ = diary.since(since), s = app.state();
      return pages.first(at, [{ part: 'now', ...s, muscles_now: effort() || null, settings: { power_saving: button('quality').on, skeleton: box('coach-skeleton-toggle').on, body_marks: box('body-marks-toggle').on, coach_voice: Boolean(voice()?.audible), camera: Boolean(pose()?.mediaStatus?.open), microphone: Boolean(media()?.micWish) }, app_ai: ownAI(), device: { ...device(), time: new Date(at).toString() } },
        ...(since ? [] : [{ part: 'course', id: courseOf(COURSE), name: COURSE.name, movements: LESSONS.length, seconds: COURSE_DURATION }, ...LESSONS.map(lessonBlock)]),
        { part: 'pose', ...poseNow() }, ...chunks('poses', new_.poses, 60), ...chunks('talk', new_.talk, 40)]);
    },
    microphone: on => {
      if (on && call()) return { ok: false, error: CALL_NO };
      if (!on) { media()?.setMic(false); return { ok: true, text: 'App 的麥克風關了。要再打開用 set_microphone，使用者按了才開。' }; }
      if (media()?.presses) return { ok: true, text: '現在不是在上課：請使用者點一下畫面中間下方的麥克風，再點一下才關。你不能代按。' };
      if (media()?.micWish) return { ok: true, text: 'App 的麥克風已經開著。' };
return please('麥克風', 'microphone_on');
    },
    sound: (part, on) => {
      if (!sound) return { ok: false, error: '這個 App 的聲音現在不能調。' };
      for (const p of part === 'all' ? ['coach', 'music'] : [part]) borrowed.turn(PARTS[p], is(PARTS[p]), on);
      if (on && part !== 'music' && !voice()?.audible) return { ok: true, text: '打開了。教練還是不會出聲：選單裡的「教練語音回覆」關著。' };
      return { ok: true, text: `${{ coach: '教練說話', music: '音樂和音效', all: '教練說話、音樂和音效' }[part]}${on ? '打開了。' : '關了，連線結束會還原。'}` };
    },
    // Nothing is heard (issue 2532): both started anew, and in words what became of each. No switch is touched.
    restartSound: async () => {
      if (!sound?.restart) return { ok: false, error: '這個 App 的聲音現在不能調。' };
      const v = voice(), off = part => (sound.heard(part) ? null : sound.muted ? 'off' : 'off_by_ai');
      let coach = off('coach') ?? (v?.audible === false ? 'off' : null), music = off('music'); if (!coach) v?.prepareAudio?.();
      if (!music) { music = await sound.restart(); if (music === 'stopped') music = call() ? 'call' : 'needs_tap'; }
      if (!coach) coach = v?.mediaStatus?.needsGesture ? 'needs_tap' : 'ready';
      return { ok: true, data: { coach, music }, text: `${COACH_SOUND[coach]}${MUSIC_SOUND[music]}${coach === 'ready' && ['playing', 'none'].includes(music) ? '還是聽不到的話，請他看手機的音量和靜音開關。' : ''}` };
    },
    localAI: on => { if (on && theCloud) return { ok: false, error: NOT_WITH_CLOUD }; borrowed.turn('app-ai', is('app-ai'), on); return { ok: true, text: on ? 'App 自己的 AI 會打開（上課時）。' : 'App 自己的 AI 關了，連線結束會還原。' }; },
    cameraOff: () => { media()?.setCamera(false); return { ok: true, text: '相機關了。要再打開用 ask_camera_on，使用者按了才開。' }; },
    askCamera: () => (pose()?.mediaStatus?.open ? { ok: true, text: '相機已經開著。' } : please('相機', 'camera_on')),
    things, asked: () => person.now,
    lacks: () => (mine.outfits ? [] : ['get_my_things', 'ask_remove']), talks, map: () => {
      const flow = levels(), all = flow?.state.levels ?? [], doors = new Map((flow?.doors?.() ?? []).map(d => [d.id, d.spot])), me = flow?.whereOnMap?.() ?? playMode()?.state; if (!doors.size || !me) return null;
      return townMap({ me, cars: playMode()?.api.taxiCars ?? [], places: all.filter(l => doors.has(l.id)).map(l => ({ number: l.number, name: l.name, done: flow.state.done.includes(l.id), spot: doors.get(l.id) })) });
    },
    carCameras: on => Boolean(carCameras()?.show(on)),
    ready: () => Boolean(state.ready && voice()), levels, town: () => (playMode() ? { active: playMode().active, api: playMode().api } : null), inLesson, inHall, press, look, speaking,
    courses: () => COURSES.map(c => ({ id: c.id, name: c.name, current: c.id === courseOf(COURSE), lessons: c.lessons.map((id, i) => ({ number: i + 1, name: ALL_LESSONS[id].name, seconds: ALL_LESSONS[id].duration })) })),
    lesson: { dispatch, start: number => lessonPanel.start(number - 1, 'remote'), open: (course, number) => window.setTimeout(() => { window.location.href = `${courseURL(window.location.href, course)}&lesson=${number}`; }, SOON) },
    report: { fill: note => { if (!report) return { ok: false, why: '這裡沒有回報的欄位。' }; el(document, 'practice-settings').open = true; return report.fill(note); }, now: () => report?.written ?? null },
    menu: { open: () => { el(document, 'practice-settings').open = true; }, close: () => menu.close() },
    screen, settings: createRemoteMenu(document), performance: measured, body, coachFile: createRemoteCoach(), quiet: () => { voice()?.quiet(); voice()?.unquiet(); }, packs,
    cats: { list: () => kittens()?.list ?? [], go: number => Boolean(kittens()?.go(number, window.performance.now() / 1000)), leave: () => Boolean(kittens()?.leave(window.performance.now() / 1000)) },
    question, answer: number => { const q = levels()?.asks(); return q?.options[number - 1] ? levels().answer(q.options[number - 1].index) : false; },
    acted: () => { did = Date.now(); },
    say: text => { if (!talk.says(text)) voice().notice(text, { stands: true }); written(text); return voice().audible; }, wait: async (what, who) => { const r = await talk.wait(what, who); if (r.ask) takes('說過的話'); return r; }, stands,
    picture: () => pictureOf(draw(), document),
    state: () => app.state(),
  });
  const songNow = () => { const g = levels()?.game; return g?.song?.title ? { title: g.song.title, seconds: Math.round(g.trackTime ?? 0), duration: Math.round(g.song.duration ?? 0) || null } : null; };
  const app = {
    state: () => {
      const l = levels()?.state, here = l && levels().inLevel() ? l.levels.find(x => x.id === l.level) : null, frame = courseFrame(state.time), town = inTown() ? playMode().state : null;
      return { app: 'Yoga 3D City', version, ready: Boolean(state.ready), ...(computer || web ? { window_hidden: Boolean(document.hidden) } : {}), place: here ? 'level' : town ? 'town' : 'hall', coach: { name: coachName() || 'Luna', ...speaking() },
        ...(here ? { level: { number: here.number, name: here.name, phase: phase() } } : {}), ...(town ? { town: { x: +town.x.toFixed(1), z: +town.z.toFixed(1), doing: town.doing, taxi: town.ride } } : {}),
        song: songNow(),
        lesson: inLesson() ? { course: COURSE.name, number: frame.index + 1, of: LESSONS.length, name: frame.lesson.name, seconds: Math.round(state.time), duration: COURSE_DURATION, playing: Boolean(state.playing || goesOn()), speed: state.speed } : null,
        scores: scoresNow(), camera_on: Boolean(pose()?.mediaStatus?.open), microphone_on: Boolean(voice()?.mediaStatus?.active), sound: { coach: Boolean(voice()?.audible), music: Boolean(sound?.heard('music')) }, call_elsewhere: Boolean(call()), app_ai: voice()?.localAI?.phase ?? 'off',
        screen: screen()?.words ?? null, question: question(), cats: kittens()?.list ?? [], looking_at_cat: Boolean(kittens()?.at),
        view: look?.now() ?? null, menu_open: menu.open, tour_running: Boolean(levels()?.tourRunning) };
    },
  };
  const seen = () => {
    const s = app.state(), q = s.question; return { screen: { place: s.level ? `第 ${s.level.number} 關：${s.level.name}` : s.place === 'town' ? '小鎮' : '瑜伽館', phase: s.level?.phase ?? '', coach: s.coach.name, question: q?.ask ?? '', options: (q?.options ?? []).map(o => o.text), screen: s.screen ?? '' },
      lesson: s.lesson && { playing: s.lesson.playing, course: s.lesson.course, number: s.lesson.number, name: s.lesson.name, seconds: s.lesson.seconds, finished: s.lesson.seconds >= Math.round(s.lesson.duration) } };
  };
  const events = createRemoteEvents({ now: () => ({ ...seen(), speech: talks.now() }) });
  // What happened, each thing with its second, and the talk of an AI with the person through the coach (remote-log.js, remote-talk.js).
  const log = createRemoteLog({ note: (kind, line) => events.note(kind, line), read: () => {
    const l = levels()?.state, here = l && levels().inLevel() ? l.levels.find(x => x.id === l.level) : null, town = inTown() ? playMode().state : null, q = question(), song = songNow(), frame = courseFrame(state.time);
    return { place: here ? `第 ${here.number} 關「${here.name}」` : town ? '小鎮' : '瑜伽館', phase: here ? phase() : '', coach: coachName() || 'Luna', song: song && { title: song.title }, mode: levels()?.mode ?? '', hidden: Boolean(document.hidden),
      question: q?.ask && !song ? { ask: q.ask, options: q.options.map(o => o.text) } : null, lesson: inLesson() ? { course: COURSE.name, number: frame.index + 1, name: frame.lesson.name, seconds: Math.round(state.time), playing: Boolean(state.playing || goesOn()), finished: state.time >= COURSE_DURATION } : null, speed: state.speed,
      paused: [...paused()], doing: town ? (town.ride ? 'taxi' : town.doing || '') : '', camera: Boolean(pose()?.mediaStatus?.open), microphone: Boolean(media()?.micWish), voice: Boolean(voice()?.audible), music: Boolean(sound?.heard('music')) };
  } });
  const talk = createRemoteTalk({ events, talks, reloaded: here, away: () => Boolean(document.hidden) && !computer }); if (!computer) frontOf(document, window).on({ away: talk.left }); if (here) events.note('state', '頁面重新載入了');
  const http = createRemoteHttp({ commands, version, events, words, computer });
  const handle = async request => { if (!onlySetsUp(request)) { asked = Date.now(); arrives(); } /* the app's server lets in only who has the key */ const answer = await http.handle(request); if (request?.headers?.['mcp-method'] !== 'events/poll') /* every few seconds: not in the log */ onRuntime('remote', { phase: 'asked', code: `${request?.method} ${String(request?.path).split('?')[0].slice(0, 40)} ${answer.status}` }); return answer; };
  // Only an app's own side asks from outside: on the web page nobody is given a way in that has no switch.
  if (!web) window.__yoga2Remote = { handle, handleFor: (id, request) => handle(request).then(a => giveAnswer(id, a, window)), later: takeLater };
  // Nobody can come in any more: the list ends, and what was borrowed goes back. Also when an AI has asked nothing for ten minutes, and what an
  // app that was killed had not given back.
  const open = { wifi: null, cloud: null } /* null: has not said yet */, opened = (way, on) => { open[way] = on; const any = Boolean(open.wifi || open.cloud); if (!any && Object.values(open).includes(null)) return; /* the other one may be on: a page loaded for another course */ if (any && !diary.on) for (const m of voice()?.localAI?.talk ?? []) earlier.add(m.who + m.text); diary.turn(any); onOpen(any); newlyOpened(); try { if (any) window.localStorage?.setItem(LEFT_ON, 'on'); else window.localStorage?.removeItem(LEFT_ON); } catch { /* storage off */ } if (!any) letGo(); else if (!wasShut()) shutBoth(); if (!any) giveBack(); else { if (!aiQuiet) borrowed.again('app-ai'); for (const what of Object.values(PARTS)) borrowed.again(what); } };
  window.setInterval(() => {
    if (open.wifi || open.cloud) events.look();
    if ((here || borrowed.any) && Date.now() - asked > IDLE) giveBack();
    if (diary.on && state.playing && pose()?.scores) diary.pose({ lesson: courseFrame(state.time).lesson.id, second: Math.round(state.time), ...pose().scores, says: pose().summary?.message });
  }, LOOK);
  window.setInterval(() => { if (diary.on) { if (logging) { log.look(); talk.look(); } else { logging = true; log.begin(); } } else if (logging) { logging = false; log.end(); talk.end(); events.forget(); } }, LINES);
  let shown = () => {}; { const words = packs.news(); if (words) voice()?.notice(words); } // a course the AI put in, said where the page begins again
  // One on at a time (ChengYeh, 2026-12-27: 「三選一」). The web page has WebMCP in the Wi-Fi's place, and the same cloud switch over a line of the page's own.
  // From one to the other: this one's consent is asked, and when it is given the one before is shut, the camera and the microphone with it; who says no keeps the one before.
  const asks = other => async (doc, way) => { const yes = await askConsent(doc, way); if (yes && other()?.on) { await other().turn(false); await before(); } if (!yes && !open.wifi && !open.cloud) letGo(); return yes; };
  let lineSays = () => {}; const line = web ? createWebLine({ win: window, handle, agreed: AGREED, changed: () => lineSays() }) : null;
  const callOne = async (name, input) => { const { body } = await handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } }) }), said = JSON.parse(body); if (said.error) throw new Error(said.error.message); return said.result; };
  const wifiState = on => { opened('wifi', on); shown(); };
  const control = web ? setupWebMcpSwitch({ document, win: window, tools: commands.list, call: callOne, consent: asks(() => cloud), before, onRuntime, onState: wifiState }) : setupRemoteSwitch({ document, consent: asks(() => cloud), before, onRuntime, onState: wifiState });
  const cloud = setupCloudSwitch({ document, win: window, before, onRuntime, consent: asks(() => control), onState: on => opened('cloud', on), ...(web ? { ask: line.ask, begin: 'cloud-now', heard: f => { lineSays = f; } } : {}) });
  const mode = setupAIMode({ document, wifi: control, cloud, onRuntime, web, picked: () => shown() });
  const choose = () => { const card = el(document, 'ai-mode'); el(document, 'practice-settings').open = true; for (let at = card?.closest('details'); at; at = at.parentElement?.closest('details')) at.open = true; card?.scrollIntoView?.({ block: 'start' }); }; const icon = setupAIButton({ document, wifi: control, cloud, ...(web ? { choose } : {}), here: () => here && Date.now() - asked < CONNECTED, onRuntime, opened: () => { if (web) voice()?.notice?.('外部 AI 可以連進來了。'); else if (control?.on) voice()?.notice?.('外部 AI 可以連進來了。位置和 key 在右上角的選單裡。'); } });
  shown = () => { mode?.show(); icon?.show(); if (open.cloud !== null || mode?.mode === 'cloud') cloudAI(mode?.mode === 'cloud'); }; cloud?.watch(shown); window.setInterval(() => icon?.show(), LOOK);
  // The mode 「我的 LLM」 is gone (issue 2477). It used the host's line and kept the outside AI out: a phone that had it chosen does not find that AI let in instead.
  try { if (cloud && window.localStorage?.getItem(OLD_MODE) === 'on') void cloud.look().then(() => cloud.turn(false)).then(() => window.localStorage.removeItem(OLD_MODE)); } catch { /* storage off */ }
  if (!control) open.wifi = false; if (!cloud) open.cloud = false; shown();
  el(document, 'practice-settings')?.addEventListener('toggle', () => { if (menu.open) { void control?.look(); if (!web || mode?.mode === 'cloud') void cloud?.look(); /* the host is asked only by who looks at that choice */ } }); // another Wi-Fi since: the address as it is now
  return { http, commands, control, cloud, said: (who, words) => { diary.said(who, words); if (who === 'coach' && diary.on && words) talk.coach(words); }, talk: { get listens() { return diary.on && talk.listens; }, hears: talk.hears, heard: (words, by) => { if (diary.on) talk.heard(words, by); }, paused: log.paused }, /** The AI has her do things: nobody touches the phone, and a phone that locks ends the line (issue 2651). */ acting: () => Date.now() - did < STAYS };
}
