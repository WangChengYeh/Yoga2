const process = require("node:process");
const { execFileSync } = require("node:child_process");
const tmp = "tools/coach-glb/.lab-" + process.pid + ".mjs";
const fs = require("fs"),
  s = fs.readFileSync("tools/coach-glb/render_views.mjs", "utf8");
if (
  !s.includes("for (const [n, d] of Object.entries({ ...angles") ||
  !s.includes("window.result = { shots };")
)
  throw Error("Check render_views.mjs markers");
fs.writeFileSync(
  tmp,
  s
    .slice(0, s.indexOf("for (const [n, d] of Object.entries({ ...angles"))
    .replaceAll("1.55", "1.51666666667") +
    `
for(const [n,d] of Object.entries({front:0,angle:45,side:90,other:-45}))shoot(n,app,d)
function mouth(a,b){app.traverse(o=>{if(o.morphTargetInfluences){o.morphTargetInfluences[0]=a;o.morphTargetInfluences[1]=b;}})}
mouth(0,0);shoot('smile',app,0);mouth(1,0);shoot('open',app,0);mouth(0,1);
Object.assign(cam,{left:-.72,right:.72,top:.96,bottom:-.96}); cam.updateProjectionMatrix();cam.position.set(0,.87,5);cam.lookAt(0,.87,0);renderer.render(app,cam);shots.body=renderer.domElement.toDataURL('image/png');
` +
    s.slice(s.indexOf("window.result = { shots };")),
);

try {
  execFileSync(process.execPath, [tmp, ...process.argv.slice(2)], {
    stdio: "inherit",
  });
} finally {
  fs.unlinkSync(tmp);
}
