// 裝置・AI 準備好，本人按 (docs/REMOTE.md, issue 2477). ChengYeh, 2026-12-26: what only the person may do (the camera on, something of theirs taken away) an
// AI may ask for: the phone says in plain words what would happen, and it happens by the person's own finger. One question at a time; the AI is told whether it
// was pressed, refused, or still waits, and has no command that presses.
import { el } from '../display/dom.js?v=0.20.112';
const SOON = 600; // ms: a finger already on its way to something else does not answer a question that has only just come
/** not(): the person said no. → { ask({ about, title, words, yes, does, not }) → { ok, why }, now → { about, state: 'waiting' | 'yes' | 'no' | 'gone' | 'failed', says } or null, drop() } */
export function createAskPerson({ document, now = () => Date.now(), onRuntime = () => {} }) {
  const $ = id => el(document, id), box = $('ask-person'), yes = $('ask-person-yes'), no = $('ask-person-no'); let last = null, since = 0;
  const shut = () => { if (yes) yes.onclick = null; if (no) no.onclick = null; if (box) { box.oncancel = null; if (box.close) box.close(); else box.removeAttribute('open'); } };
  const end = (state, says = '') => { last = { about: last.about, state, says }; shut(); onRuntime('ask-person', { phase: state, code: last.about }); };
  const theirs = event => event?.isTrusted !== false && now() - since >= SOON; // a press made by a program is nobody's
  return {
    ask({ about, title, words, yes: label, does, not = () => {} }) {
      if (!box || !yes || !no) return { ok: false, why: '這裡不能問使用者。' };
      if (last?.state === 'waiting') return { ok: false, why: '上一個問題還在等使用者按，先等結果。' };
      last = { about, state: 'waiting', says: '' }; since = now(); $('ask-person-title').textContent = title; $('ask-person-words').textContent = words; yes.textContent = label;
      yes.onclick = async event => {
        if (!theirs(event) || last.state !== 'waiting') return;
        end('yes'); const asked = last; // at once: the camera opens only in the press itself
        try { const says = await does(); if (last === asked && says) last = { ...last, says }; } catch (error) { if (last === asked) last = { ...last, state: 'failed', says: String(error?.message || error).slice(0, 120) }; }
      };
      no.onclick = event => { if (event?.isTrusted !== false) { end('no'); not(); } }; box.oncancel = event => { event.preventDefault?.(); end('no'); not(); };
      if (box.showModal) box.showModal(); else box.setAttribute('open', ''); $('ask-person-title').focus?.({ preventScroll: true }); box.scrollTop = 0;
      onRuntime('ask-person', { phase: 'waiting', code: about }); return { ok: true };
    },
    get now() { return last && { ...last }; },
    /** The AI is gone: its question goes with it. */
    drop() { if (last?.state === 'waiting') end('gone'); },
  };
}
