const process = require("node:process");
const fs=require('node:fs'), {execFileSync}=require('node:child_process');
const tmp='tools/coach-glb/.detail-'+process.pid+'.mjs';
const source=fs.readFileSync('tools/coach-glb/render_views.mjs','utf8');
fs.writeFileSync(tmp,source.replace('./luna_edges_3009/trim.mjs','./body-lab/local3088/trim.mjs'),{flag:'wx'});
try{execFileSync(process.execPath,[tmp,...process.argv.slice(2),'--trim'],{stdio:'inherit'});}
finally{fs.unlinkSync(tmp);}
