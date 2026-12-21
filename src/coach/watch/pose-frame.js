// Runs the pose model on one camera frame. Frames never leave the browser.
import { jawOpenOf } from './mouth-activity.js?v=0.19.126';
export function createFrameProcessor({ detector, face=null, onStage=()=>{}, now=()=>performance.now() }) {
  let closed=false,stage='idle';
  const enter=value=>{stage=value;try{onStage(value);}catch{/* diagnostics cannot stop processing */}};
  return {
    get diagnostics(){return {stage};},
    // face: whether to read the mouth this frame (#1592: only while the microphone listens; the face model about doubled the work).
    async detect(source,timestamp,{face:wantFace=true}={}) {
      if(closed)throw new Error('Engine closed');
      enter('pose-inference');const poseAt=now(),result=detector.detectForVideo(source,timestamp);
      try {
        const timings={poseMs:now()-poseAt};let jawOpen=null;
        // The mouth (microphone gate): a face model that fails leaves the pose working, the mouth unknown.
        if(face&&wantFace){enter('face-inference');const faceAt=now();try{jawOpen=jawOpenOf(face.detectForVideo(source,timestamp));}catch{jawOpen=null;}timings.faceMs=now()-faceAt;}
        enter('idle');return {landmarks:result.landmarks,worldLandmarks:result.worldLandmarks,jawOpen,timings};
      }
      finally{result.close();}
    },
    close(){if(closed)return;closed=true;enter('closed');detector.close();try{face?.close();}catch{/* already closed */}},
  };
}
