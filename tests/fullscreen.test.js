import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupFullscreen } from '../src/devices/display/fullscreen.js';
function harness(request) {
  const events={},windowEvents={},classes=new Set(),changes=[],scrolls=[];let restored=0;
  const button={textContent:'全螢幕',attrs:{},addEventListener:(name,fn)=>events.click=fn,setAttribute(k,v){this.attrs[k]=v;}};
  const studio={attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
  if(request)studio.requestFullscreen=request;
  const document={body:{classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}}},activeElement:{focus:()=>restored++},querySelector:()=>studio,getElementById:()=>button,addEventListener:(name,fn)=>events[name]=fn};
  const window={scrollX:0,scrollY:320,scrollTo:(...xy)=>scrolls.push(xy),addEventListener:(name,fn)=>windowEvents[name]=fn};
  const api=setupFullscreen({document,window,onChange:v=>changes.push(v)});
  return {api,document,studio,button,events,windowEvents,classes,changes,scrolls,get restored(){return restored;},click:()=>events.click()};
}
test('iPhone fallback enters viewport fullscreen without a native API, then restores scroll and focus',()=>{
  const h=harness();h.click();assert.equal(h.api.active,true);assert.ok(h.classes.has('practice-fullscreen'));assert.equal(h.button.textContent,'退出全螢幕');assert.equal(h.button.attrs['aria-pressed'],'true');
  h.click();assert.equal(h.api.active,false);assert.equal(h.classes.size,0);assert.deepEqual(h.scrolls,[[0,320]]);assert.equal(h.restored,1);assert.deepEqual(h.changes,[true,false]);
});
test('native fullscreen is requested by the click; browser Escape exits viewport mode too',async()=>{
  let requests=0;const h=harness(()=>{requests++;return Promise.resolve();});
  h.click();assert.equal(requests,1);h.document.fullscreenElement=h.studio;h.events.fullscreenchange();
  h.document.fullscreenElement=null;h.events.fullscreenchange();assert.equal(h.api.active,false);assert.deepEqual(h.changes,[true,false]);
});
test('rejected or throwing native fullscreen keeps a working viewport fallback',async()=>{
  for(const request of [()=>Promise.reject(Error('unsupported')),()=>{throw Error('unsupported');}]){
    const h=harness(request);h.click();await Promise.resolve();await Promise.resolve();assert.equal(h.api.active,true);h.events.keydown({key:'Escape'});assert.equal(h.api.active,false);
  }
});
test('leaving explicitly exits owned native fullscreen without affecting another element',async()=>{
  const h=harness();let exits=0;h.document.exitFullscreen=async()=>exits++;
  h.click();h.document.fullscreenElement=h.studio;h.api.exit();assert.equal(exits,1);
  h.click();h.document.fullscreenElement={};h.api.exit();assert.equal(exits,1);
});
test('background exit and a late native entry cannot leave an unwanted fullscreen session',async()=>{
  let resolve;const h=harness(()=>new Promise(r=>resolve=r));let exits=0;h.document.exitFullscreen=async()=>exits++;
  h.click();h.windowEvents.pagehide();assert.equal(h.api.active,false);
  h.document.fullscreenElement=h.studio;resolve();await Promise.resolve();assert.equal(exits,1);assert.equal(h.classes.size,0);
});
test('standard mode: opens in fullscreen; the first tap asks the browser for real fullscreen once',()=>{
  let requests=0;const listeners={};
  const button={textContent:'全螢幕',attrs:{},addEventListener(){},setAttribute(k,v){this.attrs[k]=v;}},studio={attrs:{},setAttribute(k,v){this.attrs[k]=v;},requestFullscreen:()=>{requests++;return Promise.resolve();}};
  const classes=new Set(),document={body:{classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}}},querySelector:()=>studio,getElementById:()=>button,
    addEventListener:(name,fn)=>{listeners[name]=fn;},removeEventListener:(name,fn)=>{if(listeners[name]===fn)delete listeners[name];}};
  const api=setupFullscreen({document,window:{scrollX:0,scrollY:0,scrollTo(){},addEventListener(){}},startActive:true});
  assert.equal(api.active,true);assert.ok(classes.has('practice-fullscreen'));assert.equal(button.textContent,'退出全螢幕');assert.equal(requests,0);
  listeners.pointerdown();assert.equal(requests,1);assert.equal(listeners.pointerdown,undefined);
  const app=setupFullscreen({document,window:{scrollX:0,scrollY:0,scrollTo(){},addEventListener(){}},startActive:true,nativeOnFirstTap:false});
  assert.equal(app.active,true);assert.equal(listeners.pointerdown,undefined);
});
test('full screen is the one mode: the button only toggles the browser bars, Escape never leaves full screen', () => {
  const listeners={};let requests=0,exits=0;
  const button={textContent:'',attrs:{},addEventListener:(n,fn)=>{listeners.click=fn;},setAttribute(k,v){this.attrs[k]=v;}};
  const studio={attrs:{},setAttribute(k,v){this.attrs[k]=v;},requestFullscreen:()=>{requests++;return Promise.resolve();}};
  const classes=new Set(),document={body:{classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}}},querySelector:()=>studio,getElementById:()=>button,
    addEventListener:(n,fn)=>{(listeners[n]||=[]).push(fn);},removeEventListener(){},exitFullscreen:()=>{exits++;return Promise.resolve();}};
  const api=setupFullscreen({document,window:{scrollX:0,scrollY:0,scrollTo(){},addEventListener(){}},startActive:true,only:true,nativeOnFirstTap:false});
  assert.equal(api.active,true);assert.ok(classes.has('practice-fullscreen'));assert.equal(button.hidden,false);assert.equal(button.textContent,'全螢幕');
  listeners.click();assert.equal(requests,1);
  document.fullscreenElement=studio;listeners.fullscreenchange.forEach(fn=>fn());assert.equal(button.textContent,'退出全螢幕');
  listeners.click();assert.equal(exits,1);
  document.fullscreenElement=null;listeners.fullscreenchange.forEach(fn=>fn());assert.equal(button.textContent,'全螢幕');assert.ok(classes.has('practice-fullscreen'));
  const app=setupFullscreen({document,window:{scrollX:0,scrollY:0,scrollTo(){},addEventListener(){}},startActive:true,only:true,native:false});
  assert.equal(app.active,true);assert.equal(button.hidden,true);
});
// The person on Android Chrome, 2026-12-13: 「也不是全螢幕」: the browser's bars stayed (the 全螢幕 button is in the … menu).
test('full screen only: the first tap anywhere also hides the browser bars; not in the apps', () => {
  const make = native => {
    const docEvents = {}; let requests = 0;
    const button = { attrs: {}, addEventListener() {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const studio = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, requestFullscreen: () => { requests++; return Promise.resolve(); } };
    const document = { body: { classList: { toggle() {} } }, querySelector: () => studio, getElementById: () => button,
      addEventListener: (n, fn) => { (docEvents[n] ||= []).push(fn); }, removeEventListener: (n, fn) => { docEvents[n] = (docEvents[n] || []).filter(f => f !== fn); } };
    setupFullscreen({ document, window: { addEventListener() {} }, startActive: true, only: true, native, nativeOnFirstTap: native });
    return { docEvents, get requests() { return requests; } };
  };
  const web = make(true);
  assert.ok(!web.docEvents.pointerdown, 'pointerdown comes before the activation');
  web.docEvents.click[0]({ isTrusted: false }); assert.equal(web.requests, 0, 'issue 2150: a press the page makes itself is no tap');
  web.docEvents.touchend[0](); assert.equal(web.requests, 1);
  assert.equal(web.docEvents.touchend.length + web.docEvents.click.length, 0, 'asked once');
  const app = make(false); assert.ok(!app.docEvents.touchend);
});
test('issue 865: while the 3D fills the screen the page under it is one screen high, html and body both: nothing to pull', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /html:has\(body\.practice-fullscreen\)\{overflow:hidden/); assert.match(css, /body\.practice-fullscreen\{position:fixed;inset:0;overflow:hidden/);
});
