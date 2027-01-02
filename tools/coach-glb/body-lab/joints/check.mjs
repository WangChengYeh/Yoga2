import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clips, frames } from './rig.mjs';

export function collect(dir, names) {
  const load = key => JSON.parse(readFileSync(join(dir,key+'.json'),'utf8'));
  const stress = {}, motion = {};
  if (names.length!==52 || new Set(names).size!==52) throw Error('Missing joint');
  for (const name of names) {
    const {faces,bins} = load('joint-'+name);
    if (bins.length!==181 || (name!=='Hips' && !(faces>0))) throw Error('Missing stress '+name);
    stress[name] = bins.map(row => {
      if (row.length!==5 || row[4]!==360 || !row.every(Number.isSafeInteger) || row.some(v=>v<0) ||
          row[0]>1e6 || row[1]>1e6 || row[2]>=360 || row[3]>=360) throw Error('Invalid stress '+name);
      return row.slice(0,2);
    });
  }
  for (const clip of clips) {
    const entry = load(clip.id);
    if (entry.frames!==frames(clip)) throw Error('Incomplete '+clip.id);
    motion[clip.id] = names.map(name => {
      const {angle,peaks,at} = entry.regions[name];
      if (peaks.length!==4 || at.length!==4 || ![angle,...peaks,...at].every(v=>Number.isSafeInteger(v)&&v>=0)
          || angle>18000 || at.some(i=>i>=entry.frames) || peaks.slice(0,3).some(x=>x>1e6)) throw Error('Invalid motion '+clip.id+' '+name);
      return peaks;
    });
  }
  return {names,stress,motion};
}

export function compare(now,base) {
  if (JSON.stringify(now.names)!==JSON.stringify(base.names)) throw Error('Skeleton changed; review the joint mapping');
  const rows=[], errors=[];
  const ids = new Set(clips.map(c => c.id));
  if (ids.size !== clips.length) throw Error('Duplicate motion ID');
  for (const [label, table] of [['reference', base.motion], ['motion', now.motion]]) {
    for (const id of ids) {
      if (!Object.hasOwn(table, id) || table[id]?.length !== now.names.length)
        throw Error('Missing ' + label + ' ' + id);
    }
    for (const id of Object.keys(table)) if (!ids.has(id)) throw Error('Unexpected ' + label + ' ' + id);
  }
  const total=clips.reduce((n,c)=>n+frames(c),0);
  for (const [i,name] of now.names.entries()) {
    const delta=[0,0,0,0,0,0], where=['','','','','',''];
    const compareOne = (value,ref,key,start) => {
      if(!ref || value.length!==ref.length || !ref.every(Number.isSafeInteger)) throw Error('Missing reference '+key);
      value.forEach((x,k)=>{
        const j=start+k;
        if (x-ref[k]>delta[j]) {delta[j]=x-ref[k];where[j]=key;}
      });
    };
    now.stress[name].forEach((pair,k)=>compareOne(pair,base.stress[name][k],k+'°',4));
    let peak=0;
    for(const {id} of clips) {
      const values=now.motion[id]?.[i];
      if (!values) throw Error('Missing motion '+id);
      compareOne(values,base.motion[id][i],id,0);
      peak=Math.max(peak,values[3]);
    }
    const args=[clips.length,total,now.stress[name].length,360,...delta,peak];
    rows.push({name,args,where});
    if (clips.length!==58 || total!==86965 || args[2]!==181 || !(peak>0 && peak<=8000)
        || delta.some((v,j)=>v>(j===3?400:5000))) errors.push({name,delta,where,peak});
  }
  return {rows,errors};
}

export function certify(dir,names) {
  const now=collect(dir,names);
  const baseline=JSON.parse(readFileSync(new URL('reference.json',import.meta.url),'utf8'));
  const {rows,errors}=compare(now,baseline);
  writeFileSync(join(dir,'summary.json'),JSON.stringify({rows,errors},null,2));
  const counts = clips.map(c => [c.id, frames(c)]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const coverage = counts.map(([id, n]) => '(' + JSON.stringify(id) + ', ' + n + ')').join(', ');
  const lean=readFileSync(new URL('Bounds.lean',import.meta.url),'utf8');
  writeFileSync(join(dir,'Body.lean'),lean+'\ntheorem checkedClips : expectedClips = ['+coverage+'] := by decide\n'+rows.map(({name,args})=>
    'theorem checked'+name+' : accepts '+args.join(' ')+' = true := by decide').join('\n')+'\n');
  return errors;
}
