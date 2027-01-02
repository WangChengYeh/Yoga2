# Luna 背側修模與動作比對

Body Lab　／　Wang C.Y.　·　[前胸局部](PETAL_FLOW.md)　·　[正面緊身衣](SUIT_FLOW.md)　·　[發布流程](../../../docs/GLB_RELEASE_FLOW.md)

## 固定基準

先保留原始 GLB、造型、SHA-256 與要保護的部位。調整臀部時，以同款褲型的未修形版本為基準。Cosplay 館的「01 花瓣胸貼」使用整套身形和丁字褲。選單代號為 `luna-petal`，遊戲載入 `luna-curve.json` 和 `luna-curve.jpg`。深度只取 Body 網格。

從專案根目錄執行。使用專案 Node、Chrome 和含 NumPy、SciPy、Pillow、Matplotlib、jpeglib 1.0.2 的 Python。每輪使用新的資料夾，保留既有基準。

```sh
lab=tools/coach-glb/body-lab
out=$(mktemp -d)
echo "$out"
npm run build
python3 tools/coach-glb/luna_curve.py "$out/before.glb"
shasum -a 256 "$out"/*.glb
node "$lab/views.cjs" "$out/before.glb" "$out/before" --curve
```

## AI 參考圖

已有指定的目標就沿用。首次製作時，附上 `before/curve.png`，給 ImageGen 下段指令。保存選好的原始輸出為 `$out/target.png`，記錄指令和指紋。個人照片及工作輸出保留在本機。

> 這張三視圖要交給建模師改善 Yoga2 成年女教練 Luna 的 GLB。請保留遊戲角色風格，輸出單張橫幅，1680 × 800，從左至右為朝左正側面 90°、斜後方 135°、背面 180°。三格同一人，正交相機，髮髻至大腿中段，雙腳站直，手臂角度、身高、肩寬、腰線和髖部高度與附件一致。霧面藍灰色長袖不透明運動緊身衣，淺灰背景、柔和棚燈。臀上緣自然承接後腰，側面圓順，背面左右均衡，臀下緣平順接入大腿。頸根接肩峰、後肩接上臂、雙側腋下到肋骨外側連續，肩胛到側腰有自然轉折。保留腰圍、垂直上腹與胸型。保持骨盆中立，避免拱腰、扭身、墊高、畫暗線或改鏡位。不要加字或標線。

核對頭身比例、手臂位置、腰髖高度和三欄順序。角度或姿勢不合就換參考，確定後固定左欄。不要局部拉伸圖片。只從實際 GLB 取毫米數。

## 逐區修形

| 區域 | 看圖與量測 | 修改時保護 |
|---|---|---|
| 臀腿 | 90° 看後腰到峰點，135° 看側緣，180° 看左右體積、下緣和臀腿交界。同時看背面深度與橫切面 | 腰圍、上腹、骨盆方向與褲型 |
| 背部至側面 | 打開雙臂，從肩胛下方沿肋部轉到側腰，檢查 1230 和 1180 mm 高處及中線 | 胸型、脊柱、已確定的臀型 |
| 肩與腋下 | 頸根斜率、肩峰到上臂、後肩轉折和兩側腋下空隙。比較站姿、張臂、上舉和側彎 | 骨架、肩關節位置、頸縫、手臂姿勢 |

用骨架、蒙皮權重、幾何截面及黑白投影定位。只調整選定區域的位置和法線，讓位移在邊界漸消。保持 UV 接縫兩側一致，檢查三角面有無翻轉或塌陷。每區存一版，先確認保護區域，再進下一區。將候選 GLB 放入 `$out/current.glb`，重建後重新量測。

## 渲染、畫線、深度

```sh
node "$lab/views.cjs" "$out/current.glb" "$out" --curve
python3 "$lab/measure.py" "$out/current.glb" "$out" --compare "$out/before.glb"
python3 "$lab/report.py" "$out"
python3 "$lab/rear_depth.py" "$out/before.glb" "$out/current.glb" "$out" --labels '修改前' '修改後'
node "$lab/curve-report.mjs" "$out"
```

- `curve.html` 離線切換 AI、改前、改後。先看無線，再看實線、雙線疊合，逐張存 PNG。實線屬於本欄，虛線對照左欄，最左欄則對照新版。AI 輪廓以淺背景估算。135° 被手擋住的部分請回看無線圖與張臂圖。畫線不代表內部結構。
- `curve.png` 的鏡頭中心高 1.145 m，可視高度 1.28 m。`curve-arc.png` 為張臂放大，依序 180°、135°、90°，中心高 1.196 m，可視高度 0.628 m。實際服裝另拍正面、側面、斜後方、背面與課程 reach、open 第一個停留中點。緊身衣僅預覽。
- `rear-depth.png` 從背後沿 +Z 對同一 T 姿勢每隔 1 mm 投射，取最靠後交點的 −Z。兩版共用色階和 10 mm 等深線。差圖用新版減原版，僅計共同覆蓋位置。輪廓邊緣的深度差會放大，不能解讀成同一頂點的移動量。A、B、C 是固定高度且距中線 130 mm 內的最後緣。原值見 `rear-depth.npz` 的 x、y、before、current、delta，指紋與摘要見 `rear-depth.json`。可單獨執行，不需要 AI 圖。
- `index.html` 與 `sections.csv` 核對截面、腰圍、臀圍及左右上腹。比較 1010 至 1080 mm 前緣角度和整段深度差。腰線某一點相同仍須驗證整圈。若有誤差再修網格，用同一張參考和相機重跑。

## 動作與交付

```sh
node scripts/prepare-loop-qa.mjs
for v in before current; do
  npm run coach -- "$out/$v.glb" || exit 1
  node scripts/run-loop-qa.mjs --coach "$out/$v.glb" --model lite --out "$out/lite-$v" || exit 1
done
node "$lab/curve-poses.mjs" luna-petal > "$out/luna-petal-poses.json" || exit 1
node --test tests/petal.test.js tests/luna-bend.test.js tests/twin-colours.test.js
```

實際換裝後的檢查讀取工作目錄的遊戲資產。更新花瓣胸貼時，先以 `python3 tools/coach-glb/luna_curve.py --export "$out/current.glb" --assets "$out/assets-01"` 驗證可還原原檔。同步更新遊戲兩份資產及其指紋、長度後再跑換裝檢查。另重建至新路徑，用 `cmp` 逐位元組比對。

檢視上舉與側彎的肩部折角、嬰兒式、深蹲、戰士二式和貓牛式。若站姿修形在深彎時造成摺痕，調整它隨髖部彎曲的混合，保留課程原有接觸修正。Lite 只量姿勢辨識。實際進 Cosplay 館選 01 花瓣胸貼、離館、重開、進第 3 關沙灘排球看發球、扣球與分身，回館還原。另外測試舊存檔 `luna-curve` 會在成功載入後轉成 `luna-petal`。分別記錄瀏覽器和原生實機覆蓋。

交付無線版、疊線、背面深度、實際服裝與動作結果。依發布流程確認 CI、合併提交及網站資產 SHA-256。試穿檔留本機。正式替換內建教練 GLB 仍需完整模型驗收。
