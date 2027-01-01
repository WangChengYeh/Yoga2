// Loaded with suit-view by views.cjs. Actual clothing first, study shader last.
export function drawCurves(ctx, frames, { setArms, installSuit, drawPlate }) {
  const { THREE, coach, app, cam, renderer, shots, prepareStandingCoach } = ctx;
  const pose = prepareStandingCoach(coach);
  function stand(spread, forward) {
    pose(0);
    coach.updateMatrixWorld(true);
    setArms(THREE, coach, spread, forward);
  }
  function shoot(id, mid, height, w, h, angles) {
    const half = height * w / (2 * h);
    renderer.setSize(w * 2, h * 2);
    Object.assign(cam, { left: -half, right: half, top: height / 2, bottom: -height / 2 });
    cam.updateProjectionMatrix();
    for (const angle of angles) {
      const a = angle * Math.PI / 180;
      cam.position.set(4 * Math.sin(a), mid, .015 + 4 * Math.cos(a));
      cam.lookAt(0, mid, .015);
      renderer.render(app, cam);
      shots['curve-' + id + '-' + angle] = renderer.domElement.toDataURL('image/png');
    }
  }
  stand(.33, .10);
  shoot('wear', 1.145, 1.30, 520, 800, [0, 90, 135, 180]);
  for (const id of ['reach', 'open']) {
    const frame = frames.find(f => f.id === id);
    pose(frame.time, id);
    coach.updateMatrixWorld(true);
    const neck = coach.getObjectByName('Neck').getWorldPosition(new THREE.Vector3());
    shoot(id, neck.y - .025, .59, 650, 540, [0, 135, 180]);
  }
  stand(.34, .12);
  installSuit(coach);
  drawPlate(ctx, 'curve', [90, 135, 180], 1.145, .64);
  stand(1.10, .48);
  drawPlate(ctx, 'curve-arc', [180, 135, 90], 1.196, .314);
}
