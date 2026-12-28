# Luna 雙腿 #2945

從合併 #2942 的檔案重建。Python 3.14、NumPy 2.5.5、SciPy 1.18.1。從專案根目錄執行以下指令，輸出另存。legs.py 取自 #2945 的量測程式，單位為毫米。

```sh
D=tools/coach-glb/luna_legs_2945
git show 09524f65b:public/models/luna-v2.glb > /tmp/shoulder.glb
python3 "$D/build.py" /tmp/shoulder.glb /tmp/legs.glb
shasum -a 256 /tmp/legs.glb  # 2e3760e77a5e7a4e86e75a8fbc13eb9ae696bfb5b05621a30aad668ae723504d
python3 "$D/legs.py" /tmp/legs.glb
python3 tools/coach-glb/same_but.py /tmp/shoulder.glb /tmp/legs.glb --may 'Body [0/0] below the chin'
node scripts/glb-ok.mjs /tmp/legs.glb
npm run build
python3 "$D/views.py" /tmp/shoulder.glb /tmp/legs-before
python3 "$D/views.py" /tmp/legs.glb /tmp/legs-after
```

腳跟後移，跟腱前收。小腿繞各自中軸收窄，膝窩至大腿下段用三次樣條漸變。以局部變形的逆轉置更新法線。現有 190259 面已達上限，這版沿用既有頂點與權重，未依補充建議新增頂點。深蹲放大仍有短直線，請複核。results 內 leg- 開頭的比較圖每組上排為 #2942，下排為新版。

樹式要沿大腿內側放腳掌。scripts/luna-frame.mjs 額外保留與 rig.js 相同的 20 段內側接觸點，避免只取全腿極值時缺少支撐點。更新模型後執行 node scripts/luna-frame.mjs 和 node --test tests/luna-frame.test.js。
