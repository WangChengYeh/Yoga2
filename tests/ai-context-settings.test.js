import test from 'node:test';
import assert from 'node:assert/strict';
import {contextPreference,normalizeContextWindow,defaultContextWindow} from '../src/devices/ai/context-settings.js';
test('context defaults to 2K on the web, remembers 16K, and rejects unsupported or malformed stored values',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const p=contextPreference(()=>storage);assert.equal(p.value,2048);p.set(16384);assert.equal(contextPreference(()=>storage).value,16384);p.set(4096);assert.equal(contextPreference(()=>storage).value,4096);
 for(const v of ['bad',8192,0,null,Infinity])assert.equal(normalizeContextWindow(v),2048);
});
test('blocked storage leaves a working in-memory choice and cannot break startup',()=>{
 const p=contextPreference(()=>{throw Error('blocked');});assert.equal(p.value,2048);p.set(16384);assert.equal(p.value,16384);assert.equal(p.persistent,false);
});
test('upgrading resets old 4K or 16K preferences to the new default, then remembers new choices',()=>{
 const data=new Map([['yoga2.ai.context-window.v1','16384']]),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const p=contextPreference(()=>storage);assert.equal(p.value,2048);p.set(4096);assert.equal(contextPreference(()=>storage).value,4096);p.set(1024);assert.equal(contextPreference(()=>storage).value,1024);
});
test('every app starts at 4K, the web page at 2K', async () => {
  for (const [app, size] of [['ios', 4096], ['android', 4096], ['mac', 4096], ['windows', 4096]]) {
    globalThis.window = { __yoga2App: app };
    const m = await import(`../src/devices/ai/context-settings.js?${app}`);
    assert.equal(m.DEFAULT_CONTEXT_WINDOW, size, app); assert.equal(m.contextPreference(() => null).value, size, app);
  }
  delete globalThis.window;
  const web = await import('../src/devices/ai/context-settings.js?web');
  assert.equal(web.DEFAULT_CONTEXT_WINDOW, 2048);
});
test('issue 372: the iPhone web page starts the AI at 1K (the 3D needs the rest), apps at 4K, other web at 2K',()=>{
 const ua=s=>({navigator:{userAgent:s,maxTouchPoints:5}});
 assert.equal(defaultContextWindow(ua('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)')),1024);
 assert.equal(defaultContextWindow(ua('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')),1024); // iPad asks for the desktop site
 assert.equal(defaultContextWindow({navigator:{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',maxTouchPoints:0}}),2048);
 assert.equal(defaultContextWindow(ua('Mozilla/5.0 (Linux; Android 15)')),2048);
 assert.equal(defaultContextWindow({__yoga2App:true,...ua('iPhone')}),4096);
});
