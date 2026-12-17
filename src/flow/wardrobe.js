// 流程層・Cosplay 館 (docs/MODULES.md): who one can have as the coach, and changing to them. It says what the bottom bar
// asks (view), and choose(i) downloads that coach (devices/net), keeps it (coach-glb.js, the one that changes the coach)
// and starts the page again; she comes back at this building's door (devices/code keepPlace).
import { COACHES, coachFile, coachNow } from '../coach/model/coaches.js?v=0.18.37';
import { net as theNet } from '../devices/net/index.js?v=0.18.37';
import { createCoachSwitch } from '../coach/model/coach-glb.js?v=0.18.37';

const MB = n => (n / 1e6).toFixed(1);
/** current(): the name the coach's GLB is kept under, or null for Luna. changed(): draw the bar again. */
export function createWardrobe({ current = () => null, changed = () => {}, say = () => {}, onRuntime = () => {}, onFailure = () => {}, coaches = COACHES, net = theNet, change = createCoachSwitch() } = {}) {
  let busy = null, line = '', gone = false; // gone: changed, and the page is starting again: a second tap would write the file once more under it (issue 926)
  const now = () => { const id = coachNow(current())?.id; return coaches.find(c => c.id === id) || null; };
  const tell = text => { if (line !== text) { line = text; changed(); } };
  async function choose(i) {
    const c = coaches[i]; if (!c || busy || gone) return false;
    if (!c.ready) { tell(`${c.name}還在準備，好了就可以換。`); return false; }
    if (c === now()) { tell(`現在的教練就是${c.name}。`); return false; }
    busy = c; onRuntime('coach-change', { phase: 'start', code: c.id });
    try {
      if (!c.file) { tell(`換回${c.name}…`); await change.luna(); }
      else {
        tell(`下載${c.name}… 0 / ${MB(c.bytes)} MB`);
        const data = await net.get(coachFile(c.file, c.sha), { bytes: c.bytes, what: 'Coach', onProgress: ({ got }) => tell(`下載${c.name}… ${MB(got)} / ${MB(c.bytes)} MB`) });
        tell(`換成${c.name}，馬上就好…`);
        await change.use(new Blob([data], { type: 'model/gltf-binary' }), c.name, { checked: true });
      }
      onRuntime('coach-change', { phase: 'done', code: c.id }); gone = true; return true;
    } catch (error) {
      onFailure('levels', 'COACH_CHANGE_FAILED', { stage: c.id, error }); onRuntime('coach-change', { phase: 'failed', code: c.id });
      tell(`${c.name}沒有換成，網路好一點再點一次。`); return false;
    } finally { busy = null; }
  }
  // A picture as a texture, through the one that downloads (devices/net); null: it would not come, the name still stands there.
  async function picture(c, THREE) {
    try {
      const url = URL.createObjectURL(new Blob([await net.get(coachFile(c.picture), { what: 'Picture' })], { type: 'image/webp' }));
      try { const image = new Image(); image.src = url; await image.decode(); const map = new THREE.Texture(image); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; return map; } finally { URL.revokeObjectURL(url); }
    } catch (error) { onFailure('levels', 'COACH_PICTURE_FAILED', { stage: c.id, error }); return null; }
  }
  return {
    /** Who stands in the room (venues/cosplay.js): the coach's name, and the two beside her with their pictures. */
    async people(THREE) { const me = now(); return { me: me?.name || '你的教練', others: await Promise.all(coaches.filter(c => c !== me).slice(0, 2).map(async c => ({ id: c.id, name: c.name, ready: c.ready, map: await picture(c, THREE) }))) }; },
    /** A line of the room's own on the bar (Luna's clothes, coach/model/outfit.js); '' takes it away. */
    tell: text => { if (!busy) tell(text); },
    choose, chooseById: id => choose(coaches.findIndex(c => c.id === id)),
    enter() { line = ''; say('想讓誰當教練？點一下就換。'); },
    /** What the bottom bar asks (devices/bars choices). */
    get view() {
      const me = now();
      return { ask: '想讓誰當教練？', note: `現在：${me?.name || '你的 GLB'}`, warning: line, meters: [], options: coaches.map((c, index) => ({ index, text: c.name, ...(c === me ? { lacks: '現在的教練' } : c.ready ? { side: c.file ? `${MB(c.bytes)} MB` : '' } : { lacks: '準備中' }) })) };
    },
  };
}
