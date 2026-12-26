import test from 'node:test';
import assert from 'node:assert/strict';
import {setupRuntimeLog,startedBy} from '../src/logs/runtime-log.js';
import { readFileSync } from 'node:fs';
function harness(initial){const values=new Map(initial?[['yoga2.runtime.v1',initial]]:[]),events={},docEvents={};let writes=0;const storage={getItem:k=>values.get(k),setItem:(k,v)=>{writes++;values.set(k,v);}};const win={location:{href:'https://example.test/Yoga2/'},addEventListener:(t,f)=>events[t]=f,removeEventListener:t=>delete events[t]};const doc={hidden:false,addEventListener:(t,f)=>docEvents[t]=f,removeEventListener:t=>delete docEvents[t]};const log=setupRuntimeLog({win,doc,getStorage:()=>storage,now:()=> '2026-11-22T01:02:03Z',setTimer:fn=>{fn();return 0;}});return {log,events,docEvents,values,doc,get writes(){return writes;}};}
test('runtime ring is bounded, deduplicates progress, and persists no arbitrary fields or error text',()=>{
 const h=harness();for(let i=0;i<100;i++)h.log.record('ai',{phase:'loading',question:'private',rgba:[1]});assert.equal(h.writes,2);
 h.events.error({type:'error',error:new Error('private https://example.test/file.js?token=secret out of memory'),filename:'https://cdn.test/app.js?token=secret',lineno:8,colno:3});
 const error=h.log.diagnostics.current.events.at(-1);assert.equal(error.hint,'memory-allocation-text');assert.equal(error.source,'app.js');assert.equal(error.line,8);
 for(let i=0;i<400;i++)h.log.record('phase'+i);assert.equal(h.log.diagnostics.current.events.length,300);assert.doesNotMatch([...h.values.values()].join(''),/private|secret|rgba|question/);h.log.dispose();
});
test('unclean previous session survives reload as evidence but is explicitly not a crash verdict',()=>{
 const first=harness();first.log.record('webgl-context-lost');const saved=first.values.get('yoga2.runtime.v1');const next=harness(saved);
 assert.equal(next.log.diagnostics.previousSessionUnclean,true);assert.equal(next.log.diagnostics.previous.events.at(-1).type,'webgl-context-lost');assert.match(next.log.diagnostics.note,/does not prove a crash/);
 first.log.dispose();next.log.dispose();
});
test('background/pagehide mark inactive, foreground/pageshow resume and disposal removes listeners',()=>{
 const h=harness();h.doc.hidden=true;h.docEvents.visibilitychange();assert.equal(JSON.parse(h.values.get('yoga2.runtime.v1')).active,false);
 h.doc.hidden=false;h.docEvents.visibilitychange();assert.equal(JSON.parse(h.values.get('yoga2.runtime.v1')).active,true);h.events.pagehide();assert.equal(JSON.parse(h.values.get('yoga2.runtime.v1')).active,false);
 h.events.pageshow();assert.equal(h.log.diagnostics.current.active,true);h.log.dispose();assert.equal(Object.keys(h.events).length,0);assert.equal(Object.keys(h.docEvents).length,0);
});
test('denied/corrupt storage cannot break app startup, and previous data is sanitized again',()=>{
 const win={addEventListener(){},removeEventListener(){}},doc={hidden:false,addEventListener(){},removeEventListener(){}};
 const denied=setupRuntimeLog({win,doc,getStorage:()=>{throw new Error('denied');}});assert.equal(denied.diagnostics.persistence,false);denied.record('test');denied.dispose();
 const corrupt=harness('{bad');assert.equal(corrupt.log.diagnostics.previous,null);corrupt.log.dispose();
 const hostile=harness(JSON.stringify({schema:1,version:'0.9.1',active:true,events:[{type:'js-error',at:'now',phase:'test',message:'secret',stack:'private',rgba:[1]}]}));assert.doesNotMatch(JSON.stringify(hostile.log.diagnostics.previous),/secret|private|rgba|message/);hostile.log.dispose();
});
test('unhandled rejection only records safe error category and filename, never prompt content',()=>{
 const h=harness();h.events.unhandledrejection({type:'unhandledrejection',reason:new TypeError('user private question fetch failed')});const event=h.log.diagnostics.current.events.at(-1);
 assert.equal(event.type,'unhandled-rejection');assert.equal(event.name,'TypeError');assert.equal(event.hint,'network-text');assert.doesNotMatch(JSON.stringify(h.log.diagnostics),/private question/);h.log.dispose();
});
test('context mode and null active/loading survive persistent logs and previous-session restoration',()=>{
 const h=harness();h.log.record('ai',{phase:'loading',selected:4096,loading:4096,active:null});h.log.record('ai',{phase:'ready',selected:4096,loading:null,active:4096});h.log.record('webgl-context-lost',{selected:4096,active:4096});const restored=harness(h.values.get('yoga2.runtime.v1'));assert.equal(restored.log.diagnostics.previous.events.at(-1).active,4096);assert.equal(restored.log.diagnostics.previous.events.at(-3).active,null);h.log.dispose();restored.log.dispose();
});
test('1K selection and activation persist with the same diagnostic fields as larger modes',()=>{
 const h=harness();h.log.record('ai',{phase:'ready',selected:1024,loading:null,active:1024});const next=harness(h.values.get('yoga2.runtime.v1'));assert.equal(next.log.diagnostics.previous.events.at(-1).selected,1024);assert.equal(next.log.diagnostics.previous.events.at(-1).active,1024);h.log.dispose();next.log.dispose();
});

// Issue 1433 (「Crash」): the page began again after a pagehide and the bundle could not tell who reloaded it.
test('issue 1433: app-start says how the page began and who reloaded it; pagehide says kept or dropped', () => {
  const nav = (type, href = 'https://x/Yoga2/', restarts = null) => ({ performance: { getEntriesByType: () => [{ type }] }, location: { href }, sessionStorage: { getItem: () => restarts } });
  assert.deepEqual(startedBy(nav('reload')), { code: 'reload', source: 'none' });
  assert.deepEqual(startedBy(nav('navigate', 'https://x/Yoga2/?version=0.19.61&refresh=5')), { code: 'navigate', source: 'update' });
  assert.deepEqual(startedBy(nav('reload', 'https://x/Yoga2/', JSON.stringify({ at: Date.now() - 4000 }))), { code: 'reload', source: 'missing-file' });
  assert.deepEqual(startedBy({}), { code: 'unknown', source: 'none' });
  const src = readFileSync('src/logs/runtime-log.js', 'utf8');
  assert.match(src, /record\('app-start',startedBy\(win\)\)/); assert.match(src, /record\('pagehide',\{phase:event\?\.persisted\?'kept':'dropped'\}\)/);
});

// #1591 「診斷紀錄一直在跑，而且同步寫入」: events are written together every few seconds; a page going away or a failure at once.
test('runtime log writes events together, and at once when the page goes or fails',()=>{
 const values=new Map(),timers=[];let writes=0;const storage={getItem:k=>values.get(k),setItem:(k,v)=>{writes++;values.set(k,v);}};
 const win={location:{href:'https://example.test/Yoga2/'},addEventListener(){},removeEventListener(){}},doc={hidden:false,addEventListener(){},removeEventListener(){}};
 const log=setupRuntimeLog({win,doc,getStorage:()=>storage,now:()=>'2026-12-22T01:00:00Z',setTimer:fn=>{timers.push(fn);return timers.length;},clearTimer(){}});
 const started=writes;for(let i=0;i<20;i++)log.record('tap',{phase:'p'+i});
 assert.equal(writes,started,'nothing written yet');assert.equal(timers.length,1,'one write waiting');
 timers.shift()();assert.equal(writes,started+1);assert.equal(JSON.parse(values.get('yoga2.runtime.v1')).events.filter(e=>e.type==='tap').length,20);
 log.record('tap',{phase:'last'});log.record('js-error',{name:'Error'});assert.equal(writes,started+2,'a failure is written at once, with what came before');
 assert.ok(JSON.parse(values.get('yoga2.runtime.v1')).events.some(e=>e.phase==='last'));
});

// issue 1670: iOS closing the page for memory sends no pagehide, and the last 3 s were lost — the steps issue 1433 wants.
test('issue 1670: a loading step (a level, a show, the AI) is written at once; taps and sounds wait',()=>{
 const values=new Map(),timers=[];let writes=0;const storage={getItem:k=>values.get(k),setItem:(k,v)=>{writes++;values.set(k,v);}};
 const win={location:{href:'https://example.test/Yoga2/'},addEventListener(){},removeEventListener(){}},doc={hidden:false,addEventListener(){},removeEventListener(){}};
 const log=setupRuntimeLog({win,doc,getStorage:()=>storage,now:()=>'2026-12-22T01:00:00Z',setTimer:fn=>{timers.push(fn);return timers.length;},clearTimer(){}});
 const started=writes;log.record('sound',{phase:'a'});log.record('tap',{phase:'b'});assert.equal(writes,started,'frequent ones wait');
 log.record('show',{phase:'start',id:'beach'});assert.equal(writes,started+1,'a show starting is on disk at once');
 assert.ok(JSON.parse(values.get('yoga2.runtime.v1')).events.some(e=>e.type==='show'&&e.phase==='start'));
});

test('issue 1972: how the page began stays in the log, however many events come after it',()=>{
 const h=harness();for(let i=0;i<900;i++)h.log.record('voice',{code:'e'+i});const all=h.log.diagnostics.current.events;
 assert.equal(all.length,300);assert.equal(all[0].type,'app-start');assert.equal(all.at(-1).code,'e899');assert.equal(all[1].code,'e601');h.log.dispose();
});

test('issue 2444: a full log lets the oldest taps and sounds go first; levels, loads and failures stay, the last sixty too, and it says how many went',()=>{
 const h=harness();h.log.record('level',{phase:'enter',code:'gym-1'});h.log.record('js-error',{name:'TypeError'});for(let i=0;i<700;i++)h.log.record(i%10?'tap':'level',{code:'n'+i});
 const {events,dropped}=h.log.diagnostics.current;assert.equal(events.length,300);assert.ok(events.some(e=>e.code==='gym-1')&&events.some(e=>e.type==='js-error'),'the first level and the failure');assert.equal(events.filter(e=>e.type==='level').length,71);
 assert.deepEqual(events.slice(-60).map(e=>e.code),Array.from({length:60},(_,i)=>'n'+(640+i)),'the last steps, taps and all');assert.equal(dropped.steps,0);assert.equal(dropped.frequent,703-300);
 for(let i=0;i<400;i++)h.log.record('level',{code:'m'+i});assert.ok(h.log.diagnostics.current.dropped.steps>0);assert.equal(h.log.diagnostics.current.events[0].type,'app-start');h.log.dispose();
});
test('issue 2444: the street behind the gym\'s windows goes whole once it is drawn: its bark, leaves and bricks stayed on the graphics chip, 6 MB more at each visit',async()=>{
 const {readFile}=await import('node:fs/promises'),src=await readFile('src/venues/gym/build.js','utf8'),street=src.slice(src.indexOf('async function outside'),src.indexOf('return rt.texture;'));
 assert.match(street,/drawInto\(rt[\s\S]*disposeTree\(s\)/);
});
