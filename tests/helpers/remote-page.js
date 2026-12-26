// A page of the app with 「讓 AI 操作」 on it, for the tests of flow/remote.js: the real switches of the camera and the microphone.
import { setupRemote } from '../../src/flow/remote.js';
import { setupDefaultMedia } from '../../src/flow/default-media.js';
import { mediaWishStore, MIC_KEY } from '../../src/devices/platform/media-wish.js';

export const settle = () => new Promise(r => setTimeout(r, 5));
/** A page of the app: storage and the native switches live over a load of it. */
export function page({ kept, native, call = () => false, sound = null, levels = () => null, visit, pose = () => null, playMode = () => null }) {
  const storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { hidden: true, textContent: '', dataset: {}, on: {}, setAttribute() {}, getAttribute() {}, addEventListener(t, f) { this.on[t] = f; }, click() { this.on.click?.(); } }); return nodes.get(id); };
  const ask = async m => (m.do.startsWith('cloud-') ? { offered: true, on: native.cloud, paired: true, up: native.cloud } : { on: native.wifi });
  const looks = [], window = { webkit: { messageHandlers: { yoga2Remote: { postMessage: ask } } }, addEventListener() {}, setInterval: f => { looks.push(f); }, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; } /* a line that stays 12 s does not hold the test up as long */, clearTimeout, sessionStorage: visit };
  const document = { hidden: false, defaultView: window, body: { classList: { toggle() {} } }, getElementById: node, addEventListener() {} }, cam = { open: false, phase: 'idle' }, mic = { active: false, phase: 'off' };
  const media = setupDefaultMedia({ document, wishStore: mediaWishStore(() => storage, undefined, false), micStore: mediaWishStore(() => storage, MIC_KEY), setInterval: () => null, camera: { mediaStatus: cam, async start() { cam.open = true; }, stop() { cam.open = false; } }, voice: { mediaStatus: mic, enableListening() { mic.active = true; }, disableListening() { mic.active = false; } } });
  const said = [], told = [], remote = setupRemote({ document, window, version: '1', state: { ready: true, time: 0 }, dispatch() {}, lessonPanel: {}, menu: { open: false, close() {} }, levels, playMode, voice: () => ({ startAI: () => said.push('AI on'), stopAI: () => said.push('AI off'), notice: text => told.push(text) }), view() {}, draw: () => null, media: () => media, call, sound, pose });
  return { remote, media, cam, mic, said, told, node, window, looks, press: id => node(id).click() };
}
