// Runs the pose model on one camera frame. Frames never leave the browser.
import { jawOpenOf } from './mouth-activity.js?v=0.20.14';
import { people } from './seen.js?v=0.20.14';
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
        enter('idle');const who=people(result.landmarks||[]);return {found:result.landmarks?.length||0,landmarks:who.map(i=>result.landmarks[i]),worldLandmarks:who.map(i=>result.worldLandmarks?.[i]).filter(Boolean),jawOpen,timings}; // the same person twice is one (seen.js people, issue 1797)
      }
      finally{result.close();}
    },
    close(){if(closed)return;closed=true;enter('closed');detector.close();try{face?.close();}catch{/* already closed */}},
  };
}
