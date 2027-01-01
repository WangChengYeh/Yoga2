import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { certify } from './check.mjs';
import { rig, file } from './rig.mjs';

const lean = process.env.LEAN || 'lean';
const version = execFileSync(lean,['--version'],{encoding:'utf8'}).trim();
if(!version.startsWith('Lean (version 4.')) throw Error('Lean 4 required');
const directory = fileURLToPath(new URL('.',import.meta.url));
const root = 'test-results/luna-check';
mkdirSync(root,{recursive:true});
const dir = mkdtempSync(join(root,'joints-'));
const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex');
const sha = hash(), names=(await rig()).bones.map(b=>b.name);
console.log(dir,sha,version);
const run = (script,...args) => execFileSync(process.execPath,[join(directory,script+'.mjs'),...args],{maxBuffer:1<<24});
const prove = (name,source) => {
  const path = join(dir,name+'.lean');
  if(source)writeFileSync(path,source);
  execFileSync(lean,[path],{stdio:'inherit'});
};
prove('Elbow',run('../elbow/check'));
const workers = Math.min(4,availableParallelism());
async function shard(i) {
  for(const task of ['stress','motion']){
    await new Promise((resolve,reject)=>{
      const proc=spawn(process.execPath,[join(directory,task+'.mjs'),dir,String(i),String(workers)],{stdio:'inherit'});
      proc.on('error',reject);
      proc.on('exit',code=>code===0?resolve():reject(Error(task+' shard '+i+' exited '+code)));
    });
  }
}
const jobs=Array.from({length:workers},(_,i)=>shard(i));
const ranges=join(dir,'elbows.jsonl');
const sweep=promisify(execFile)(process.execPath,[join(directory,'../elbow/sweep.mjs')],{maxBuffer:1<<24});
const [{stdout,stderr}] = await Promise.all([sweep,...jobs]);
process.stderr.write(stderr);
writeFileSync(ranges,stdout);
prove('Elbows',run('../elbow/certify',ranges));

const errors=certify(dir,names);
if(errors.length)console.error(errors);
prove('Body');
if(errors.length || hash()!==sha)throw Error('Joint regression or model changed during scan');
writeFileSync(join(dir,'verified.json'),JSON.stringify({sha,version,joints:names.length}));
console.log('LUNA_JOINTS_VERIFIED',sha);
