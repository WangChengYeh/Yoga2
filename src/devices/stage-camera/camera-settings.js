export const CAMERA_FPS=[5,10,15,20,24,30,60],ANALYSIS_FPS=[1,2,3,5,10,15];
// 相機遠近 (issue 222): how far the 3D view stands from her. 1x is the program's own framing;
// 2x and 4x stand farther back, 0.5x and 0.25x come close (0.25x: her face).
export const CAMERA_ZOOM=[.25,.5,1,2,4];
const valid=(v,list,fallback)=>list.includes(Number(v))?Number(v):fallback;
// The zoom is read every frame by the 3D views; this keeps the last value set or loaded.
let liveZoom=1;
export const cameraZoom=()=>liveZoom;
export function cameraPreferences(getStorage=()=>window.localStorage){
 let storage,cameraFPS=20,analysisFPS=3,zoom=1,persistent=false;
 try{storage=getStorage();const old=JSON.parse(storage?.getItem('yoga2.camera.v1')||'{}');cameraFPS=valid(old.cameraFPS,CAMERA_FPS,20);analysisFPS=valid(old.analysisFPS,ANALYSIS_FPS,3);zoom=valid(old.zoom,CAMERA_ZOOM,1);persistent=Boolean(storage);}catch{/* Optional */}
 liveZoom=zoom;
 return {get value(){return {cameraFPS,analysisFPS,zoom,persistent};},set(values){cameraFPS=valid(values.cameraFPS??cameraFPS,CAMERA_FPS,20);analysisFPS=valid(values.analysisFPS??analysisFPS,ANALYSIS_FPS,3);zoom=valid(values.zoom??zoom,CAMERA_ZOOM,1);liveZoom=zoom;try{storage?.setItem('yoga2.camera.v1',JSON.stringify({cameraFPS,analysisFPS,zoom}));persistent=Boolean(storage);}catch{persistent=false;}return this.value;}};
}
