// Runs the pose model on one camera frame. Frames never leave the browser.
import { jawOpenOf } from './mouth-activity.js?v=0.20.117';
import { people } from './seen.js?v=0.20.117';
export function createFrameProcessor({ detector, face=null, onStage=()=>{}, now=()=>performance.now() }) {
  let closed=false,stage='idle';
  const enter=value=>{stage=value;try{onStage(value);}catch{/* diagnostics cannot stop processing */}};
  return {
    get diagnostics(){return {stage};},
    // face: whether to read the mouth this frame (#1592: only while the microphone listens; the face model about doubled the work).
    // pose: whether to look for the body (issue 1965: not in a level's show, where only the mouth is of use).
    async detect(source,timestamp,{face:wantFace=true,pose:wantPose=true}={}) {
      if(closed)throw new Error('Engine closed');
      const timings={};let jawOpen=null;
      // The mouth (microphone gate): a face model that fails leaves the pose working, the mouth unknown.
      const readMouth=()=>{if(!face||!wantFace)return;enter('face-inference');const faceAt=now();try{jawOpen=jawOpenOf(face.detectForVideo(source,timestamp));}catch{jawOpen=null;}timings.faceMs=now()-faceAt;};
      if(!wantPose){readMouth();enter('idle');return {pose:false,found:0,landmarks:[],worldLandmarks:[],jawOpen,timings};}
      enter('pose-inference');const poseAt=now(),result=detector.detectForVideo(source,timestamp);
      try {
        timings.poseMs=now()-poseAt;readMouth();
        enter('idle');const who=people(result.landmarks||[]);return {found:result.landmarks?.length||0,landmarks:who.map(i=>result.landmarks[i]),worldLandmarks:who.map(i=>result.worldLandmarks?.[i]).filter(Boolean),jawOpen,timings}; // the same person twice is one (seen.js people, issue 1797)
      }
      finally{result.close();}
    },
    close(){if(closed)return;closed=true;enter('closed');detector.close();try{face?.close();}catch{/* already closed */}},
  };
}
