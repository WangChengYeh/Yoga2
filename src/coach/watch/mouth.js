// The coach's mouth while she speaks (issue 1347: 「需要對嘴、不一定要露牙」). Her GLB carries one morph target, mouthOpen:
// the lower jaw turned down about its hinge (tools/coach-glb/mouth_open.py). The speech engines say no more than when a
// line starts and ends, so the mouth follows the line's own text: one opening a syllable (a Chinese character, or about
// three letters of a word), closed at punctuation, at the pace the voice speaks. Teeth: the model's own (teeth.py in
// public/models/luna-source.json's build, #1527) show between the lips.
export const SYLLABLES_A_SECOND = 4.6;   // Mandarin TTS at rate 1: about 4.5 to 5 characters a second
const LUNA_NORMAL = .45, LUNA_EMPHASIS = .60;
const OPEN_MOST = .8;                    // the jaw at 1 shows the painted teeth too tall
/** How long the lips take to open for a line, or to close after it. */
export const CLOSE_SECONDS = .18;
const PAUSE = /[，。、！？；：,.!?;:…\s「」『』（）()]/;

/** The line as syllables: [{ open, length }] in syllables; a pause closes the mouth for about half a syllable or more. */
export function syllables(text = '', luna = false) {
  const out = [];
  for (const part of String(text).match(/[A-Za-z']+|\d+|[^\sA-Za-z'\d]/gu) || []) {
    if (PAUSE.test(part)) {
      // Accent only the last voiced syllable before an exclamation mark.
      if (luna && /[!！]/.test(part) && out.at(-1)?.open) out.at(-1).open = LUNA_EMPHASIS;
      out.push({ open: 0, length: /[，、,\s]/.test(part) ? .6 : 1.2 });
      continue;
    }
    const count = /^[A-Za-z']+$/.test(part) ? Math.max(1, Math.round(part.length / 3)) : /^\d+$/.test(part) ? part.length : 1;
    for (let i = 0; i < count; i++) {
      const code = part.codePointAt(Math.min(i, part.length - 1)) + i * 7;
      const open = luna ? LUNA_NORMAL : .55 + .45 * ((code * 2654435761 >>> 0) % 1000) / 1000;
      out.push({ open, length: 1 });
    }
  }
  return out;
}

/** How far the mouth is open, 0..1, `seconds` into a line being spoken; 0 when she is not speaking. */
export function mouthAmount(speaking, seconds, text = '', luna = false) {
  if (!speaking || !(seconds >= 0)) return 0;
  const list = syllables(text, luna);
  if (!list.length) return (luna ? LUNA_NORMAL : OPEN_MOST * .70) * (.5 + .5 * Math.abs(Math.sin(seconds * Math.PI * SYLLABLES_A_SECOND)));   // words unknown
  const total = list.reduce((sum, s) => sum + s.length, 0);
  let at = (seconds * SYLLABLES_A_SECOND) % total;   // a voice slower than the pace goes on round the line, never stops dead
  for (const s of list) {
    if (at < s.length) return s.open ? (luna ? s.open : OPEN_MOST * s.open) * Math.sin(Math.PI * at / s.length) : 0;
    at -= s.length;
  }
  return 0;
}

// The lips are a loop of fixed length, so a mouth that opens higher gets narrower (the person, 2026-12-31: 「你只要守住边长加总守恒就好」).
// The loop is Luna's inner lip edge, corner to corner along the upper lip and back along the lower: 107.1 mm with her mouth shut.
// Most of her mouth's morphs make it longer; mouthNarrow, her corners drawn in, takes about 14.5 mm off at 1. LIP_LOOP says how much
// mouthNarrow brings the loop back to 107.1 mm: a fit to 300 mouths measured on the GLB, off by .25 mm at most. tests/lip-loop.test.js
// measures the loop on the model itself, so a new model whose mouth moves otherwise fails there until these numbers are fitted again.
const LIP_LOOP = { mouthOpen: .743, open2: .15, lipsApart: 1.587 /* 1 - mouthClosed */, apart2: .849, openApart: .384, viseme_ee: .615, viseme_oh: -.787, viseme_ou: -.879, mouthSmile: .148 };
const NARROW_MOST = .96;                 // as far as the model was checked in a mix with the other morphs (tools/coach-glb/face-lab/jaw)

/** For these morph weights, the { mouthNarrow, mouthClosed } that keep the lip loop's length. Where the corners can come in no further
 *  (an accent, a wide 咿) the lips part a little less instead: a loop that stays wide cannot open as high. */
export function lipLoop({ mouthOpen = 0, mouthClosed = 1, viseme_ee = 0, viseme_oh = 0, viseme_ou = 0, mouthSmile = 0 }) {
  const k = LIP_LOOP, apart = 1 - mouthClosed, slope = k.lipsApart + k.openApart * mouthOpen;
  const others = k.mouthOpen * mouthOpen + k.open2 * mouthOpen * mouthOpen + k.viseme_ee * viseme_ee + k.viseme_oh * viseme_oh + k.viseme_ou * viseme_ou + k.mouthSmile * mouthSmile;
  const narrow = others + slope * apart + k.apart2 * apart * apart;
  if (narrow <= NARROW_MOST) return { mouthNarrow: Math.max(0, narrow), mouthClosed };
  const room = Math.max(0, NARROW_MOST - others), most = (Math.sqrt(slope * slope + 4 * k.apart2 * room) - slope) / (2 * k.apart2);   // how far apart leaves mouthNarrow at NARROW_MOST
  return { mouthNarrow: NARROW_MOST, mouthClosed: 1 - Math.min(apart, most) };
}

/** The model's mouth: every mesh with a mouthOpen (or jawOpen / viseme_aa) morph target. */
export function createMouthMotion(model) {
  const targets = [];
  model?.traverse?.((mesh) => {
    const dictionary = mesh.morphTargetDictionary || {};
    const name = Object.keys(dictionary).find((key) => /^(jawOpen|mouthOpen|viseme_aa)$/i.test(key));
    if (name && mesh.morphTargetInfluences) targets.push({ mesh, index: dictionary[name] });
  });
  // Lips closed while she is not speaking (#1549 「先把牙齒藏起來，然後才開始講話」): a coach whose GLB has mouthClosed
  // (tools/coach-glb/mouth_closed.py) keeps her lips shut, the photo's smile with its teeth only while a line is said. It eases
  // over CLOSE_SECONDS both ways, so the teeth do not flash at each pause between syllables.
  const closing = [];
  model?.traverse?.((mesh) => { const index = mesh.morphTargetDictionary?.mouthClosed; if (Number.isInteger(index) && mesh.morphTargetInfluences) closing.push({ mesh, index }); });
  // Luna's neutral mesh is already a wide toothy smile. Keep the corners in
  // during speech and let each syllable release a little more of that smile.
  // Uploaded coaches and coaches without this expression retain their own range.
  const luna = model?.userData?.yoga2CoachLook === 'luna-soft-v1' && model.userData.asset !== 'uploaded-glb' && closing.length > 0;
  const narrowing = [];
  model?.traverse?.((mesh) => { const index = mesh.morphTargetDictionary?.mouthNarrow; if (Number.isInteger(index) && mesh.morphTargetInfluences) narrowing.push({ mesh, index }); });
  const drawIn = (value) => { for (const t of narrowing) t.mesh.morphTargetInfluences[t.index] = value; };
  // From the weights as they stand (every part of her carries the same); twice gives the same. Talking and singing both end their frame with it.
  const keepLipLoop = () => {
    if (!narrowing.length) return;
    const { morphTargetDictionary: at, morphTargetInfluences: weights } = narrowing[0].mesh, now = {};
    for (const name in at) now[name] = weights[at[name]];
    const loop = lipLoop(now);
    drawIn(loop.mouthNarrow);
    for (const t of closing) t.mesh.morphTargetInfluences[t.index] = loop.mouthClosed;
  };
  let amount = 0, closed = 1, last = null;
  const shut = (value) => { closed = value; for (const t of closing) t.mesh.morphTargetInfluences[t.index] = closed; };
  shut(1);

  function move(value, goal, now) {
    amount = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    for (const t of targets) t.mesh.morphTargetInfluences[t.index] = amount;
    if (!closing.length) return;
    const dt = last === null ? 0 : Math.max(0, Math.min(.25, now - last)); last = now;
    const step = dt / CLOSE_SECONDS;
    shut(closed + Math.max(-step, Math.min(step, goal - closed)));
  }
  return {
    supported: targets.length > 0, mode: targets.length ? 'blendshape' : 'none',
    get amount() { return amount; }, get closed() { return closed; },
    /** After other morphs were set beside these (a sung vowel): the corners drawn in for the mouth as it now is. */
    keepLipLoop,
    /** Direct control of the original morphs, including the full smile, which does stretch the lips. */
    setAmount(value, speaking = value > 0, now = globalThis.performance ? performance.now() / 1000 : 0) {
      move(value, speaking ? 0 : 1, now);
      if (luna) { if (speaking) drawIn(0); else keepLipLoop(); }
    },
    /** While a line is said. At a comma or a full stop Luna's lips meet: a little apart, they show a thin row of teeth (issue 2473). The others go from a whole smile to none: theirs would flash. */
    setSpeech(speaking, seconds, text, now) {
      const value = mouthAmount(speaking, seconds, text, luna);
      const lipClosure = !luna ? 0 : value ? .80 - .20 * value / OPEN_MOST : 1;
      move(value, speaking ? lipClosure : 1, now);
      if (luna) keepLipLoop();
    },
  };
}
