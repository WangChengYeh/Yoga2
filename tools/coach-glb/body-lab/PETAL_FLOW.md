# Luna 01 前胸局部比對標準流程

調整 Luna 01 的胸峰、下緣、外側、上腹或胸貼位置時，依本頁執行。交付圖採用原本的粉色花瓣胸貼和低腰細帶三角褲。[緊身衣與 AI 三視圖](SUIT_FLOW.md) 可用來輔助修模，最後要看實際換裝的畫面。

![基準圖，左欄為已處理的參考照片，右欄為 #3106 的 Luna 01](petal-reference.jpg)

這張圖是 #3106 的歷史基準。沿用左欄、裁切和水平線。每次都重新渲染右欄，依當次表面重描綠線。只使用已核准的處理版，原始照片、個人素材及工作報告保留在本機。

## 1　鎖定改前版本

從最新 main 建立工作分支。依 [GLB Release Flow](../../../docs/GLB_RELEASE_FLOW.md) 找上一次發行紀錄，重跑相同檢查，保存試穿 GLB、兩份遊戲資產和 SHA-256。若本機沒有基準檔，可先用尚未修改的生成程式重建，確認兩份資產與主線相符才繼續。

```sh
lab=tools/coach-glb/body-lab
out=$(mktemp -d)
build01() {
  uv run --with numpy --with scipy --with pillow --with jpeglib==1.0.2 \
    tools/coach-glb/luna_petal.py "$1" "$2"
}
build01 "$out/before.glb" "$out/base-assets"
for ext in jpg json; do
  cmp "$out/base-assets/luna-petal.$ext" "public/coaches/luna-petal.$ext" || exit 1
done
shasum -a 256 "$out/before.glb" "$out"/base-assets/*
```

## 2　用相同鏡頭拍三組畫面

修改生成程式，重建候選模型。用相同骨架、站姿、正交相機、光源與畫幅渲染兩版。肩線按原圖近似對齊，固定後不能移動或拉伸單張圖片來消除差距。肩背和上腹依骨架、網格與投影定位，衣服顏色不參與定位。

| 角度 | 檢視重點 | 畫幅 | 鏡頭中心高度與可視高度 | 水平偏移 |
|---|---|---|---|---|
| 57° 斜側面 | 上緣到峰點、近側最低點、外側回收 | 370 × 488 | 1.153 m、0.637 m | 0.085 m |
| 20° 斜前方 | 兩側的下緣弧度、最低點與間距 | 558 × 544 | 1.330 m、0.684 m | 0.050 m |
| 90° 正側面 | 下緣接入肋部的轉折、上腹前緣 | 560 × 800 | 1.180 m、1.280 m | 0 |

## 3　逐張描線與回修

1. 先看無線圖。上排 57°，下排 20°。左欄固定參考，右欄為候選渲染。水平虛線通過參考近側下緣，原畫幅的 Y 分別為 261 和 425。
2. 紅線沿參考圖，綠線沿新版可見輪廓或明暗交界。另一組以修改前為紅線。疊線圖實線表示本圖，虛線表示對照。註明遮蔽和提拉造成的誤差。照片中的像素差不能當成模型毫米數。
3. 比較上緣、峰點朝向、下緣深度、外側收尾。胸貼中心與峰點分開量。改輪廓要動網格，檢查三角面翻轉、法線、UV 接縫和陰影。只調整指定區域。保留原本胸貼和褲型，除非另有指定。
4. 以 Body Lab 左右半身各自的 1 mm 掃描核對峰距、峰高、下緣最大轉角。確認 1010 至 1080 mm 的上腹前傾角接近 0°，同時看整段深度差，避免兩端同高但中間有凹凸。仍看得出偏差就回修，沿用同一組參考。
5. 保留無線、單線、疊線三版和正側面量測，確認標線沒有遮住折角。照實寫下尚存差異。

## 4　驗證與交付

```sh
build01 "$out/current.glb" "$out/assets"
build01 "$out/repeat.glb" "$out/repeat"
cmp "$out/current.glb" "$out/repeat.glb"
for ext in jpg json; do cmp "$out/assets/luna-petal.$ext" "$out/repeat/luna-petal.$ext" || exit 1; done
npm run build
node "$lab/views.cjs" "$out/before.glb" "$out/before" --petal
node "$lab/views.cjs" "$out/current.glb" "$out" --petal
python3 "$lab/measure.py" "$out/current.glb" "$out" --compare "$out/before.glb"
python3 "$lab/report.py" "$out"
node "$lab/petal-report.mjs" "$out"
node scripts/prepare-loop-qa.mjs
for version in before current; do
  node scripts/run-loop-qa.mjs --coach "$out/$version.glb" --model lite --out "$out/lite-$version" || exit 1
done
npm run coach -- "$out/current.glb"
```

Lite 檢查姿勢辨識，記錄停留取樣、漏人幀及動作預覽。它不評定胸型。另看轉身、舉手和前彎。遊戲使用內建 Luna 加上 01 的 JPEG 與網格 JSON，試穿 GLB 留在本機。套用候選資產後同步更新 coaches.js 的長度及指紋，重建並跑 `node --test tests/petal.test.js`。實際進 Cosplay 館選用、離館、重開、回館還原，核對兩個斜角與試穿結果。

交付參考對新版、改前對改後、90° 疊線、量測和 Lite 結果。依發布規則跑相關測試、CI、自動合併、核對 main，再驗證線上的兩份資產 SHA-256。正式教練 GLB 若有改動仍依正式驗收流程執行。網頁部署、商店發版和實機測試分別回報。

### 離線描線工具

開啟輸出資料夾的 `petal.html`。選「參考照」對照核准圖的左欄，在右邊新版上依序點選，從上緣畫到下緣。按「下一筆」再畫另一側。選「修改前」後可在左欄畫舊版，右欄會保留剛才的新線。按「雙線疊合」檢視兩條線的落差。「正側面」可另描上腹前緣。按「儲存圖片」匯出目前視圖的 PNG，重新載入後清空手動畫線。關閉標線會隱藏工具畫的線，核准圖本身的紅線保留。

每個視角都以兩倍解析度渲染。報告會核對兩版的 GLB、渲染紀錄和量測指紋。只要重建模型，重新執行渲染、量測和報告指令。既有 `petal.html` 是離線快照，不會隨 GLB 改動。要一併產生緊身衣預覽可用 `--petal --suit`。
