from pathlib import Path

s = Path("tools/coach-glb/render_views.mjs").read_text()
s = (
    s[: s.index("for (const [n, d] of Object.entries({ ...angles")]
    + """
const meshes = [];
app.traverse(o=>{if(o.isMesh)meshes.push(o)});
const hide = counts=>meshes.forEach(o=>{if(counts.includes(o.geometry.attributes.position.count))o.visible=false});
shoot('original',app,0);
hide([1044,8492,6113,1860]);
shoot('clear',app,0);
shoot('profile',app,90);
hide([1080]);
shoot('browless',app,0);
app.overrideMaterial=new THREE.MeshNormalMaterial();
shoot('normals',app,0);
"""
    + s[s.index("window.result = { shots };") :]
)
import subprocess, tempfile

with tempfile.NamedTemporaryFile(
    mode="w", dir="tools/coach-glb", suffix=".mjs"
) as runner:
    runner.write(s)
    runner.flush()
    subprocess.run(
        [
            "node",
            runner.name,
            "public/models/luna-v2.glb",
            str(Path(__file__).resolve().parent),
        ],
        check=True,
    )
