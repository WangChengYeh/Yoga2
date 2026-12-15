import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSavedCoach, setupCoachPanel } from '../src/coach/model/coach-glb.js';

function fakeDocument() {
  const els = {};
  const el = id => els[id] ||= { id, value: '', hidden: false, textContent: '', files: null, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } };
  for (const id of ['coach-glb', 'coach-reset', 'coach-glb-status']) el(id);
  return { els, getElementById: id => els[id] || null };
}
const memoryStore = () => { let saved = null; return { saved: () => saved, load: async () => saved, save: async (glb, name) => { saved = { glb, name }; }, remove: async () => { saved = null; } }; };

test('a chosen coach GLB is checked first, kept only if it passes, then used on the next visit', async () => {
  const doc = fakeDocument(), store = memoryStore(); let reloads = 0;
  const load = async ({ glb }) => { if ((await glb.text()) === 'bad') throw new Error('骨架不相容'); return { model: true }; };
  setupCoachPanel({ document: doc, store, load, reload: () => reloads++ });
  assert.match(doc.els['coach-glb-status'].textContent, /Luna/); assert.equal(doc.els['coach-reset'].hidden, true);
  doc.els['coach-glb'].files = [new File(['bad'], 'bad.glb')]; await doc.els['coach-glb'].listeners.change();
  assert.match(doc.els['coach-glb-status'].textContent, /不能用這個檔案：骨架不相容/); assert.equal(store.saved(), null); assert.equal(reloads, 0);
  doc.els['coach-glb'].files = [new File(['ok'], 'mine.glb')]; await doc.els['coach-glb'].listeners.change();
  assert.equal(store.saved().name, 'mine.glb'); assert.equal(reloads, 1);
  const saved = await loadSavedCoach({ store, load: async p => ({ from: p.name }) });
  assert.deepEqual({ ...saved, glb: undefined }, { model: { from: 'mine.glb' }, name: 'mine.glb', glb: undefined });
  assert.equal(saved.glb, store.saved().glb, 'the saved GLB, for her pictures after a lost context (issue 652)');
  const again = fakeDocument(); setupCoachPanel({ document: again, store, load, reload: () => reloads++, current: 'mine.glb' });
  assert.equal(again.els['coach-reset'].hidden, false);
  await again.els['coach-reset'].listeners.click(); assert.equal(store.saved(), null); assert.equal(reloads, 2);
  assert.equal(await loadSavedCoach({ store }), null);
});
