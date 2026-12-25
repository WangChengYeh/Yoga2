# 阿中和阿橘說話的嘴型（#2223）

兩個模型各在一個 mesh 加上名為 `mouthOpen` 的形變目標，預設權重為 0。每個相關 primitive 的同名目標都交給現有的 `createMouthMotion` 控制。App 的嘴型計算與播音流程維持原樣。

| 教練 | 閉嘴、半開、全開 | 六張確認照 |
| --- | --- | --- |
| 阿中 | [三個角度](man-compare.jpg) | [確認照](man/confirm.jpg) |
| 阿橘 | [三個角度](orange-compare.jpg) | [確認照](orange/confirm.jpg) |

所有圖都是模型渲染。每排沿用相同鏡頭、燈光與站姿。沒有用真人、真貓照片或另外生成的張嘴圖。[檢查紀錄](checks.md) 列出成品指紋、量測與測試結果。

## 重建與比對

在專案根目錄執行。需先安裝專案的 Node 依賴並取得阿中的來源 commit；阿橘從同資料夾的配方 `orange.json` 用 Blender 5.1.1 做起。使用小端序 Linux、Node 24.24.0、Python 3.12、NumPy 2.3.5、SciPy 1.17.0 和 Pillow 13.0.0。`man.py` 先核對輸入 SHA-256，`orange.py` 先看有沒有嘴型，以免重複加入口腔。

```sh
set -eu
d=tools/coach-glb/speaking_2223
work=$(mktemp -d)
base=fe9e462ca0cda14d1d7959c264ca808eced833c9
git show "$base:public/coaches/man.glb" > "$work/man.glb"
blender -b --factory-startup --python scripts/coach/make_animal.py -- "$d/orange.json" "$work/orange.glb"
for id in man orange; do
  for i in first second; do
    python3 "$d/$id.py" "$work/$id.glb" "$work/$id-$i.glb"
  done
  cmp "$work/$id-first.glb" "$work/$id-second.glb"
  cmp "$work/$id-first.glb" "public/coaches/$id.glb"
  shasum -a 256 "$work/$id-first.glb"
done
node --test tests/mouth.test.js tests/wardrobe.test.js tests/coach-picture.test.js
python3 -m unittest discover -s tests/slow -p test_photo_coach.py
npm run build
node scripts/coach-picture.mjs man
node scripts/coach-picture.mjs orange
npm run coach -- public/coaches/man.glb
npm run coach -- public/coaches/orange.glb
COACH=man,orange npm run test:pose-review
```

## 模型細節

- 阿中依網格連通性區分上下唇。下顎繞原始座標 (0, 1685, 56) 毫米的 X 軸旋轉 5.65°，靠近耳朵、嘴角及脖子逐漸衰減。皮膚與唇緣相接處共用位移。沿用嘴唇材質，在唇後加一層內凹暗面，沒有牙齒。
- 阿橘的嘴線公式只有一份（`scripts/coach/cat_mouth.py`）：`make_animal.py` 照它畫，`orange.py` 照它切開網格，在交點內插 UV、法線與蒙皮。張嘴時下唇帶動下巴，內壁展開，利用原貼圖和頂點顏色表現口腔和舌面。依位置、形變位移、關節和權重檢查每條邊是否有相反方向的配對。
- 阿橘 Body 只儲存有位移的 514 筆資料。兩眼相同的法線、UV、關節編號和權重共用四段緩衝區，各自的位置不變。下載畫面顯示 6.2 MB。
- 各增加一個口腔 primitive，顯示時各多一次繪製呼叫。沒有新增貼圖、材質或骨頭。
