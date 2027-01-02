// Select this script, input.glb and photo.jpg together in GLB Editor.
// UV coordinates use a top-left origin. Change them to match the model atlas.
export default async function run({open, selectUV, loadPhoto, project, apply, exportGLB}) {
  await open('input.glb');
  selectUV({
    material: 0,
    polygon: [[0.25, 0.25], [0.35, 0.25], [0.35, 0.35], [0.25, 0.35]]
  });
  await loadPhoto('photo.jpg');
  project({scale: 100, rotation: 0, x: 0, y: 0, feather: 32, strength: 100});
  apply();
  await exportGLB('result.glb');
}
