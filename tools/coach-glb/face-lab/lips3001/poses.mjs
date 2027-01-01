import { loadCharacter } from '../../../../tests/helpers/character.js';
import { pathToFileURL } from 'node:url';
const root = process.argv[3] ? pathToFileURL(process.argv[3] + '/') : new URL('../../../../src/coach/watch/', import.meta.url);
const { createMouthMotion, SYLLABLES_A_SECOND } = await import(new URL('mouth.js', root));
const { createSingingMouth } = await import(new URL('sing-mouth.js', root));
const model = await loadCharacter(process.argv[2]);
const patch = model.getObjectByName('base_15');
const rows = {}, frames = [];
function sample(key) {
  const w = [...patch.morphTargetInfluences];
  if (key) rows[key] = w;
  frames.push(w);
}
const sing = createSingingMouth(model);
sing.reset();
sample('rest');
for (const [key, text] of Object.entries({ aa: '啊', oh: '我', ou: '步', ee: '霓' })) {
  for (const energy of [null, .4, .73, .9, 1]) {
    sing.reset();
    for (let i = 0; i <= 60; i++) {
      sing.update({ t: i/60, speaking:true, lineEnd:1, text, energy });
      sample(energy === null && i === 30 ? key : null);
    }
  }
}
sing.reset();
const talk = createMouthMotion(model);
for (let i=0; i<151; i++) {
  talk.setSpeech(true,i/60,'吸氣，慢慢回正！',i/60);
  sample();
}
for (const t of [10, 11]) talk.setSpeech(true,1.5/SYLLABLES_A_SECOND,'好好！',t);
sample('accent');
sing.reset();
for (let frame=0;frame<360;frame++) {
  const loud=frame>=180;
  sing.update({t:frame/60,speaking:true,text:"啊霓我步",lineStart:loud?3:0,lineEnd:loud?6:3,energy:loud?.9:null});
  sample();
}
console.log(JSON.stringify({ rows, frames }));
