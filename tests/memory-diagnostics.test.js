import test from 'node:test';
import assert from 'node:assert/strict';
import {setupMemoryDiagnostics,heapSnapshot} from '../src/memory-diagnostics.js';
function harness(initial,aiKey='ai'){let time=0,writes=0,requests=0,interval;const store=new Map(initial?[['yoga2.memory.v1',initial]]:[]),events={},devents={};const doc={hidden:false,addEventListener:(n,f)=>devents[n]=f,removeEventListener:n=>delete devents[n]};const win={performance:{},addEventListener:(n,f)=>events[n]=f,removeEventListener:n=>delete events[n]};const log=setupMemoryDiagnostics({win,doc,collect:()=>({[aiKey]:{phase:'ready',context:{selected:1024,active:1024}},webgl:{rendererCounts:{textures:4,geometries:2}}}),requestWorker:()=>requests++,now:()=>time,getStorage:()=>({getItem:k=>store.get(k),setItem:(k,v)=>{writes++;store.set(k,v);}}),setIntervalFn:(f,ms)=>{interval=f;assert.equal(ms,5000);return 1;},clearIntervalFn:()=>interval=null});return {log,doc,events,devents,store,advance:t=>time=t,tick:()=>interval?.(),get writes(){return writes;},get requests(){return requests;}};}
test('five-second foreground samples keep only five minutes with bounded size and low-frequency persistence',()=>{
 const h=harness();for(let i=1;i<=65;i++){h.advance(i*5000);h.tick();}const d=h.log.diagnostics;assert.equal(d.samples.length,60);assert.ok(d.samples.every(s=>s.timeMs>=25000));assert.equal(h.requests,65);assert.ok(h.writes<15);assert.equal(d.systemDRAM.bytes,null);assert.equal(d.samples[0].jsHeap.available,false);h.log.dispose();
});
test('critical snapshots bracket work and pin errors after the timeline expires and across reload',()=>{
 const h=harness();h.log.mark('boundary',{module:'ai',phase:'inference-before'});assert.equal(JSON.parse(h.store.get('yoga2.memory.v1')).summary.active,1024);h.advance(1000);h.log.mark('error',{module:'webgl',code:'context-lost'});h.advance(400000);h.tick();const d=h.log.diagnostics;assert.equal(d.events.length,0);assert.equal(d.lastError.code,'context-lost');assert.equal(d.lastError.snapshot.ai.context.active,1024);
 const next=harness(h.store.get('yoga2.memory.v1'));assert.equal(next.log.diagnostics.previous.unclean,true);assert.equal(next.log.diagnostics.previous.errorSummary.lastErrorCode,'context-lost');assert.equal(next.log.diagnostics.previous.errorSummary.active,1024);h.log.dispose();next.log.dispose();
});
test('background sampling stops and lifecycle persistence distinguishes clean exit from a crash hint',()=>{
 const h=harness();h.doc.hidden=true;h.devents.visibilitychange();h.tick();assert.equal(h.requests,0);assert.equal(JSON.parse(h.store.get('yoga2.memory.v1')).active,false);h.doc.hidden=false;h.events.pageshow();h.tick();assert.equal(h.requests,1);h.events.pagehide();assert.equal(JSON.parse(h.store.get('yoga2.memory.v1')).active,false);h.log.dispose();h.tick();assert.equal(h.requests,1);assert.equal(Object.keys(h.events).length,0);
});
test('storage and collector failure do not break app and previous summaries discard arbitrary content',()=>{
 const win={addEventListener(){},removeEventListener(){},performance:{}},doc={hidden:false,addEventListener(){},removeEventListener(){}};const log=setupMemoryDiagnostics({win,doc,getStorage:()=>{throw Error('blocked');},collect:()=>{throw Error('private');},setIntervalFn:()=>1,clearIntervalFn(){}});assert.equal(log.diagnostics.persistence,false);assert.equal(log.diagnostics.lastSnapshot.collectorError,'snapshot-unavailable');assert.doesNotMatch(JSON.stringify(log.diagnostics),/private/);log.dispose();
 const h=harness(JSON.stringify({schema:1,version:'0.9.20',active:true,summary:{selected:1024,prompt:'private-text',image:'secret-photo'}}));assert.doesNotMatch(JSON.stringify(h.log.diagnostics),/private-text|secret-photo|prompt/);h.events.error({error:new Error('private question')});assert.equal(h.log.diagnostics.lastError.code,'Error');assert.doesNotMatch(JSON.stringify(h.log.diagnostics),/private question/);h.log.dispose();
});
test('explicit heap values and KV scenarios stay separate and do not invent unsupported measurements',()=>{
 assert.equal(heapSnapshot({}).usedBytes,null);assert.equal(heapSnapshot({get memory(){throw Error('restricted');}}).available,false);assert.equal(heapSnapshot({memory:{usedJSHeapSize:123,totalJSHeapSize:456,jsHeapSizeLimit:789}}).usedBytes,123);
});
test('critical event ring stays bounded, diagnostic snapshots are isolated, and stop cannot append',()=>{
 const h=harness();for(let i=0;i<220;i++)h.log.mark('boundary',{module:'ai',phase:'inference-before'});const d=h.log.diagnostics;assert.equal(d.events.length,180);d.events.length=0;assert.equal(h.log.diagnostics.events.length,180);h.log.dispose();const count=h.log.diagnostics.events.length;h.log.mark('error');assert.equal(h.log.diagnostics.events.length,count);
});
test('MediaPipe portrait model boundaries emit once per load and do not trace every video frame',async()=>{
 const {portraitMemoryObserver}=await import('../src/pose-engine.js');const events=[],observe=portraitMemoryObserver(e=>events.push(e));observe('portrait-loading');observe('pose-inference',{portraitLoaded:true});for(let i=0;i<50;i++){observe('pose-inference');observe('portrait-inference');observe('idle');}assert.deepEqual(events.map(e=>e.phase),['portrait-load-before','portrait-load-after']);observe('portrait-loading');observe('pose-inference',{portraitLoaded:false});assert.equal(events.at(-1).code,'PORTRAIT_LOAD_FAILED');
});

test('snapshots from before the rename (AI under webllm) still summarize', () => {
 const h=harness(null,'webllm');h.log.mark('boundary',{module:'ai',phase:'inference-before'});
 assert.equal(JSON.parse(h.store.get('yoga2.memory.v1')).summary.active,1024);
});
