# 一張照片加一件衣服

Cosplay 館的衣服和褲子都在這個資料夾：一件一個 `<id>.json`（名字、上衣或褲子、尺寸）和一張布料圖 `public/outfits/<id>.webp`。三位教練都能穿，不用替每個人各做一份。

## 用照片做

```
npm run outfit-photo -- ~/Downloads/tee.jpg striped-tee 條紋上衣 --top
npm run outfit-photo -- ~/Downloads/jeans.jpg jeans 牛仔褲 --bottom
npm run outfit-photo -- ~/Downloads/me.jpg my-look 我的
```

- 第一個是照片，第二個是英文小寫的 id，後面是大家看到的名字。
- **攤平或掛著拍最好**：整件入鏡、正面、後面是素色而且和衣服不同色。
- 照片裡有人穿著也可以：正面站好、手離開身體。不寫 `--top`、`--bottom` 就上衣和褲子一起做（`my-look-top`、`my-look-bottom`）。
- 要有 Blender（`sh scripts/ready.sh animal` 會看）。去背用 Mac 內建的功能；別的電腦請自己給一張遮罩 `--mask mask.png`，衣服是白的、其他是黑的。

做完打開 `test-results/outfits/<id>.jpg`：最上面是照片，下面是三位教練從正面、側面、背面試穿。尺寸不對就自己給，加 `--again` 重做：

| 尺寸 | 意思 |
|---|---|
| `--sleeve` | 袖長：0 沒有袖子，.5 到手肘，1 到手腕 |
| `--hem` | 上衣下擺：0 在髖部，.4 在肋骨下（最短） |
| `--neck` | 領口多深：0 貼著脖子（像高領），.12 是一般圓領，.2 最深 |
| `--length` | 褲長：.5 到膝蓋，.95 到腳踝 |
| `--waist` | 褲腰多高 |
| `--loose` | 多寬鬆：0 貼身，1 很寬 |

照片只拍得到正面：背面用同一塊布，胸前單獨的圖案不會重複到背後。

## 放進 App 之前

- 只用自己的、或作者允許的圖樣。不要品牌標誌、別人的角色。
- 照片只在這台電腦上看，不上傳，也不進 repo；存下來的只有布料圖。
- 衣服至少遮住教練原本運動服遮住的地方；尺寸給得更短，App 也會自動放長（`src/coach/model/wear.js` 的 `AT_LEAST`）。
- 試穿圖先給人看過、說好，再發 PR。`npm run check` 要過。

## 不用照片

自己畫也可以：上衣是三格並排（正面、背面、袖子），褲子是兩格（正面、背面），每格 384×384，上緣是領口或褲腰。單獨的圖案（星星、太陽）離正面、背面那兩格的左右邊至少 60 點，腰的高度至少 120 點：邊上的布繞到身體側面，圖案會被拉長。存成 `public/outfits/<id>.webp`，照著現成的 `.json` 寫一份（`sha` 是檔案 SHA-256 的前 12 個字，`bytes` 是大小），再跑 `npm run levels`。

## 客製化：玩家自己的造型（全自動）

人，2026-12-18：「全自動、從人上傳圖片到生成新的GLB給他」。

1. 玩家在網頁版的 Cosplay 館點「我的造型」（商店 App 不連主機，沒有這一項）→「① 存參考圖」：現在這位教練的正面圖（`public/coaches/<id>-ref.jpg`，`node scripts/coach/reference.mjs` 做的）。
2. 玩家拿去自己的 AI，請它換衣服，姿勢和背景不要變。
3. 「② 上傳新造型」：網頁產生一組 64 位元的隨機碼（只存在這台裝置），把那一張圖送到主機 `POST /api/outfit`。
4. 主機（`report-server/outfits.py`，一次做一張）跑 `node scripts/outfit-job.mjs`：去背、對照參考圖分出皮膚和衣服、讀出上衣和褲子，衣服會**直接畫進 GLB 的貼圖**（`scripts/coach/bake-wear.mjs`：用 App 自己的穿衣程式，畫在教練自己的貼圖上），所以這個檔案拿到任何 3D 軟體打開都穿著新衣服；另外也寫在檔案的附註裡，App 用它把衣服做出厚度。除了布料圖，還取出衣服的**形狀**（布料圖後面多的黑白欄：白的地方有布；教練原本衣服的範圍也算進去，所以原本的衣服不會露出來），寫進那位教練的 GLB（`scripts/coach/glb-wear.mjs`：衣服放在檔案的 `scenes[0].extras.yoga2Wear`，App 載入時穿上）。GLB 放進 Google Drive 的 `yoga2` 資料夾（這台 Mac 的 Drive 電腦版同步），檔名就是那組碼。做成 GLB 的圖當下就刪。讀不出來的圖留在這台 Mac 的 `~/Documents/yoga2/failed/` 一天（人，2026-12-18：「主機留下失敗的圖」，用來看讀圖哪裡錯），之後也刪。圖不進 GitHub、不進 Drive。
5. 網頁每 15 秒問一次 `GET /api/outfit/<碼>`，頁面關掉再打開也會接著問（不用走進 Cosplay 館）。好了就取 `…/coach.glb`，存成教練，在原地換上，不重新打開頁面；正在上課、看表演或在關卡裡時先不換，等那一段結束（Cosplay 館裡可以馬上換）。不知道那組碼的人拿不到。

6. 做好的都列在「我的造型」（`src/flow/my-outfit.js`）：這支手機做的，加上主機上這個玩家字串和它的名字（例如 cywang 的兩支手機）做的，最多 40 套。每一套有小圖（issue 1147，主機 `outfit_thumbs.py` 用 Blender 畫一次）；按一下就穿上。「移除造型」（issue 1146）只從清單拿掉，GLB 留在主機。「看別人的造型」輸入朋友的字串或名字，就能穿他的造型。

**什麼時候拒絕一張圖，全部寫在 `report-server/outfit-rules.json`**（人，2026-12-18：「把拒絕的criteria獨立一個json file」）：圖多大、哪些格式、每個 IP 一小時幾張、一天幾張、最多排幾張、失敗的圖留幾小時、讀圖時多像皮膚算皮膚、一排要多少布料才算有穿、每種拒絕要跟玩家說的話。主機每次收圖都重新讀它，改了存檔就生效，不用重開、不用發版。只會做上衣和褲子。Mac 要開著、`report-server/tunnel.py` 要在跑。

一般讀衣流程會分別讀上衣和褲子。確認只穿一件也能成功，兩件都沒穿才回報沒有衣服。每件每次最多讀 150 秒，逾時或讀取出錯只重試該件一次。再失敗就回報主機錯誤，不交付缺件的造型。主機以 `OUTFIT_READ` 記下每次讀取的部位、次數、秒數和結果。從處理照片到產生 GLB 共用 420 秒，重試也算在內。

### Luna 的細肩帶與三角褲（預設自動選擇 GLB 貼圖烘焙）

布料疊加照原有衣服的覆蓋範圍。想試較短的運動內衣、細肩帶或三角褲，主機預設自動辨識並使用 UV 貼圖烘焙；它不會改動骨架、頂點或權重。需先準備含 NumPy、SciPy、Pillow 的 Python 3 環境。

```sh
node scripts/outfit-job.mjs photo.jpg work luna --glb new.glb
```

若已準備好去背圖（work 內的 photo.jpg、mask.png、ref.jpg、reference.json），亦可直接重跑烘焙：

```sh
python3 scripts/coach/bake_wear.py work public/models/luna-v2.glb new.glb
```

目前只針對原版 Luna 的 Body UV、正面全身、手離開身體、明顯區分皮膚的兩件式貼身服裝。背面是從正面推估，原本衣物的網格立體輪廓仍在；細帶、側面、褲底以及瑜伽動作必須逐一驗收。不需手動開啟旗標；不符合窄版兩件式服裝的照片、其他教練及僅讀服裝資料的請求，走布料疊加。主機在啟用前須安裝 Python 依賴，預設烘焙失敗會回報主機錯誤，不會靜默以較大片衣物替代。舊衣物輪廓與接縫的視覺修復仍需驗收。
