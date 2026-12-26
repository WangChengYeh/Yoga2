import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fitCameraPreview,setupCameraPreviewLayout} from '../src/devices/display/camera-preview-layout.js';
test('landscape/portrait video tiles fit the rail without crop or forced tall letterboxes',()=>{
 for(const [w,h] of [[300,600],[220,210],[366,200]])for(const [sw,sh] of [[1920,1080],[480,640],[640,480],[1080,1920]]){
  const fit=fitCameraPreview(w,h,sw,sh);assert.ok(fit.width<=w+.001&&fit.height<=h+.001);assert.ok(Math.abs(fit.width/fit.height-sw/sh)<1e-9);assert.ok(Math.abs(fit.width-w)<.001||Math.abs(fit.height-h)<.001);
 }
 assert.deepEqual(fitCameraPreview(300,600,1920,1080),{width:300,height:168.75});assert.equal(fitCameraPreview(0,600,1920,1080),null);assert.equal(fitCameraPreview(300,600,NaN,1080),null);
});
test('metadata, natural size and rail resize update the same camera/skeleton frame',()=>{
 let rect={width:300,height:600},callback,disconnected=false;const listeners={},frame={style:{}},video={videoWidth:1920,videoHeight:1080,addEventListener(k,v){listeners[k]=v;},removeEventListener(k){delete listeners[k];}};
 class Observer{constructor(fn){callback=fn;}observe(){}disconnect(){disconnected=true;}}
 const layout=setupCameraPreviewLayout({preview:{getBoundingClientRect:()=>rect},frame,video,Observer});assert.equal(frame.style.height,'168.75px');video.videoWidth=480;video.videoHeight=640;listeners.loadedmetadata();assert.equal(frame.style.height,'400px');rect={width:220,height:210};callback();assert.equal(frame.style.width,'157.5px');assert.equal(frame.style.height,'210px');layout.dispose();assert.equal(disconnected,true);assert.equal(Object.keys(listeners).length,0);
});

test('issue 2150: on an upright phone the person\'s own picture ends above the card in every text size: its place grows with the bars', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const footer = css.match(/@media\(max-width:760px\) and \(orientation:portrait\)\{body\.practice-fullscreen \.studio:has\(\.stage-hint:not\(\[hidden\]\)\)\{--stage-footer:([^;}]+?)(?: \/\*[^}]*?\*\/)?\}/)?.[1];
  const [row, line] = ['row', 'line'].map(k => css.match(new RegExp(`--bar-${k}:max\\((\\d+)px,([\\d.]+)rem\\)`)).slice(1).map(Number));
  for (const safe of [0, 34]) for (const px of [16, 18, 20, 22, 26]) { // iPhone: 16 to 26 px (PracticeView.swift TextSize)
    const bars = { bottom: Math.max(16, safe), row: Math.max(row[0], row[1] * px), line: Math.max(line[0], line[1] * px) };
    const place = Function(`return ${footer.replace(/var\(--bar-(\w+)\)/g, (_, k) => bars[k]).replaceAll('calc', '').replaceAll('px', '').replaceAll('max', 'Math.max')}`)();
    assert.ok(place >= bars.bottom + bars.row + bars.line, `text ${px} px, ${safe} px under the bars: the picture ends ${place} px up, the card begins ${bars.bottom + bars.row + bars.line} px up`);
  }
});
