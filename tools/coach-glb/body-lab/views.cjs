// Render the same scene, lights and texture handling as render_views.mjs.
const fs = require('node:fs');
const process = require('node:process');
const { execFileSync } = require('node:child_process');
const s = fs.readFileSync('tools/coach-glb/render_views.mjs', 'utf8');
const start = s.indexOf('const poses = ${JSON.stringify(lipPoses)};');
const end = s.indexOf('window.result = { shots };');
if (start < 0 || end <= start) throw Error('Review render_views.mjs entry points');
const modes = ['petal', 'curve', 'suit'].filter(name => process.argv.includes('--' + name));
const study = modes.length ? [
  fs.readFileSync(require.resolve('./suit-view.mjs'), 'utf8').replace('export function', 'function').replaceAll('\\', '\\\\'),
  "const { prepareStandingCoach } = await import('./coach/lesson/rig.js${V}');",
  ...modes.map(mode => mode === 'curve' ? [
    fs.readFileSync('tests/helpers/pose-frames.js', 'utf8').replace('export function', 'function'),
    fs.readFileSync(require.resolve('./curve-view.mjs'), 'utf8').replace('export function', 'function'),
    "const { ALL_LESSONS } = await import('./coach/lesson/course.js${V}');",
    'drawCurves({ THREE, coach, app, cam, renderer, shots, prepareStandingCoach }, poseFrames(ALL_LESSONS), { setArms, installSuit, drawPlate });',
  ].join('\n') : 'drawStudy({ THREE, coach, app, cam, renderer, shots, prepareStandingCoach }, "' + mode + '");'),
].join('\n') : '';
const tmp = 'tools/coach-glb/.body-'+process.pid+'.mjs';
fs.writeFileSync(tmp, s.slice(0,start)+`
renderer.setSize(1300,1400);
Object.assign(cam, {left:-.8125,right:.8125,top:.875,bottom:-.875});
cam.updateProjectionMatrix();
for (const [name, degrees] of Object.entries({front:0,side:90,back:180,angle:45})) {
 const t=degrees*Math.PI/180;
 cam.position.set(-5*Math.sin(t),.83,5*Math.cos(t));
 cam.lookAt(0,.83,0);
 renderer.render(app,cam);
 shots[name]=renderer.domElement.toDataURL('image/png');
}
// Same orthographic camera, body height and lighting on both builds.
renderer.setSize(720,600);
Object.assign(cam, {left:-.27,right:.27,top:.225,bottom:-.225});
cam.updateProjectionMatrix();
for (const degrees of [0,45,90]) {
 const t=degrees*Math.PI/180;
 cam.position.set(5*Math.sin(t),1.155,.035+5*Math.cos(t));
 cam.lookAt(0,1.155,.035);
 renderer.render(app,cam);
 shots['bust-'+degrees]=renderer.domElement.toDataURL('image/png');
}
`+study+s.slice(end),{flag:'wx'});
try { execFileSync(process.execPath,[tmp,...process.argv.slice(2)],{stdio:'inherit'}); }
finally {fs.unlinkSync(tmp);}
// Do not associate old study pictures with a later bind-pose-only run.
for (const mode of modes) {
  const out = process.argv[3];
  fs.copyFileSync(out + '/glb.json', out + '/' + mode + '.json');
}
