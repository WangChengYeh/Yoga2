// 裝置・手機相機 (docs/MODULES.md): the system's own question for the camera or the microphone, by itself (issue 2774, flow/default-media.js).
/** The system's own question alone: nothing stays open. → 'yes', 'no', or 'none' (no such device, or it cannot be asked for here). */
export async function askTheSystem(what){
 try{const stream=await globalThis.navigator.mediaDevices.getUserMedia(what==='camera'?{video:true}:{audio:true});for(const track of stream.getTracks())track.stop();return 'yes';}
 catch(error){return ['NotAllowedError','SecurityError','PermissionDeniedError'].includes(error?.name)?'no':'none';}
}
