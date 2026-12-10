// Runs the pose model on one camera frame. Frames never leave the browser.
export function createFrameProcessor({ detector, onStage=()=>{}, now=()=>performance.now() }) {
  let closed=false,stage='idle';
  const enter=value=>{stage=value;try{onStage(value);}catch{/* diagnostics cannot stop processing */}};
  return {
    get diagnostics(){return {stage};},
    async detect(source,timestamp) {
      if(closed)throw new Error('Engine closed');
      enter('pose-inference');const poseAt=now(),result=detector.detectForVideo(source,timestamp);
      try { const timings={poseMs:now()-poseAt};enter('idle');return {landmarks:result.landmarks,worldLandmarks:result.worldLandmarks,timings}; }
      finally{result.close();}
    },
    close(){if(closed)return;closed=true;enter('closed');detector.close();},
  };
}
