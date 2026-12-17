// 骨頭的名字 (docs/MODULES.md「一件事一套邏輯」): a coach's bones by their plain names ('LeftUpLeg'), whatever her file calls them.
// A file may put a name of its own before each ('mixamorig:LeftUpLeg'), and the loader takes the colon out of it. Four
// places each cut the part before a colon: with 阿中 and 阿橘 the shows found no leg, hand or finger to move (issue 914).
/** { plain name: bone } of a model; the first one where two share a name. */
export function bonesOf(model) {
  const all = []; model?.traverse(o => { if (o.isBone) all.push(o); });
  const before = all.map(b => /^(.*?)Hips$/.exec(b.name)?.[1]).find(p => p !== undefined) ?? '', out = {};
  for (const b of all) { const name = (before && b.name.startsWith(before) ? b.name.slice(before.length) : b.name).replace(/^.*[:|]/, ''); out[name] ??= b; }
  return out;
}
