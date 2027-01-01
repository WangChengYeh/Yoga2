// Called inside the browser by views.cjs after the bind-pose photos.
// Only the preview material is overridden. Do not bake the suit into the GLB.
export function drawStudy({ THREE, coach, app, cam, renderer, shots, prepareStandingCoach }, mode) {
  const petal = mode === 'petal';
  const pose = prepareStandingCoach(coach);
  pose(0);
  coach.updateMatrixWorld(true);
  setArms(THREE, coach, petal ? .22 : .18, petal ? -.32 : -.15);
  if (petal) {
    // Fixed orthographic registration from the approved 1000 x 1152 plate.
    // Render the actual material before any suit-only shader is installed.
    for (const [angle, mid, height, w, h, shift] of [
      [57, 1.153, .637, 370, 488, .085],
      [20, 1.330, .684, 558, 544, .050],
      [90, 1.180, 1.28, 560, 800, 0],
    ]) {
      const a = angle * Math.PI / 180, half = height * w / (2 * h);
      renderer.setSize(w * 2, h * 2);
      Object.assign(cam, { left: -half, right: half, top: height / 2, bottom: -height / 2 });
      cam.updateProjectionMatrix();
      const x = shift * Math.cos(a), z = .015 - shift * Math.sin(a);
      cam.position.set(x + 4 * Math.sin(a), mid, z + 4 * Math.cos(a));
      cam.lookAt(x, mid, z);
      renderer.render(app, cam);
      shots['petal-' + angle] = renderer.domElement.toDataURL('image/png');
    }
    return;
  }
  installSuit(coach);
  drawPlate({ THREE, app, cam, renderer, shots }, 'suit', [0, 45, 90], 1.18, .64);
}

function installSuit(coach) {
  let suit;
  coach.traverse(o => { if (o.material?.name === 'Body') suit = o.material; });
  if (!suit) throw new Error('Expected a rigged Luna Body');
  const previous = suit.onBeforeCompile;
  suit.onBeforeCompile = (shader, context) => {
    previous.call(suit, shader, context);
    const varying = 'varying vec3 restPosition;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPosition = position;');
    // The material follows the mesh directly. No painted cleavage, shadows or lift.
    const fabric = [
      '#include <color_fragment>',
      'float halfWidth = abs(restPosition.x);',
      'float front = smoothstep(-.040, .040, restPosition.z);',
      'float v = 1.145 + 1.94 * halfWidth;',
      'float collar = 1.312 + .088 * smoothstep(.054, .122, halfWidth);',
      'float edge = mix(collar, min(v, collar), front) - restPosition.y;',
      'float aa = max(.0004, fwidth(edge));',
      'vec3 cloth = mix(vec3(.085,.148,.215),vec3(.143,.232,.317),smoothstep(.005, .005 + aa, edge));',
      'vec3 skin = mix(vec3(.70,.44,.33),diffuseColor.rgb,smoothstep(1.325,1.35,restPosition.y));',
      'diffuseColor.rgb = mix(skin,cloth,smoothstep(-aa,aa,edge));',
    ];
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <color_fragment>', fabric.join('\n'));
  };
  suit.customProgramCacheKey = () => 'body-lab-suit';
  suit.needsUpdate = true;
}

function drawPlate({ THREE, app, cam, renderer, shots }, name, angles, mid, half) {
  const sheet = document.createElement('canvas'), g = sheet.getContext('2d');
  sheet.width = 1680;
  sheet.height = 800;
  app.background = new THREE.Color(0xf1f2f3);
  renderer.setSize(1120, 1600);
  Object.assign(cam, { left: -.7 * half, right: .7 * half, top: half, bottom: -half });
  cam.updateProjectionMatrix();
  function renderSheet() {
    for (const [i, degrees] of angles.entries()) {
      const a = degrees * Math.PI / 180;
      cam.position.set(4 * Math.sin(a), mid, .015 + 4 * Math.cos(a));
      cam.lookAt(0, mid, .015);
      renderer.render(app, cam);
      g.drawImage(renderer.domElement, 560 * i, 0, 560, 800);
    }
  }
  renderSheet();
  shots[name] = sheet.toDataURL('image/png');
  // Use the projected mesh for the side edge, independent of garment colour.
  app.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0 });
  app.background = new THREE.Color(0xffffff);
  if (name === 'suit') {
    renderer.render(app, cam);
    shots['suit-mask'] = renderer.domElement.toDataURL('image/png');
  } else {
    renderSheet();
    shots[name + '-mask'] = sheet.toDataURL('image/png');
  }
  app.overrideMaterial.dispose();
  app.overrideMaterial = null;
}

function setArms(THREE, coach, spread, forward) {
  for (const side of ['Left', 'Right']) {
    const arm = coach.getObjectByName(side + 'Arm'), elbow = coach.getObjectByName(side + 'ForeArm');
    const inverse = arm.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const from = elbow.getWorldPosition(new THREE.Vector3()).sub(arm.getWorldPosition(new THREE.Vector3())).normalize();
    const to = new THREE.Vector3(side === 'Left' ? spread : -spread, -1, forward).normalize();
    arm.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from.applyQuaternion(inverse), to.applyQuaternion(inverse)));
    arm.updateMatrixWorld(true);
  }
}
