import test from 'node:test';
import assert from 'node:assert/strict';
import { soundActions, mediaWishStore, SOUND_KEY } from '../src/devices/platform/media-wish.js';
import { setupSoundWish } from '../src/devices/sound-out/wish.js';

test('sound output: off silences once; on unmutes and wakes a suspended clock when in front (issue 219)',()=>{
 assert.deepEqual(soundActions({wish:false}),['silence']);
 assert.deepEqual(soundActions({wish:false,applied:false}),[]);
 assert.deepEqual(soundActions({wish:true,applied:false}),['unmute']);
 assert.deepEqual(soundActions({wish:true,applied:true,cheer:'interrupted'}),['cheer-resume']);
 assert.deepEqual(soundActions({wish:true,applied:true,cheer:'suspended',visible:false}),[],'in the background: wait');
 assert.deepEqual(soundActions({wish:true,applied:true,cheer:'running'}),[]);
});
test('the button sets the wish, saved; back in front the app resumes the music clock; nothing turns the wish off',()=>{
 const data={};const storage={getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};
 const l={},doc={hidden:false,addEventListener:(t,f)=>(l[t]??=[]).push(f)};
 const btn={l:{},textContent:'',attrs:{},addEventListener(t,f){this.l[t]=f;},setAttribute(k,v){this.attrs[k]=v;}};
 let muted=null,cheer='running',resumed=0;
 const w=setupSoundWish({document:doc,button:btn,setInterval:null,store:mediaWishStore(()=>storage,SOUND_KEY),outputs:{silence:on=>muted=on,cheerState:()=>cheer,cheerResume:()=>{resumed++;cheer='running';}}});
 assert.equal(muted,false);assert.equal(btn.textContent,'聲音：開');
 btn.l.click();assert.equal(muted,true);assert.equal(data[SOUND_KEY],'off');assert.equal(btn.textContent,'聲音：關');assert.equal(btn.attrs['aria-pressed'],undefined,'issue 1712: aria-pressed is default-media.js\'s alone');
 btn.l.click();assert.equal(muted,false);
 doc.hidden=true;cheer='interrupted';l.visibilitychange.forEach(f=>f());assert.equal(resumed,0);
 doc.hidden=false;l.visibilitychange.forEach(f=>f());assert.equal(resumed,1);
 assert.equal(w.value,true);assert.equal(w.diagnostics.wish,'on');
});

test('issue 1712: the sound button\'s pressed state has one writer (default-media.js); the wish says when it changed', async () => {
  const { setupSoundWish } = await import('../src/devices/sound-out/wish.js');
  const { readFileSync } = await import('node:fs');
  const data={};const storage={getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};
  const btn={l:{},textContent:'',attrs:{},addEventListener(t,f){this.l[t]=f;},setAttribute(k,v){this.attrs[k]=v;}};
  const seen=[];
  setupSoundWish({document:{hidden:false,addEventListener(){}},button:btn,setInterval:null,store:mediaWishStore(()=>storage,SOUND_KEY),onChange:v=>seen.push(v),outputs:{silence(){},cheerState:()=>'none',cheerResume(){}}});
  btn.l.click(); btn.l.click();
  assert.deepEqual(seen.slice(-2),[false,true]);
  assert.equal('aria-pressed' in btn.attrs,false);
  const src=readFileSync(new URL('../src/devices/sound-out/wish.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'');
  assert.doesNotMatch(src,/aria-pressed/);
});
