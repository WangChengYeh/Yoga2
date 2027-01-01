// A page of the app with 「讓 AI 操作」 on it, for the tests of flow/remote.js: the real switches of the camera and the microphone.
import { setupRemote } from '../../src/flow/remote.js';
import { leftOn } from '../../src/devices/platform/remote-switch.js';
import { setupDefaultMedia } from '../../src/flow/default-media.js';
import { createAskPerson } from '../../src/devices/platform/ask-person.js';
import { createSoundSession } from '../../src/devices/platform/sound-session.js';
import { mediaWishStore, MIC_KEY, ASK_KEYS } from '../../src/devices/platform/media-wish.js';

let person_later = 0; // the card counts a press only some time after it came
export const settle = () => new Promise(r => setTimeout(r, 5));
/** A page of the app: storage and the native switches live over a load of it. */
export function page({ kept, native, call = () => false, sound = null, levels = () => null, visit, system = 'yes' /* what the phone's own question is answered */, pose = () => null, playMode = () => null, navigator /* { audioSession }: a browser's, whose sound the page has to share (sound-session.js) */ }) {
  const storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { hidden: true, textContent: '', dataset: {}, on: {}, setAttribute() {}, removeAttribute() {}, getAttribute() {}, addEventListener(t, f) { this.on[t] = f; }, click() { this.on.click?.(); } }); return nodes.get(id); };
  const ask = async m => { native.asked?.(m.do); return (m.do.startsWith('cloud-') ? { offered: true, on: native.cloud, paired: true, up: native.cloud } : { on: native.wifi }); };
  const looks = [], window = { webkit: { messageHandlers: { yoga2Remote: { postMessage: ask } } }, addEventListener() {}, setInterval: f => { looks.push(f); }, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; } /* a line that stays 12 s does not hold the test up as long */, clearTimeout, sessionStorage: visit };
  if (navigator) window.navigator = navigator; const session = navigator ? createSoundSession({ window }) : null;
  const document = { hidden: false, defaultView: window, body: { classList: { toggle() {} } }, getElementById: node, addEventListener() {} }, cam = { open: false, phase: 'idle' }, mic = { active: false, phase: 'off' };
  Object.defineProperty(window, 'localStorage', { value: storage }); const gave = [], asked = [], person = createAskPerson({ document, now: () => Date.now() + (person_later += 1000) }), store = key => mediaWishStore(() => storage, key, false), media = setupDefaultMedia({ document, askPerson: person, micOn: on => session?.listens(on), stopsOthers: () => Boolean(navigator), micOff: now => gave.push(now), startsShut: () => leftOn(window), asks: { camera: store(ASK_KEYS.camera), mic: store(ASK_KEYS.mic) }, wishStore: mediaWishStore(() => storage), micStore: mediaWishStore(() => storage, MIC_KEY), askSystem: what => { asked.push(what); return Promise.resolve(system); }, setInterval: () => null, camera: { mediaStatus: cam, async start() { cam.open = true; }, stop() { cam.open = false; } }, voice: { mediaStatus: mic, enableListening() { mic.active = true; mic.openedAs = navigator?.audioSession.type; }, disableListening() { mic.active = false; } } });
  const said = [], told = [], remote = setupRemote({ document, window, person, version: '1', state: { ready: true, time: 0 }, dispatch() {}, lessonPanel: {}, menu: { open: false, close() {} }, levels, playMode, voice: () => ({ startAI: () => said.push('AI on'), stopAI: () => said.push('AI off'), notice: text => told.push(text) }), view() {}, draw: () => null, media: () => media, call, sound, pose });
  return { gave, asked, remote, media, cam, mic, said, told, node, window, looks, press: id => node(id).click(), card: () => (person.now?.state === 'waiting' ? node('ask-person-title').textContent : null), answer: yes => node(yes ? 'ask-person-yes' : 'ask-person-no').onclick({ isTrusted: true }) };
}
