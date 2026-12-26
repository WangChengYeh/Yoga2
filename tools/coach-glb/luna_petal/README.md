# Luna Petal

This candidate starts from the published Iris binary at Yoga2 commit
9ee88d7e25a47ba1468655337ffa94d69c7eda01. Run Mira, Aurora and finally Petal.
All three steps verify the SHA-256 of their inputs. The app needs no additional
runtime dependencies.

## Rebuild the model and manifest

Run the commands below at the project root in a clean checkout with the
Petal patch applied. The instructions in luna_mira/README.md describe the
intermediate stage in isolation. For Petal compare the bundled GLB to the
output of the third stage as shown below.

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
python tools/coach-glb/luna_petal/model.py Luna-Aurora.glb Luna-Petal.glb
python tools/coach-glb/luna_petal/manifest.py Aurora.json Luna-Petal.glb Petal.json
echo "deb16b6a99a88b7b8e691729272e8d002e32b40a84a8d50fe514c7ecf03662b2  Luna-Petal.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
node scripts/glb-ok.mjs Luna-Petal.glb
~~~

Petal SHA-256 is deb16b6a99a88b7b8e691729272e8d002e32b40a84a8d50fe514c7ecf03662b2.

## Rig and mesh

The final stage reshapes the head surface, lip contours and oral cavity
in all three poses. It rebuilds the upper tooth strip as eight individually
shaded crowns. It keeps the 52 joints and the mouthClosed and mouthOpen
controls. The standalone model is rigged. The app drives the poses.

The published model license still applies. See public/models/LUNA-LICENSE.txt.
