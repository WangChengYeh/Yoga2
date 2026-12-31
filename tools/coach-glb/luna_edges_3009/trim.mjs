// In render_views' page, use the same rig and clothing code as the lesson.
export async function detail({coach,app,cam,renderer,shots,prepareStandingCoach,coachMotionAt,createClothes}) {
  const pose = prepareStandingCoach(coach);
  const shot = (name,x,y,width,height,back=false) => {
    renderer.setSize(width*4,height*4);
    Object.assign(cam,{left:-width/2000,right:width/2000,top:height/2000,bottom:-height/2000});
    cam.position.set(x,y,back?-5:5); cam.lookAt(x,y,0); cam.updateProjectionMatrix();
    renderer.render(app,cam);
    shots[name]=renderer.domElement.toDataURL('image/png');
  };
  for (const [label,id,t] of [['stand','y1-mountain',0],['up','y1-tree',26]]) {
    pose(t,id,coachMotionAt(id,t));
    const center = label==='up' ? .12 : 0;
    shot(label+'-front',center,1.14,420,420);
    shot(label+'-back',center,1.14,420,420,true);
  }
  pose(0,'y1-mountain',coachMotionAt('y1-mountain',0));
  const clothes=createClothes({storage:null,net:{get:async url=>new Uint8Array(await (await fetch(url)).arrayBuffer())}});
  await clothes.arrive(coach);
  for (const [kind,id] of [['bottom','track-pants'],['top','striped-tee'],['top','star-tee']]) {
    if (!await clothes.wear(kind,id)) throw Error(id);
    shot(id,0,1.04,440,700);
    await clothes.wear(kind);
  }
}
