// 流程層・Cosplay 館 (docs/MODULES.md): who one can have as the coach, and changing to them. It says what the bottom bar
// asks (view), and choose(i) downloads that coach (devices/net), keeps it (coach-glb.js, the one that changes the coach)
// and starts the page again; she comes back at this building's door (devices/code keepPlace).
import { failedAloud } from './rooms.js?v=0.21.42';
import { COACHES, coachFile, coachNow, coachUnder, isEdited, spaced } from '../coach/model/coaches.js?v=0.21.42';
import { net as theNet } from '../devices/net/index.js?v=0.21.42';
import { createCoachSwitch } from '../coach/model/coach-glb.js?v=0.21.42';

const MB = n => (n / 1e6).toFixed(1);
/** current(): the name the coach's GLB is kept under, or null for Luna. changed(): draw the bar again. */
export function createWardrobe({ clothes = null /* coach/model/clothes.js */, mine = null /* flow/my-outfit.js */, edit = null /* flow/look-editor.js */, current = () => null, changed = () => {}, say = () => {}, here = () => true /* still in this room */, onRuntime = () => {}, onFailure = () => {}, coaches = COACHES, net = theNet, change = createCoachSwitch() } = {}) {
  let redraw = null, drawnFor; // the room's people, drawn again when the coach is no longer the one they were drawn for (issue 1126)
  let busy = null, line = '', page = 'coach', gone = false, listening = false, theirs = { who: '', list: [] }, removing = false, warned = false; // warned: an edited look that could not be kept would be gone // theirs: another string's 造型 (issue 1087) // gone: changed, and the page is starting again: a second tap would write the file once more under it (issue 926)
  const now = () => { const id = coachNow(current())?.id; return coaches.find(c => c.id === id) || null; };
  const under = () => coachUnder(current()); // in clothes of the person's own: the coach it was made of
  const edited = () => (isEdited(current()) ? under() : null); // in a look edited here: the coach it was made of
  const inMine = () => Boolean(under()) && !isEdited(current()); // in one of 我的造型 as it was made, not in one edited since
  const tell = text => { if (line !== text) { line = text; changed(); } };
  // The pages on the one panel: who is the coach; which top; which trousers.
  const PAGES = { top: { ask: '想穿哪件衣服？', own: '原本的衣服' }, bottom: { ask: '想穿哪條褲子？', own: '原本的褲子' } };
  const turn = to => { page = to; line = ''; listening = false; removing = false; changed(); say(to === 'coach' ? '想讓誰當教練？' : to === 'mine' ? '做一套自己的造型。' : to === 'theirs' ? '按一下就穿上。' : PAGES[to].ask); if (to === 'mine') mine.watch(); return true; };
  // Two stands beside the coach. Show anyone without a stand on their choice button instead.
  const beside = me => coaches.filter(c => c !== me).slice(0, 2);
  const options = () => {
    if (page === 'coach') { const me = now(), stands = beside(me); return [...coaches.map(c => ({ text: c.name, ...(c !== me && !stands.includes(c) && c.picture ? { picture: coachFile(c.picture) } : {}), does: () => coach(c), ...(c === me ? { lacks: '現在的教練' } : c.ready ? { side: c.file ? `${MB(c.bytes)} MB` : '' } : { lacks: '準備中' }) })),
      ...(mine ? [{ text: '我的造型', side: { sent: '製作中', failed: '沒做成' }[mine.view.state] || '', does: () => turn('mine') }] : []),
      // 造型編輯: the editor over the page, with the coach who is here; the look edited last can be put on again after another coach.
      // In an edited one the coach as she was before is one tap away, by a name that says so (issue 3124); the edited one stays kept.
      ...(edited() ? [{ text: '原來的造型', side: edited().name, does: () => original(edited()) }] : []),
      ...(edit?.there ? [{ text: '造型編輯', side: '圈範圍、貼照片', does: () => edit.open() }, ...(edit.kept ? [{ text: '改好的造型', side: edit.kept, does: () => edit.again() }] : [])] : []),
      ...(clothes ? [{ text: '換衣服', side: clothes.worn('top')?.name || '', does: () => turn('top') }, { text: '換褲子', side: clothes.worn('bottom')?.name || '', does: () => turn('bottom') }] : [])]; }
    // 移除造型 (issue 1146): a tap then takes one off, until 好了.
    if (page === 'mine' && removing) return [...(mine.made || []).map(o => ({ text: `造型 ${o.number}`, picture: o.picture, side: '按一下拿掉', does: () => mine.remove(o.id) })), { text: '好了', side: '不再移除', does: () => { removing = false; line = ''; changed(); return true; } }];
    if (page === 'mine') return [...(mine.made || []).map(o => ({ text: `造型 ${o.number}`, picture: o.picture, does: () => mine.again(o.id), ...(o.worn && inMine() ? { lacks: '穿著' } : { side: o.coach }) })), ...(mine.made?.length ? [{ text: '移除造型', side: '不滿意的拿掉', does: () => { removing = true; tell('按一下要拿掉的造型；只從你的清單拿掉。'); return true; } }] : []), { text: '① 存參考圖', side: mine.view.coach, does: () => mine.reference() }, { text: '② 上傳新造型', tap: true, ...(mine.view.state === 'sent' ? { lacks: '製作中' } : {}), does: () => mine.upload() },
      { text: '看別人的造型', side: '輸入字串', does: () => { listening = true; tell('請按麥克風說，或打朋友給你的字串（16 個英文字母和數字，或一個名字）'); return true; } }, { text: '回上一頁', does: () => turn('coach') }];
    // Another string's (issue 1087: 「輸入別人的 string 就可以拿他的東西」): a tap puts it on, and it joins 我的造型.
    if (page === 'theirs') { const on = mine.made.find(o => o.worn && inMine()); return [...theirs.list.map((o, i) => ({ text: `造型 ${i + 1}`, picture: mine.picture?.(o.id), does: () => mine.again(o.id, o.coachId), ...(on?.id === o.id ? { lacks: '穿著' } : { side: o.coach }) })), { text: '回上一頁', does: () => turn('mine') }]; }
    // An edited one: what it came in is the edit, and the coach as she was is here too (issue 3124). What is made for that coach's own model is there again once she is back.
    const on = clothes.worn(page), of = edited(); return [...clothes.all(page).map(g => ({ text: g.name, does: () => garment(g), ...(g === on ? { lacks: '穿著' } : {}) })), { text: of ? '改好的造型' : PAGES[page].own, does: () => garment(null), ...(on ? {} : { lacks: '穿著' }) },
      ...(of ? [{ text: '原來的造型', side: of.name, does: () => original(of) }] : edit?.kept && edit.kept === now()?.name ? [{ text: '改好的造型', side: edit.kept, does: () => edit.again() }] : []), { text: '回上一頁', does: () => turn('coach') }];
  };
  // 「原來的造型」: that coach in her own clothes, whatever was put on over them before.
  async function original(c) {
    if (!await coach(c) || gone) return false; const said = line;
    for (const kind of ['top', 'bottom']) if (clothes?.worn(kind)) await clothes.wear(kind, null);
    line = said; changed(); return true;
  }
  async function garment(g) {
    if (busy || gone) return false; const kind = page, name = g?.name || (edited() ? '改好的造型' : PAGES[kind].own); if (clothes.worn(kind) === g) { tell(`現在穿的就是${name}。`); return false; }
    busy = g || kind; tell('換衣服…'); const done = await clothes.wear(kind, g?.id || null); busy = null; line = done ? '' : `${name}沒有換成，網路好一點再點一次。`; changed(); return done;
  }
  async function choose(i) { if (page === 'mine') line = ''; return (await options()[i]?.does()) || false; } // on 我的造型 its own progress shows once a choice is made
  async function coach(c) {
    if (!c || busy || gone) return false;
    if (!c.ready) { tell(`${c.name}還在準備，好了就可以換。`); return false; }
    if (c === now()) { tell(`現在的教練就是${c.name}。`); return false; }
    if (edited() && edit?.keep && !warned) { busy = c; const kept = await edit.keep(); busy = null; if (!kept) { warned = true; tell('改好的造型沒有地方存，換掉就不見了。先到「造型編輯」匯出 GLB；還是要換，再按一次。'); return false; } }
    warned = false; busy = c; onRuntime('coach-change', { phase: 'start', code: c.id });
    try {
      if (!c.file) { tell(`換回${c.name}，要等一下…`); gone = !(await change.luna({ waits: tell })); }
      else {
        tell(`下載${c.name}… 0 / ${MB(c.bytes)} MB`);
        const data = await net.get(coachFile(c.file, c.sha), { bytes: c.bytes, what: 'Coach', onProgress: ({ got }) => tell(`下載${c.name}… ${MB(got)} / ${MB(c.bytes)} MB`) });
        tell(`換成${c.name}，馬上就好…`);
        gone = !(await change.use(data, c.name, { checked: true, waits: tell })); // the page stays (issue 1107); gone: it starts again
      }
      onRuntime('coach-change', { phase: 'done', code: c.id }); tell(`換好了，現在是${spaced(c.name).trimEnd()}。`); return true;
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
    async people(THREE) { const me = now(); drawnFor = current(); return { whenChanged: fn => { redraw = fn; }, me: me?.name || under()?.name || '你的教練', others: await Promise.all(beside(me).map(async c => ({ id: c.id, name: c.name, ready: c.ready, map: await picture(c, THREE) }))) }; },
    /** A line of the room's own on the bar (Luna's clothes, coach/model/outfit.js); '' takes it away. */
    tell: text => { if (!busy) tell(text); },
    choose, chooseById: id => coach(coaches.find(c => c.id === id)),
    /** What was said while a string is listened for (看別人的造型). → the answer, or null when it was not for this. */
    heard(said) {
      if (!listening || !String(said || '').trim()) return null; listening = false; tell('找這個字串的造型…');
      void mine.browse(said).then(got => { if (!got.ok) { tell(got.why); if (here()) say(failedAloud(got.why)); return; } theirs = { who: String(said).trim(), list: got.list.slice(-40) /* as many as one's own list holds (my-outfit.js) */ }; if (here()) turn('theirs'); /* else she said 「按一下就穿上。」 in the town */ });
      return '好，我去主機找。';
    },
    enter() { line = ''; warned = false; page = 'coach'; listening = false; removing = false; mine?.watch(false); void edit?.read?.().then(() => changed()); say('想讓誰當教練？點一下就換。'); },
    /** What the bottom bar asks (devices/bars choices). */
    get view() {
      if (redraw && current() !== drawnFor) { drawnFor = current(); const again = redraw; redraw = null; void again(); }
      const me = now();
      return { doing: '換教練、換衣服', ask: page === 'coach' ? '想讓誰當教練？' : page === 'mine' ? (removing ? '要拿掉哪一套？' : '存參考圖 → 請 AI 換衣服 → 上傳') : page === 'theirs' ? `${theirs.who} 的造型：按一下穿上` : PAGES[page].ask, note: `現在：${me?.name || (under() ? `${under().name}・${isEdited(current()) ? '造型編輯' : '我的造型'}` : '你的 GLB')}`, warning: page === 'mine' || page === 'theirs' ? line || mine.view.line : line, meters: [], ...(listening ? { write: '例如：637502eb60b8d988' } : {}), options: options().map(({ does, ...o }, index) => ({ index, ...o })) };
    },
  };
}
