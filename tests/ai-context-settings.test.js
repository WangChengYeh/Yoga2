import test from 'node:test';
import assert from 'node:assert/strict';
import {contextPreference,normalizeContextWindow} from '../src/ai-context-settings.js';
test('context defaults to 1K, remembers 16K, and rejects unsupported or malformed stored values',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const p=contextPreference(()=>storage);assert.equal(p.value,1024);p.set(16384);assert.equal(contextPreference(()=>storage).value,16384);p.set(4096);assert.equal(contextPreference(()=>storage).value,4096);
 for(const v of ['bad',8192,0,null,Infinity])assert.equal(normalizeContextWindow(v),1024);
});
test('blocked storage leaves a working in-memory choice and cannot break startup',()=>{
 const p=contextPreference(()=>{throw Error('blocked');});assert.equal(p.value,1024);p.set(16384);assert.equal(p.value,16384);assert.equal(p.persistent,false);
});
test('upgrading resets old 4K or 16K preferences to the new 1K default, then remembers new choices',()=>{
 const data=new Map([['yoga2.ai.context-window.v1','16384']]),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const p=contextPreference(()=>storage);assert.equal(p.value,1024);p.set(4096);assert.equal(contextPreference(()=>storage).value,4096);p.set(1024);assert.equal(contextPreference(()=>storage).value,1024);
});
test('phones start at 2K, laptops at 4K, the web page at 1K', async () => {
  for (const [app, size] of [['ios', 2048], ['android', 2048], ['mac', 4096], ['windows', 4096]]) {
    globalThis.window = { __yoga2App: app };
    const m = await import(`../src/ai-context-settings.js?${app}`);
    assert.equal(m.DEFAULT_CONTEXT_WINDOW, size, app); assert.equal(m.contextPreference(() => null).value, size, app);
  }
  delete globalThis.window;
  const web = await import('../src/ai-context-settings.js?web');
  assert.equal(web.DEFAULT_CONTEXT_WINDOW, 1024);
});
