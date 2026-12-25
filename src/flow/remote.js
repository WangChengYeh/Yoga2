// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2271): the page's side of the app's server, put together: the switch in the menu
// (devices/platform/remote-switch.js), the commands (remote-commands.js) and the answers (remote-http.js). Loaded only in an app that has the
// server. The native side calls window.__yoga2Remote.handle(request); an app whose WebView cannot wait for a promise (Android) calls
// handleFor(id, request) and gets it back by its number (remote-switch.js giveAnswer).
import { COURSE, COURSES, ALL_LESSONS, COURSE_DURATION, LESSONS, courseFrame, courseOf, courseURL } from '../coach/lesson/course.js?v=0.20.56';
import { el } from '../devices/display/dom.js?v=0.20.56';
import { setupRemoteSwitch, giveAnswer } from '../devices/platform/remote-switch.js?v=0.20.56';
import { createRemoteCommands } from './remote-commands.js?v=0.20.56';
import { createRemoteHttp } from './remote-http.js?v=0.20.56';

const BEHIND = '#e6efe4', // the hall's 3D has no background of its own: the page's colour behind it, not a JPEG's black
  WIDEST = 1024, SOON = 400; // the picture's longer side; ms the answer gets to leave before another course's page loads
/** The 3D as a JPEG: drawn and read in one go (the canvas keeps nothing after its turn). */
export function pictureOf(canvas, document, widest = WIDEST) {
  if (!canvas?.width) return null;
  const by = Math.min(1, widest / Math.max(canvas.width, canvas.height)), small = document.createElement('canvas');
  small.width = Math.round(canvas.width * by); small.height = Math.round(canvas.height * by);
  const paper = small.getContext('2d'); paper.fillStyle = BEHIND; paper.fillRect(0, 0, small.width, small.height); paper.drawImage(canvas, 0, 0, small.width, small.height);
  return { mime: 'image/jpeg', base64: small.toDataURL('image/jpeg', .85).split(',')[1] };
}

/** state: the playback; levels(), playMode(), voice(): read when asked (they load late); draw() → the stage's canvas just drawn, or null; view(side): the lesson's views. */
export function setupRemote({ document, window, version, state, dispatch, lessonPanel, menu, levels, playMode, voice, view, draw, coachName = () => null, onRuntime = () => {} }) {
  const inTown = () => Boolean(playMode()?.active()) && !levels()?.inLevel(), inHall = () => !playMode()?.active() && !levels()?.inLevel() && !levels()?.tourRunning;
  const phase = () => levels()?.state.phase ?? 'map', inLesson = () => state.ready && (levels()?.inLevel() ? phase() === 'lesson' : !inTown());
  const press = id => el(document, id)?.click();
  const button = id => ({ on: el(document, id)?.getAttribute('aria-pressed') === 'true', press: () => press(id) }), box = id => ({ on: Boolean(el(document, id)?.checked), press: () => press(id) });
  const speaking = () => ({ speaking: Boolean(voice()?.speaking), waiting: Boolean(voice()?.linesWaiting) });
  const commands = createRemoteCommands({
    ready: () => Boolean(state.ready && voice()), levels, town: () => (playMode() ? { active: playMode().active, api: playMode().api } : null), inLesson, inHall, press, view, speaking,
    courses: () => COURSES.map(c => ({ id: c.id, name: c.name, current: c.id === courseOf(COURSE), lessons: c.lessons.map((id, i) => ({ number: i + 1, name: ALL_LESSONS[id].name, seconds: ALL_LESSONS[id].duration })) })),
    lesson: { dispatch, start: number => lessonPanel.start(number - 1, 'remote'), open: (course, number) => window.setTimeout(() => { window.location.href = `${courseURL(window.location.href, course)}&lesson=${number}`; }, SOON) },
    menu: { open: () => { el(document, 'practice-settings').open = true; }, close: () => menu.close() },
    option: name => ({ power_saving: button('quality'), skeleton: box('coach-skeleton-toggle'), body_marks: box('body-marks-toggle') })[name],
    say: text => { voice().notice(text); return voice().audible; },
    picture: () => pictureOf(draw(), document),
    state: () => {
      const l = levels()?.state, here = l && levels().inLevel() ? l.levels.find(x => x.id === l.level) : null, frame = courseFrame(state.time), town = inTown() ? playMode().state : null;
      return { app: 'Yoga 3D City', version, ready: Boolean(state.ready), place: here ? 'level' : town ? 'town' : 'hall', coach: { name: coachName() || 'Luna', ...speaking() },
        ...(here ? { level: { number: here.number, name: here.name, phase: phase() } } : {}), ...(town ? { town: { x: +town.x.toFixed(1), z: +town.z.toFixed(1), doing: town.doing, taxi: town.ride } } : {}),
        lesson: inLesson() ? { course: COURSE.name, number: frame.index + 1, of: LESSONS.length, name: frame.lesson.name, seconds: Math.round(state.time), duration: COURSE_DURATION, playing: Boolean(state.playing), speed: state.speed } : null,
        menu_open: menu.open, tour_running: Boolean(levels()?.tourRunning) };
    },
  });
  const http = createRemoteHttp({ commands, version });
  const handle = async request => { const answer = await http.handle(request); onRuntime('remote', { phase: 'asked', code: `${request?.method} ${String(request?.path).split('?')[0].slice(0, 40)} ${answer.status}` }); return answer; };
  window.__yoga2Remote = { handle, handleFor: (id, request) => handle(request).then(a => giveAnswer(id, a, window)) };
  const control = setupRemoteSwitch({ document, onRuntime });
  el(document, 'practice-settings')?.addEventListener('toggle', () => { if (menu.open) void control?.look(); }); // another Wi-Fi since: the address as it is now
  return { http, commands, control };
}
