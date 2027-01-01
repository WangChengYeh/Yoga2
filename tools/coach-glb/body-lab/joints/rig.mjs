import { loadCharacter } from '../../../../tests/helpers/character.js';
import { ALL_LESSONS } from '../../../../src/courses/index.js';
import { coachMotionAt } from '../../../../src/coach/lesson/course.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import nightclub from '../../../../src/shows/nightclub.js';
import { songDanceAt } from '../../../../src/show-kit/dance-party.js';
import { TEMPOS } from '../../../../src/devices/sound-out/dance-time.js';
import { danceAt } from '../../../../src/coach/roam/dance/choreo.js';

export const file = 'public/models/luna-v2.glb';
export const clips = [
  ...Object.values(ALL_LESSONS).map(({id,duration}) => ({id, duration, kind:'lesson'})),
  ...nightclub.songs.map(song => ({id:song.id,duration:song.duration,kind:'song',song})),
  ...Object.keys(TEMPOS).map(id => ({id,duration:30,kind:'dance'}))
];
export const frames = clip => Math.ceil(clip.duration * 30) + (clip.kind === 'lesson' ? 1 : 0);

export async function rig() {
  const model = await loadCharacter(file), bones = [], meshes = [];
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (o.isBone) bones.push(o);
    if (o.isSkinnedMesh && (o.material.name === 'Body' || o.material.name === 'Head')) {
      const {skinIndex:k,skinWeight:w} = o.geometry.attributes;
      const used = new Set();
      for (let i=0; i<k.count; i++) for (let j=0; j<4; j++) if (w.getComponent(i,j)>0) used.add(k.getComponent(i,j));
      if (used.size>1) meshes.push(o);
    }
  });
  if (bones.length!==52 || meshes.length<2) throw Error('Check Luna skeleton / materials');
  return {model,bones,meshes};
}

export function player(model) {
  const pose = prepareStandingCoach(model);
  return (clip,i) => {
    const t = Math.min(i/30,clip.duration);
    if (clip.kind==='lesson') pose(t,clip.id,coachMotionAt(clip.id,t));
    else {
      const dance = clip.song ? songDanceAt(clip.song,t,'luna').d : danceAt(clip.id,clip.duration,t,'luna');
      pose(0,'reach',{armAngle:.14,lean:0,depth:0,dance});
    }
    model.updateMatrixWorld(true);
  };
}
