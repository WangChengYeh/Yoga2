import test from 'node:test';import assert from 'node:assert/strict';import {cameraPreferences} from '../src/devices/stage-camera/camera-settings.js';
test('camera defaults and allowed rates persist independently with safe malformed fallback',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},p=cameraPreferences(()=>storage);assert.equal(p.value.cameraFPS,20);assert.equal(p.value.analysisFPS,3);p.set({cameraFPS:60,analysisFPS:10});const q=cameraPreferences(()=>storage);assert.equal(q.value.cameraFPS,60);assert.equal(q.value.analysisFPS,10);q.set({cameraFPS:999,analysisFPS:0});assert.equal(q.value.cameraFPS,20);assert.equal(q.value.analysisFPS,3);
});
test('denied storage keeps choices in memory without blocking camera use',()=>{const p=cameraPreferences(()=>{throw Error('denied');});p.set({cameraFPS:5});assert.equal(p.value.cameraFPS,5);assert.equal(p.value.persistent,false);});
test('相機遠近 (issue 222) is saved with the camera settings; anything else falls back to 1x',async()=>{
 const {cameraZoom}=await import('../src/devices/stage-camera/camera-settings.js');
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},p=cameraPreferences(()=>storage);assert.equal(p.value.zoom,1);p.set({zoom:'0.25'});assert.equal(cameraZoom(),.25);
 const q=cameraPreferences(()=>storage);assert.equal(q.value.zoom,.25);assert.equal(q.value.cameraFPS,20);q.set({zoom:3});assert.equal(q.value.zoom,1);assert.equal(cameraZoom(),1);
});
