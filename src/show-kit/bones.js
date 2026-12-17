// 骨頭的名字 (docs/MODULES.md「一件事一套邏輯」): a coach's bones by their plain names ('LeftUpLeg'), whatever her file calls them.
// A file may put a name of its own before each ('mixamorig:LeftUpLeg'), and the loader takes the colon out of it. Four
// places each cut the part before a colon: with 阿中 and 阿橘 the shows found no leg, hand or finger to move (issue 914).
/** { plain name: bone } of a model; the first one where two share a name. */
export function bonesOf(model) {
  const all = []; model?.traverse(o => { if (o.isBone) all.push(o); });
  // From the knuckles too: a coach one changes to has her 22 joints renamed (glb-avatar.js) and her fingers not, so her
  // hips tell nothing of the name before a finger, and 阿中's hands stayed open in the app (issue 910 again).
  const before = [...new Set(all.map(b => /^(.+?)(?:Hips|(?:Left|Right)Hand(?:Thumb|Index|Middle|Ring|Pinky)1)$/.exec(b.name)?.[1]).filter(Boolean))], out = {};
  for (const b of all) { const own = before.find(p => b.name.startsWith(p)), name = (own ? b.name.slice(own.length) : b.name).replace(/^.*[:|]/, ''); out[name] ??= b; }
  return out;
}
