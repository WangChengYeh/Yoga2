#!/usr/bin/env node
// Production entry point. Publish the output only after Khronos validation.
import {mkdtemp,readFile,link,rm,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import validator from 'gltf-validator';

const [input,output,...options]=process.argv.slice(2);
if(!input||!output){
 console.error('Usage: node glb-pipeline.mjs input.glb output.glb [--materials 0,1] [--rim 2] [--pad 12]');
 process.exit(2);
}
const script=path.join(path.dirname(fileURLToPath(import.meta.url)),'glb-auto.py');
let temp;
try{
 const dest=path.resolve(output);
 if(path.resolve(input)===dest)throw Error('Input and output must differ');
 try{await access(dest);throw Error('Output already exists')}catch(e){if(e.code!=='ENOENT')throw e}
 temp=await mkdtemp(path.join(path.dirname(dest),'.glb-pipeline-'));
 const staged=path.join(temp,'result.glb');
 const run=spawnSync(process.env.GLB_PYTHON||'python3',[script,path.resolve(input),staged,...options],
  {encoding:'utf8',maxBuffer:8*1024*1024});
 if(run.error)throw run.error;
 if(run.status!==0)throw Error(run.stderr||'GLB processing failed');
 const report=await validator.validateBytes(new Uint8Array(await readFile(staged)),{maxIssues:100000});
 if(report.issues.truncated)throw Error('Khronos validation report was truncated');
 if(report.issues.numErrors)throw Error('Khronos validation failed with '+report.issues.numErrors+' errors');
 await link(staged,dest); // Atomic, and never replaces an existing output.
 const {materials}=JSON.parse(run.stdout);
 console.log(JSON.stringify({output:dest,processing:{materials},
  validation:{errors:report.issues.numErrors,warnings:report.issues.numWarnings}},null,2));
}catch(e){console.error(e.message);process.exitCode=1}
finally{if(temp)await rm(temp,{recursive:true,force:true})}
