import test from 'node:test';import assert from 'node:assert/strict';import {performancePreferences} from '../src/performance-policy.js';
test('performance defaults are render30, response8 and automatic; selections persist with safe fallback',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},p=performancePreferences(()=>storage);assert.deepEqual(p.value,{renderFPS:30,responseSeconds:8,auto:true,cpuFactor:1,gpuFactor:1});p.set({renderFPS:60,responseSeconds:15,auto:false});assert.deepEqual(performancePreferences(()=>storage).value,p.value);p.set({renderFPS:123,responseSeconds:0});assert.equal(p.value.renderFPS,30);assert.equal(p.value.responseSeconds,8);const denied=performancePreferences(()=>{throw Error();});assert.equal(denied.set({renderFPS:15}).renderFPS,15);
});

test('CPU/GPU manual ceilings persist independently and migrate existing FPS preferences',()=>{
 const values=new Map([['yoga2.workload.v1',JSON.stringify({renderFPS:20,responseSeconds:5,auto:false})]]),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},p=performancePreferences(()=>storage);assert.equal(p.value.cpuFactor,1);assert.equal(p.value.renderFPS,20);p.set({cpuFactor:.5,gpuFactor:.25});assert.deepEqual(performancePreferences(()=>storage).value,p.value);p.set({cpuFactor:0,gpuFactor:Infinity});assert.equal(p.value.cpuFactor,1);assert.equal(p.value.gpuFactor,1);
});
test('the apps wait 30 s for an AI answer (on-device AI), the web page 8 s',async()=>{
 const old=globalThis.window;
 try{
  globalThis.window={__yoga2App:'android'};const app=await import('../src/performance-policy.js?app');
  assert.equal(app.DEFAULT_RESPONSE_SECONDS,30);assert.equal(app.performancePreferences(()=>({getItem:()=>null,setItem(){}})).value.responseSeconds,30);
  delete globalThis.window;const web=await import('../src/performance-policy.js?web');assert.equal(web.DEFAULT_RESPONSE_SECONDS,8);
 }finally{if(old)globalThis.window=old;else delete globalThis.window;}
});
