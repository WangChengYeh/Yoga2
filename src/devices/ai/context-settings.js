// Every app (iPhone, Android, Mac, Windows) starts at 4K, the plain web page at 2K, and the iPhone web page at 1K:
// there the AI and the 3D share about 1.5 GB and the 3D kept losing its memory (issue 372).
import { inApp } from '../platform/index.js?v=0.19.135';
export const iosWeb=w=>!inApp(w)&&(/iPhone|iPad|iPod/.test(w?.navigator?.userAgent||'')||(/Macintosh/.test(w?.navigator?.userAgent||'')&&w?.navigator?.maxTouchPoints>1));
export const defaultContextWindow=(w=globalThis.window)=>inApp(w)?4096:iosWeb(w)?1024:2048;
export const DEFAULT_CONTEXT_WINDOW=defaultContextWindow();
export const CONTEXT_WINDOWS=[1024,2048,4096,16384];
export const normalizeContextWindow=value=>CONTEXT_WINDOWS.includes(Number(value))?Number(value):DEFAULT_CONTEXT_WINDOW;
const KEY='yoga2.ai.context-window.v2';
export function contextPreference(getStorage=()=>window.localStorage){
 let storage,value=DEFAULT_CONTEXT_WINDOW,persistent=false;
 try{storage=getStorage();value=normalizeContextWindow(storage?.getItem(KEY));persistent=Boolean(storage);}catch{/* Storage denial cannot block AI. */}
 return {get value(){return value;},get persistent(){return persistent;},set(next){value=normalizeContextWindow(next);try{storage?.setItem(KEY,String(value));persistent=Boolean(storage);}catch{persistent=false;}return value;}};
}

export const contextLabel=value=>`${normalizeContextWindow(value)/1024}K`;
