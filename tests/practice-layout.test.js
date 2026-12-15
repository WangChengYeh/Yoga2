import test from 'node:test';
import assert from 'node:assert/strict';
import { practiceLayout } from '../src/devices/display/practice-layout.js';
import { oldLuna } from './helpers/old-luna.js';
test('the coach stands in the middle, the framing is fixed, and a bad aspect is refused',()=>{
  for(const aspect of [390/844,844/390,16/9]){
    const fit=practiceLayout({aspect});assert.equal(fit.coachX,0);assert.deepEqual(fit,practiceLayout({aspect}));
    const visibleWidth=2*fit.distance*Math.tan(35*Math.PI/360)*aspect,visibleHeight=visibleWidth/aspect;
    assert.ok(visibleWidth>=fit.width-1e-9);assert.ok(visibleHeight>=fit.frameHeight-1e-9);
  }
  assert.throws(()=>practiceLayout({aspect:0}));
});

test('actual animated coach remains fully inside the camera',async()=>{
  const THREE=await import('three');
  const {loadCharacter}=await import('./helpers/character.js');
  const {prepareStandingCoach}=await import('../src/coach/lesson/rig.js');
  const model=await loadCharacter(),pose=prepareStandingCoach(model);
  for(const aspect of [710/1536,1536/710,390/844,844/390]) {
    const fit=practiceLayout({aspect});
    const camera=new THREE.PerspectiveCamera(35,aspect,.1,100);
    camera.position.set(0,fit.targetY,fit.distance);camera.lookAt(0,fit.targetY,0);camera.updateMatrixWorld();
    for(const [time,movement] of [[0,'reach'],[8,'reach'],[10,'side'],[22,'side'],[10,'open']]) {
      pose(time,movement);
      const box=new THREE.Box3().setFromObject(model,true);
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]) {
        const projected=new THREE.Vector3(x+fit.coachX,y,z).project(camera);
        assert.ok(Math.abs(projected.x)<.95&&Math.abs(projected.y)<.95,`${aspect} ${movement}: complete hands/head/feet must fit`);
      }
    }
  }
});

test('camera input cannot introduce a clipping plane on the coach or coach skeleton',async()=>{
  const {readFile}=await import('node:fs/promises');
  const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/clippingPlanes|coachClip|cropMinY/);
});


test('raised hands to feet occupy 87% of landscape viewport height, with fixed framing',{skip:oldLuna},async()=>{
  const THREE=await import('three');
  const {loadCharacter}=await import('./helpers/character.js');
  const {prepareStandingCoach}=await import('../src/coach/lesson/rig.js');
  const model=await loadCharacter(),pose=prepareStandingCoach(model);pose(8,'reach');
  const box=new THREE.Box3().setFromObject(model,true);
  for(const aspect of [1536/710,844/390,16/9]){
    const fit=practiceLayout({aspect});
    const camera=new THREE.PerspectiveCamera(35,aspect,.1,100);
    camera.position.set(0,fit.targetY,fit.distance);camera.lookAt(0,fit.targetY,0);camera.updateMatrixWorld();
    const foot=new THREE.Vector3(fit.coachX,box.min.y,box.max.z).project(camera);
    const hand=new THREE.Vector3(fit.coachX,box.max.y,box.max.z).project(camera);
    const fraction=(hand.y-foot.y)/2;
    // ±1%: the upright neck (issue 419) lowers her head top, so the 1.72 m scaling makes her 0.8% larger.
    assert.ok(Math.abs(fraction-.87)<.01,`${aspect}: got ${fraction}`);
    assert.ok(foot.y>-.93&&hand.y<.93,'retain top and bottom breathing room');
  }
});
