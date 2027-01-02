export async function detail({coach,app,cam,renderer,shots,prepareStandingCoach,coachMotionAt}) {
  const pose=prepareStandingCoach(coach);
  function shot(name,deg,y,z,width,x=0) {
    const d=deg*Math.PI/180, r=width/2;
    renderer.setSize(750,600);
    Object.assign(cam,{left:-r,right:r,bottom:-.8*r,top:.8*r});
    cam.position.set(x+5*Math.sin(d),y,z+5*Math.cos(d));cam.lookAt(x,y,z);cam.updateProjectionMatrix();
    renderer.render(app,cam);shots[name]=renderer.domElement.toDataURL('image/png');
  }
  for(const angle of [-60,-45,-25,25,45,60]) shot('chin'+angle,angle,1.468,.073,.155);
  for(const angle of [0,45,90,-90,180]) shot('hip'+angle,angle,.795,0,.45);
  for(const [id,t] of [['y1-tree',12],['y1-fold',12]]) {
    pose(t,id,coachMotionAt(id,t));
    for(const angle of [0,90,180]) shot(id+angle,angle,.82,0,.62);
  }
}
