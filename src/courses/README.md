# 課程與動作

一個動作一個檔（`lessons/`），一個課程一個檔（這個資料夾）。`index.js` 列出全部；頁面上的課程選單、語音的「換到基本課程二」「課程三」、AI 能選的課程指令，都照 `index.js` 的順序自動產生。

## 加一個動作

在 `lessons/` 放一個檔（檔名就是 id），`export default lesson({...})`，欄位：

| 欄位 | 內容 |
|---|---|
| `id`、`name`、`english`、`description` | 名稱與說明（`name` 也是語音指令「跳到星星式」）；`also`（可不寫）是別的叫法，語音也聽得懂 |
| `duration` | 秒數 |
| `holds` | 會判斷姿勢的時段 `[開始, 結束, 名稱]`，其他時間是銜接 |
| `motion(t)` | 教練在第 t 秒的姿勢：`armAngle`、`left`／`right`（`arm`、`forearm`）、`lean`、`depth`、`legSpread`（弧度；`kit.js` 有 `ease`、`rise`、`symmetric`、`BASE`）。站姿新加的（都可以不寫）：`fold` 從髖部前彎、背打直；`twist` 脊椎轉（正數往練的人自己的左；教練照鏡子，往她的右轉）；`knee`、`shin` 深蹲的大腿、小腿；`lunge {front, stride, wide, back}` 戰士一式（前後）或戰士二式（`wide`，左右），前膝彎到兩腳都踩地；`back` 是前後弓步的後膝往地面彎、後腳跟抬起（弓箭步）；`sideSquat {left, right, toes}` 側蹲式：先用 `legSpread` 打開，那一邊的膝蓋彎，另一腿再往外躺幾弧度，`toes` 1 是直腿腳跟著地、腳尖朝上。有這些時雙腳留在墊子上 |
| `cue(t)` | 畫面上第 t 秒的 `{label, cue}` |
| `tip` | 問「怎麼做」時的回答 |
| `guidance` | 說出來的帶練口令 `[秒, 口令]`，第一句在 0 秒，照原文用本機語音唸 |
| `anyDepth`（可省） | `true`：前彎到舒服的深度就好（課文說不追求深度的課）。前彎超過 40 度就算對，比教練淺或深都不扣分；不寫就是要到教練的深度 |
| `caution`（可省） | 注意事項，80 字內，用「；」分句；誰要先諮詢、哪裡不舒服怎麼改，要有來源（`references`）說過 |

相機看什麼不用寫：照每一步的姿勢自動比（`src/coach/watch/pose-evaluation.js`）。舊的動作檔裡還有 `observe` 和 `matchedMessage`，上課時不會跑，新的不要寫。

再到 `index.js` 加一行 import，放進 `ALL_LESSONS` 那串。

站姿的動作面向手機、手腳離開身體，舊手機上小的姿勢模型才看得到每個關節。地板的動作（貓牛式、嬰兒式、眼鏡蛇式、下犬式，姿勢寫 `floor`）手機放在側面拍：教練轉向側面，相機只要看到頭和靠手機那一側的手、膝、腳，比對也用側面的骨架。地板課程排在所有站姿課程後面。相機只說「觀察到」或給提示，不說姿勢正確或安全；入鏡、光線、正面這些共用的檢查在 `src/coach/watch/pose-rules.js`。

「訓練重點課程」（`training.js`）是人給的訓練 PDF 裡還沒有的站姿動作：手臂旋轉、前臂外轉、弓箭步、手後背接觸、兩腿水平拉筋（docs/archive/PDF_COMPARE.md）。

## 姿勢對照（每個姿勢都要）

人，2026-12-21：「你每個姿勢都要 chrome 去查正確的姿勢，找到圖，比對，手腳的角度都要對」「放進SOP」「SOP 除了角度對，還要看教練是不是變形」「抓下來的圖要放在Google drive」「使用drive photo 做比對」「盡量不要一直access 別人的網站」「SOP 要做地心引力檢查！」「有些都漂浮半空中！」。教練的每個姿勢（`lessons/` 的動作、課程包的 `poses`）上線前、改過之後，都照這幾步：

0. **先看 Drive**：`yoga2/pose-photos/` 已經有這個姿勢的照片，就直接用，不再開別人的網站。只有 Drive 上沒有時才做第 1 步，而且一張照片只抓一次。
1. **查**：用 Chrome 開權威的教學頁（Yoga Journal、Yoga International、Cleveland Clinic、Healthline 這類；人給的 PDF 優先），找到這個姿勢的**照片**（照片優先，沒有才用插畫），抓下來放到 Google Drive `yoga2/pose-photos/`。教學頁也列進 `references.js`（或課程包的 `references`）。照片的連結在第 6 步寫進課程。
2. **拍**：`node scripts/pose-sheet.mjs --only <動作 id>`，拍教練在每個停留中間的樣子，用和照片相同的角度看。
3. **比**：照片和教練並排，一個關節一個關節比，每一項都寫下照片的樣子和教練的樣子：
   - 手臂、前臂的角度；**手掌**：手心朝哪（上、下、前、內）、手指朝哪、手腕直不直
   - 大腿、小腿的角度、膝蓋朝哪；**腳掌**：腳尖朝哪、腳底朝哪、貼地或貼哪裡、哪隻腳承重
   - 軀幹前彎、側彎、轉身；頭和視線
   - 兩腳、兩手有沒有在該在的地方（地面、墊子、大腿內側）
4. **看變形**：角度對了還不夠，教練本身不能變形。每張圖都看：
   - 關節沒有反折（膝蓋、手肘往反方向彎），手腕、腳踝、手指沒有扭成不可能的角度
   - 皮膚、衣服沒有被拉長、擠扁、撕開或凹陷（髖、腋下、肩膀、膝蓋最容易）
   - 身體沒有穿過地板、墊子或自己的身體（手穿過腿、腳穿過另一隻腳）
   - 該貼地的地方真的貼地，不浮在空中（膝蓋、腳背、手掌、額頭）
   - 臉、頭、手掌腳掌的大小和形狀和站著時一樣
   有任何一項，就是錯，和角度錯一樣要改。
4½. **地心引力檢查**：真人做得到才算對。整課從頭到尾（動作中、轉換中都算，不只停留），每一刻都要：
   - 有東西踩在地上：不漂浮（最低的地方離地不超過 3 公分），也不穿進地板（手指、腳尖、膝蓋都算）
   - 重心在著地的部位上方：從上往下看，身體的重心（`rig.js` 的 `BODY_MASS`）落在著地的手、腳、膝蓋圍起來的範圍裡；單腳站（樹式）重心要在那隻腳上
   - 轉換時也一樣：從站到趴、從四足跪到下犬式，不能整個人像一塊板子只靠腳尖撐在半空中
   `rig.js` 會照重力讓她站穩（`balance`、`settle`）；`tests/rig-3.test.js` 和 `rig-4.test.js`（「#1496 gravity」，檢查寫在 `tests/helpers/gravity-lessons.js`）每半秒檢查每一課，沒過不能上線。眼睛看圖時也要看：有沒有像飄著、快跌倒。
5. **改**：差超過約 10°、方向不一樣（手心朝外變朝內、腳尖朝前變朝側邊），或有變形，改姿勢或 `src/coach/lesson/rig.js`，再拍再比，直到每一項都對。調角度時先用 `node tests/helpers/measure-pose.mjs <動作 id>` 量關節位置（貼地的高度、手在不在肩膀下），再拍圖看。
6. **記**：課程 json 的那一課寫 `photo`，開發比對用的連結就在課程裡（人，2026-12-21：「開發比對用的，課程json 要有link」）：
   ```json
   "photo": { "image": "照片網址", "page": "照片所在的教學頁", "drive": "Google Drive 上的那張", "file": "yj-warrior-2.jpeg", "view": "front", "checked": "2026-12-21",
              "result": { "hands": "…", "feet": "…", "arms": "…", "legs": "…", "trunk": "…", "head": "…" } }
   ```
   `view` 是照片的角度（front、side、front45、back）；`result` 寫每一項比對的結論，也寫「沒有變形」。照片抓下來放在人的 Google Drive `yoga2/pose-photos/`（檔名：來源-姿勢，例如 `yj-warrior-2.jpeg`），`drive` 寫那張的連結、`file` 寫檔名；比對一律用 Drive 上那張；repo 只放連結，不放照片。人給的 PDF 的動作，照 PDF 那一頁比。再把量得到的寫成檢查（`checks`）和 `tests/rig.test.js` 的測試（腳尖方向、膝蓋在腳踝上、貼地）。
7. **說話和動作一致**：每一步的口令在那一步開始時說，那一步至少長到說得完（`speechMs`，`kit.js` 會自動拉長），口令說的就是那一步教練在做的。

`node scripts/pose-photos.mjs` 產生對照頁（`test-results/pose-photos/index.html`，只讀 Drive，不連任何外部網站）：每一課 Drive 上的照片（從這台 Mac 同步的 Google Drive 讀）和教練並排，還沒比對的排最前面。`tests/pose-photos.test.js` 檢查課程包的每一課都有 `photo`。

## 加一個課程

放一個檔，例如 `basic3.js`：

```js
export default Object.freeze({ id: 'basic3', name: '基本課程三', lessons: Object.freeze(['star', 'reach']) });
```

再到 `index.js` import，放進 `COURSES`。網址是 `?course=basic3`；加 `&lesson=2` 從第 2 個動作開始。

`npm test` 的 `tests/courses.test.js` 會檢查：每個檔都有列、時段在動作長度內、口令照順序、姿勢算得出數字、每個課程用說的選得到。

## 課程包（文字寫的課程，可以上傳取代）

人，2026-12-12：「要做成可以擴充的…做一個擴充包，然後上傳上去，然後瑜伽教練就會照做」「真的教練…拿著這個 file…用 AI 去做修改，修改完之後就上載上來」。

- 一個課程包是一個 JSON 檔：`format`（`yoga2-course-pack/1`）、`id`、`name`、`poses`（自己的姿勢，角度用度）、`lessons`（每個動作的 `steps`：`state`、`seconds`、`pose`、`show` 畫面上的字、`say` 唸的話 20 字內）、`courses`。檔案開頭的 `說明` 寫了每一欄的意思和範圍，給教練和 AI 看；程式不讀它（不認得的欄位都略過）。
- 內建的課程包在 `packs/`（現在一個：`yoga1-standing.js`，瑜伽一的 20 個動作加側蹲式、7 個課程，站姿和地板都有，來自 github.com/WangChengYeh/Yoga 的 `app/src/main/assets/flows/`），列在 `index.js` 的 `BUILT_IN_PACKS`。
- 瑜伽館的「課程包」卡片：下載或複製範本、上傳檔案或貼上文字、移除。上傳的存在這個瀏覽器（localStorage；不讓網頁存東西的瀏覽器不能加），頁面一開就讀（`course.js` 的 `mergePacks`），所以語音、提示、課程選單都看得到。和內建同一個 `id` 會取代內建的，「還原內建的」把它拿掉。讀不了的會略過並寫在卡片上，不會讓頁面打不開。
- `pack.js` 只把它當資料：每一欄都檢查，數字拉回教練做得到的範圍，不跑裡面的任何東西；文字只用 textContent 放進頁面。動作 id 變成 `<課程包 id>-<動作 id>`，課程也一樣（例如 `?course=y1-warrior`）；合起來和別的包或內建的動作同名（包 `reach` 的動作 `behind` 就是內建的 `reach-behind`）會被擋下，請換一個 id。一個動作裡有任何一步用 `floor`，整個動作都從側面拍、左右照字面（她不做鏡像）；全部站著的動作她做人的鏡像。名稱裡的括號和符號，用說的時不用唸。
- 相機判斷不用另外寫：`pose-evaluation.js` 照每一步的姿勢比手臂、手肘、側彎、雙腳；前彎、深蹲、轉身、弓步前膝用相機的 3D 關節量（`src/coach/watch/pose-body.js`，worldLandmarks）。身體彎或轉時，畫面上的手臂比對先停。只提醒「還不夠」。膝蓋內扣、前膝內倒、樹式踩到膝蓋會先提醒，不累積保持秒數。課文說不追求深度的前彎，動作寫 `"anyDepth": true`。
- 給教練的 JSON 檔放在 `course-packs/`（和 `packs/yoga1-standing.js` 一字不差，有測試）。
- 每個動作都要有來源（人，2026-12-12：「每一個動作…引用的來源…都需要把它列成 reference」）：課程包的 `references` 寫一次 `key: { title, url, kind }`，每個動作的 `references` 列出它參考哪些，`checks` 寫照參考量教練姿勢的範圍（`measure`、`min`／`max`、`say`、`ref`，只看某一次停留就加 `hold`：第幾次，從 1 開始；measure 是 `src/coach/watch/pose-measure.js` 的 `MEASURES`）。內建的 6 個動作寫在 `references.js`。`tests/pose-references.test.js` 要每個動作都有參考和檢查，並在每個停留量教練。
- 要寫新的內建姿勢，放在課程包的 `poses`；要新的身體動作（rig 不會的），才要改 `src/coach/lesson/rig.js` 和 `pack.js`。
- 瑜伽一的橋式和鴿式還沒搬。
