import { frontOf } from './front.js?v=0.20.103';
import { onDocument } from '../touch/index.js?v=0.20.103';
import { el, one } from './dom.js?v=0.20.103';
// CSS fills the viewport on iPhone/webviews without Element Fullscreen support.
// Native fullscreen is requested directly from the button's user gesture.
// startActive: open in fullscreen (the standard mode). The page fills the screen
// at once; a browser allows real fullscreen only after a tap, so the first tap asks.
// only: full screen is the one mode (issue 216: 「我已經不用非全螢幕…把非全螢幕的資訊…都帶入全螢幕」). The page
// always fills the screen; the button only hides the browser's own bars (real fullscreen) and is
// hidden where there are none to hide (the apps, iPhone Safari).
export function setupFullscreen({document,window,onChange=()=>{},startActive=false,nativeOnFirstTap=startActive,only=false,native=true}) {
  const studio=one(document,'.studio'),button=el(document,'fullscreen-toggle'); // through dom.js, like the rest of src/ (issue 656)
  let active=false,ownedNative=false,scroll={x:0,y:0},focusBefore;
  const exitNative=()=>{
    if(document.fullscreenElement===studio&&document.exitFullscreen) {
      try {Promise.resolve(document.exitFullscreen()).catch(()=>{});}catch{/* CSS exit remains available. */}
    }
  };
  function setActive(value) {
    if(active===value)return;
    active=value;document.body.classList.toggle('practice-fullscreen',active);
    button.textContent=active?'退出全螢幕':'全螢幕';
    button.setAttribute('aria-pressed',String(active));
    studio.setAttribute('aria-label',active?'全螢幕 3D 教練互動畫面':'3D 教練互動畫面');
    onChange(active);
    if(!active){window.scrollTo(scroll.x,scroll.y);focusBefore?.focus?.({preventScroll:true});}
  }
  function exit(){setActive(false);exitNative();}
  function enter() {
    scroll={x:window.scrollX,y:window.scrollY};focusBefore=document.activeElement;
    setActive(true);
    if(studio.requestFullscreen) {
      try {Promise.resolve(studio.requestFullscreen()).then(()=>{if(!active)exitNative();}).catch(()=>{/* Keep viewport fullscreen. */});}
      catch{/* Keep viewport fullscreen. */}
    }
  }
  if(only){
    const label=()=>{const on=document.fullscreenElement===studio;button.textContent=on?'退出全螢幕':'全螢幕';button.setAttribute('aria-pressed',String(on));};
    button.hidden=!native||!studio.requestFullscreen;
    setActive(true);label();
    button.addEventListener('click',()=>{if(document.fullscreenElement===studio)exitNative();else{try{Promise.resolve(studio.requestFullscreen()).catch(()=>{});}catch{/* The page already fills the screen. */}}});
    document.addEventListener('fullscreenchange',label);
    frontOf(document,window).on({gone:exitNative});
    // The browser's bars go on the first tap too (the person on Android Chrome, 2026-12-13: 「也不是全螢幕」;
    // the 全螢幕 button sits in the … menu). Only events that give the page a user activation (touchend,
    // click, keydown: pointerdown comes too early, devices/sound-out/music.js). Leaving it with the button stays left.
    if(native&&nativeOnFirstTap&&studio.requestFullscreen){
      const events=['touchend','click','keydown'];
      let offs=[];const first=event=>{if(event?.isTrusted===false)return; /* a press the page makes itself (省電模式 taken along to the next course, or said) is no tap: it used up the one time and was refused */ for(const off of offs)off();offs=[];if(document.fullscreenElement!==studio){try{Promise.resolve(studio.requestFullscreen()).catch(()=>{});}catch{/* the page fills the screen anyway */}}};
      offs=events.map(e=>onDocument(document,e,first,true));
    }
    return {get active(){return true;},exit:exitNative};
  }
  button.addEventListener('click',()=>active?exit():enter());
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===studio){ownedNative=true;if(!active)exitNative();}
    else if(ownedNative){ownedNative=false;setActive(false);}
  });
  onDocument(document,'keydown',event=>{if(active&&event.key==='Escape')exit();});
  frontOf(document,window).on({gone:exit});
  if(startActive){
    setActive(true);
    if(nativeOnFirstTap&&studio.requestFullscreen){
      const first=()=>{stopFirst();if(active&&document.fullscreenElement!==studio){try{Promise.resolve(studio.requestFullscreen()).catch(()=>{});}catch{/* Viewport fullscreen stays. */}}};
      const stopFirst=onDocument(document,'pointerdown',first,true);
    }
  }
  return {get active(){return active;},exit};
}
