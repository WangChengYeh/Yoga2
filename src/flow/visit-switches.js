import { frontOf } from '../devices/display/front.js?v=0.20.120';
import { el } from '../devices/display/dom.js?v=0.20.120';
// Another course is another page (coach/lesson/course.js courseURL), and so is an update: what the person switched in this visit goes along.
// Someone who had turned 帶練語音 off, or slowed the lesson down, heard her again at full speed in the next course. In this tab only: a new visit starts as always.
// A phone keeps a tab for days and opens it again with what it stored: only a page left less than VISIT_GAP ago is the same visit, and what was read is
// taken away, for a tab the phone drops tells nobody it goes (the switches of the course before came back the next day).
export const VISIT_KEY = 'yoga2.visit.switches', BOXES = Object.freeze(['guidance-toggle', 'voice-output', 'auto-frame', 'coach-skeleton-toggle']), VISIT_GAP = 10 * 60000;
export function keepSwitches({ document, window, state, dispatch, storage, now = () => Date.now() }) {
  let store = storage; try { store ??= window.sessionStorage; } catch { return; } if (store?.lasts === false) return;
  let was = null; try { was = JSON.parse(store.getItem(VISIT_KEY)); store.removeItem?.(VISIT_KEY); } catch { /* none, or not ours */ }
  if (was && Math.abs(now() - was.at) < VISIT_GAP) {
    for (const id of BOXES) { const box = el(document, id); if (box && !box.disabled && typeof was[id] === 'boolean' && box.checked !== was[id]) { box.checked = was[id]; box.dispatchEvent(new window.Event('change', { bubbles: true })); } }
    if (was.quality === true && !state.powerSaving) el(document, 'quality')?.click();
    if ([.25, .5, 1.5].includes(was.speed)) dispatch({ type: 'speed', speed: was.speed, by: 'visit' });
  }
  frontOf(document, window).on({ gone() { try { store.setItem(VISIT_KEY, JSON.stringify({ at: now(), ...Object.fromEntries(BOXES.map(id => [id, Boolean(el(document, id)?.checked)])), quality: Boolean(state.powerSaving), speed: state.speed })); } catch { /* full or blocked */ } } });
}
