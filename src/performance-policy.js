import { FACTORS } from './workload-budget.js?v=0.17.40';
export const RENDER_FPS=[10,15,20,24,30,60],RESPONSE_SECONDS=[3,5,8,10,15,30];
// Waits 30 s for the AI's answer everywhere (a phone's CPU answers in 10–15 s): a right answer late is fine, said the person.
export const DEFAULT_RESPONSE_SECONDS=30;
export function performancePreferences(getStorage=()=>window.localStorage){
 let storage,value={renderFPS:30,responseSeconds:DEFAULT_RESPONSE_SECONDS,auto:true,cpuFactor:1,gpuFactor:1};
 const normalize=v=>({renderFPS:RENDER_FPS.includes(Number(v.renderFPS))?Number(v.renderFPS):30,responseSeconds:RESPONSE_SECONDS.includes(Number(v.responseSeconds))?Number(v.responseSeconds):DEFAULT_RESPONSE_SECONDS,auto:v.auto!==false,cpuFactor:FACTORS.includes(Number(v.cpuFactor))?Number(v.cpuFactor):1,gpuFactor:FACTORS.includes(Number(v.gpuFactor))?Number(v.gpuFactor):1});
 try{storage=getStorage();value=normalize(JSON.parse(storage.getItem('yoga2.workload.v1')||'{}'));}catch{/* Optional storage. */}
 return {get value(){return {...value};},set(patch){value=normalize({...value,...patch});try{storage?.setItem('yoga2.workload.v1',JSON.stringify(value));}catch{/* Session settings still work. */}return this.value;}};
}
