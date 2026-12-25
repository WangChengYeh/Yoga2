// Compare the three neutral plates and both sides of five lesson holds.
// Requires sharp and Noto Sans CJK TC. No retouching or local warps.
const process = require('node:process');
const console = require('node:console');
const { Buffer } = require('node:buffer');
const assert = require('node:assert/strict');
const { readFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const sharp = require('sharp');

const [refs, before, after, out] = process.argv.slice(2);
assert.ok(out, 'usage: node boards.cjs <AI folder> <before> <after> <output folder>');
const ink = '#162d37', slate = '#506770', green = '#007562', paper = '#f8f8f5';
const red = '#c64421', blue = '#39568d', rule = '#c3d2cf';
const w = 720, gap = 26, margin = 54, W = w*3 + gap*2 + margin*2;
const x = i => margin+(w+gap)*i;
function page(title, captions, number, count) {
  const labels = [], panels = [];
  const text = (x, y, str, size, color=ink, bold=false, anchor='start') =>
    labels.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${bold ? 700 : 400}" text-anchor="${anchor}">${str}</text>`);
  text(margin, 79, 'Luna Mei   /   '+title, 62, ink, true);
  text(W-margin-204, 75, 'Yoga2   #2232', 37, slate, false, 'end');
  labels.push(`<path d="M${W-margin-162} 39v40" stroke="${rule}" stroke-width="3"/>`);
  text(W-margin, 75, '0'+number+' / 0'+count, 37, slate, false, 'end');
  captions.forEach(([name,color], i) => {
    labels.push(`<path d="M${x(i)} 112h${w}" stroke="${i===2 ? green : rule}" stroke-width="4"/>`);
    text(x(i), 171, name, 43, color, true);
  });
  const panel = (i, top, input) => panels.push({left:x(i),top,input});
  async function save(name, height) {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}"><g font-family="Noto Sans CJK TC, sans-serif">${labels.join('')}</g></svg>`);
    await sharp({create:{width:W,height,channels:3,background:paper}})
      .composite([...panels,{input:svg}]).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(join(out,name+'.jpg'));
    console.log(name+'.jpg');
  }
  return {text,panel,save};
}

// The reference endpoints are the top of the bun and the floor in the
// original 448×1024 images. Scale uniformly to the original GLB height.
const views = [['front','正面',11,1004], ['side','側面',19,1002], ['back','背面',10,1000]];
async function standing([key,title,top,foot], number) {
  const p=page('站姿'+title, [['AI 參照圖',red],['修改前',blue],['修改後',green]],number,3);
  const file = join(refs,'ai-'+key+'.png'), ai = sharp(file);
  const {width,height} = await ai.metadata();
  assert.ok(width===448 && height===1024, 'Expected the three #2232 AI references');
  const h = 1566, scale = 1646.417*.9/(foot-top);
  const above = Math.round((1695-1646.417)*.9 - top*scale);
  const ref = await ai.resize({height:Math.round(height*scale)}).png().toBuffer({resolveWithObject:true});
  const left = Math.round((w-ref.info.width)/2);
  p.panel(0,196,await sharp(ref.data).extend({left,right:w-left-ref.info.width,top:above,
    bottom:h-above-ref.info.height,extendWith:'copy'}).png().toBuffer());
  for(const [i,dir] of [before,after].entries()){
    const image = sharp(join(dir,key+'.png'));
    const {width,height}=await image.metadata();
    assert.ok(width===900 && height===1740, 'Expected legs.mjs standing views');
    const shot=image.extract({left:50,top:0,width:800,height:1740}).resize(w);
    if (key==='side') shot.flop();
    p.panel(i+1,196,await shot.png().toBuffer());
  }
  const note=key==='side' ? '兩版模型都左右翻轉，與參照圖同向。' : '兩版模型使用相同站姿、鏡頭與光線。';
  p.text(margin,1831,'AI 圖依髮髻到腳底的高度等比縮放。'+note,35,slate);
  await p.save('standing-'+key,1874);
}

const poses=[['squat','深蹲'],['warrior','戰士二式'],['lunge','弓步'],['tree','樹式'],['fold','前彎']];
async function holds([key,title],number,a,b){
  const p=page(title,[['修改後全身',ink],['修改前膝部',blue],['修改後膝部',green]],number,5);
  for(const [i,side] of ['left','right'].entries()){
    const name = key+'-'+side, start=200+i*818;
    const {id,time} = b[name];
    const label = ['左膝','右膝'][i]+'   /   '+id+'   '+time+' 秒';
    p.text(margin,start+765,label,34,slate);
    for(const [j,[dir,shot]] of [[after,name],[before,name+'-knee'],[after,name+'-knee']].entries()){
      for(const k of ['id','time','side','yaw','w','h','pixelsPerMetre']) assert.equal(a[shot][k],b[shot][k],shot+' '+k);
      p.panel(j,start,join(dir,shot+'.png'));
    }
  }
  await p.save('pose-'+key,1827);
}
(async()=>{
  await mkdir(out,{recursive:true});
  for(const [i,view] of views.entries())await standing(view,i+1);
  const [a,b]=await Promise.all([before,after].map(async dir=>JSON.parse(await readFile(join(dir,'holds.json'),'utf8'))));
  for(const [i,pose] of poses.entries())await holds(pose,i+1,a,b);
})().catch(e=>{console.error(e);process.exitCode=1;});
