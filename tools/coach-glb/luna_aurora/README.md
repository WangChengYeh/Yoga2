# Luna Aurora

This candidate starts from the published Iris binary at Yoga2 commit
9ee88d7e25a47ba1468655337ffa94d69c7eda01. Run Mira first, then Aurora.
Both steps verify the SHA-256 of their inputs. The app needs no additional
runtime dependencies.

## Rebuild the model and manifest

Run the commands below at the project root in a clean checkout with the
Aurora patch applied. The instructions in luna_mira/README.md describe the
intermediate stage in isolation. For Aurora compare the bundled GLB to the
output of the second stage as shown below.

The build used Python with NumPy 2.3.5, SciPy 1.17.0, Pillow 13.0.0 and
OpenCV 5.1.0. Node.js 24.24.0 ran the texture tools. Encoder and numerical
library versions can affect byte-for-byte reproducibility.

~~~sh
set -e
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
git show 9ee88d7e25a47ba1468655337ffa94d69c7eda01:public/models/luna-v2.glb > Iris.glb
git show 9ee88d7e25a47ba1468655337ffa94d69c7eda01:public/models/luna-source.json > Iris.json
npm install --prefix tools/coach-glb --no-save --package-lock=false pngjs@7.0.0 sharp@0.35.6 @napi-rs/canvas@0.1.100
python tools/coach-glb/luna_mira/build.py Iris.glb Luna-Mira.glb
python tools/coach-glb/luna_mira/manifest.py Iris.json Luna-Mira.glb Mira.json
python tools/coach-glb/luna_aurora/model.py Luna-Mira.glb Luna-Aurora.glb
python tools/coach-glb/luna_aurora/manifest.py Mira.json Luna-Aurora.glb Aurora.json
echo "9f41488e3fe6550d2355b891f2fa12d08756faab33b2f71424d4cb44b7b038c5  Luna-Aurora.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node scripts/glb-ok.mjs Luna-Aurora.glb
~~~

Aurora SHA-256 is 9f41488e3fe6550d2355b891f2fa12d08756faab33b2f71424d4cb44b7b038c5.

## Visual changes and rig

* Sculpt cheeks, nose and jaw, shade the irises, and refine lip transitions.
* Couple the cheek lift and lower lids to the existing smile transition.
  The app still uses mouthClosed and mouthOpen.
* Sweep tapered hair over the temples, reshape the crown and nape, and
  add a higher coiled bun and pearl studs on the head joint.
* Refine the shoulder profile, collar and waist. Re-bake the tank top edges
  into the existing Body image. Keep Mira's body skin weights and skeleton.
* Preserve the source model license, 52 joints, 14 material slots and
  eight embedded images. The resulting high-detail model has 211,757
  triangles. Check frame time on target phones before rollout.
