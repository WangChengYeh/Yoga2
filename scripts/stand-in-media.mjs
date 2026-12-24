// Run in the page before its own scripts: a camera and a microphone that are not the phone's. For a phone whose browser has
// neither permission, and for tests that need a known picture. Nothing of the room is seen or heard.
// The person before the camera: the app's own man (public/coaches/man-ref.jpg), his jaw going up and down while window.__talks.
export const FACE = `(()=>{const md=navigator.mediaDevices,real=md.getUserMedia.bind(md);let stream=null;md.getUserMedia=async c=>{if(!c?.video)return real(c);if(!stream||!stream.active){
  const im=new Image();im.src='coaches/man-ref.jpg';await im.decode();const v=document.createElement('canvas');v.width=480;v.height=640;const g=v.getContext('2d');
  const K=480/300,X=362,Y=20,draw=()=>{g.drawImage(im,X,Y,300,400,0,0,480,640);const d=window.__talks?Math.max(0,Math.sin(performance.now()/130))*15:0;
    if(d>1){const y=(158-Y)*K,x=(480-X)*K,w=64*K,h=24*K;g.drawImage(im,480,158,64,24,x,y+d,w,h);g.fillStyle='#3a1414';g.beginPath();g.ellipse((512-X)*K,y+d/2,15*K,d/2+1,0,0,7);g.fill();}};
  setInterval(draw,50);draw();stream=v.captureStream(20);}return stream;};})()`;
/** A speech recogniser that starts, stays open and hears nothing: the microphone's button and look can be tested, not what is heard. */
export const EARS = `(()=>{class Ears extends EventTarget{constructor(){super();this.on=false;}
  tell(type,more){const e=Object.assign(new Event(type),more);this['on'+type]?.(e);this.dispatchEvent(e);}
  start(){if(this.on)throw new DOMException('already started','InvalidStateError');this.on=true;setTimeout(()=>{if(this.on){this.tell('start');this.tell('audiostart');}},50);}
  end(){if(!this.on)return;this.on=false;setTimeout(()=>{this.tell('audioend');this.tell('end');},50);}
  stop(){this.end();} abort(){this.end();}}
  window.SpeechRecognition=window.webkitSpeechRecognition=Ears;})()`;
