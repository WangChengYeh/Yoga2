# 課程與動作

一個動作一個檔（`lessons/`），一個課程一個檔（這個資料夾）。`index.js` 列出全部；頁面上的課程選單、語音的「換到基本課程二」「課程三」、AI 能選的課程指令，都照 `index.js` 的順序自動產生。

## 加一個動作

在 `lessons/` 放一個檔（檔名就是 id），`export default lesson({...})`，欄位：

| 欄位 | 內容 |
|---|---|
| `id`、`name`、`english`、`description` | 名稱與說明（`name` 也是語音指令「跳到星星式」） |
| `duration` | 秒數 |
| `holds` | 會判斷姿勢的時段 `[開始, 結束, 名稱]`，其他時間是銜接 |
| `motion(t)` | 教練在第 t 秒的姿勢：`armAngle`、`left`／`right`（`arm`、`forearm`）、`lean`、`depth`、`legSpread`（弧度；`kit.js` 有 `ease`、`rise`、`symmetric`、`BASE`）。站姿新加的（都可以不寫）：`fold` 從髖部前彎、背打直；`twist` 脊椎轉（正數往她的左）；`knee`、`shin` 深蹲的大腿、小腿；`lunge {front, stride, wide, back}` 戰士一式（前後）或戰士二式（`wide`，左右），前膝彎到兩腳都踩地；`back` 是前後弓步的後膝往地面彎、後腳跟抬起（向前馬步）。有這些時雙腳留在墊子上 |
| `cue(t)` | 畫面上第 t 秒的 `{label, cue}` |
| `tip` | 問「怎麼做」時的回答 |
| `guidance` | 說出來的帶練口令 `[秒, 口令]`，第一句在 0 秒，照原文用本機語音唸 |
| `matchedMessage`（可省） | 姿勢接近時另外要說的話 |
| `observe(hold, body)`（可省） | 停留時相機看什麼：`hold` 是 `holds` 的名稱，`body` 有關節點 `points`（MediaPipe 編號，15／16 是本人的左／右手腕）、`shoulder`、`hip`、`torso`、`width`、`handsUp`；回 `body.seen(代號, 話)` 或 `body.hint(代號, 話)`。沒有的話相機只檢查入鏡 |

再到 `index.js` 加一行 import，放進 `ALL_LESSONS` 那串。

站姿的動作面向手機、手腳離開身體，舊手機上小的姿勢模型才看得到每個關節。地板的動作（貓牛式、嬰兒式、眼鏡蛇式、下犬式，姿勢寫 `floor`）手機放在側面拍：教練轉向側面，相機只要看到頭和靠手機那一側的手、膝、腳，比對也用側面的骨架。地板課程排在所有站姿課程後面。相機只說「觀察到」或給提示，不說姿勢正確或安全；入鏡、光線、正面這些共用的檢查在 `src/coach/watch/pose-rules.js`。

「訓練重點課程」（`training.js`）是人給的訓練 PDF 裡還沒有的站姿動作：手臂旋轉、前臂外轉、向前馬步、手後背接觸、兩腿水平拉筋（docs/PDF_COMPARE.md）。

## 加一個課程

放一個檔，例如 `basic3.js`：

```js
export default Object.freeze({ id: 'basic3', name: '基本課程三', lessons: Object.freeze(['star', 'reach']) });
```

再到 `index.js` import，放進 `COURSES`。網址是 `?course=basic3`。

`npm test` 的 `tests/courses.test.js` 會檢查：每個檔都有列、時段在動作長度內、口令照順序、姿勢算得出數字、每個課程用說的選得到。

## 課程包（文字寫的課程，可以上傳取代）

人，2026-12-12：「要做成可以擴充的…做一個擴充包，然後上傳上去，然後瑜伽教練就會照做」「真的教練…拿著這個 file…用 AI 去做修改，修改完之後就上載上來」。

- 一個課程包是一個 JSON 檔：`format`（`yoga2-course-pack/1`）、`id`、`name`、`poses`（自己的姿勢，角度用度）、`lessons`（每個動作的 `steps`：`state`、`seconds`、`pose`、`show` 畫面上的字、`say` 唸的話 20 字內）、`courses`。檔案開頭的 `說明` 寫了每一欄的意思和範圍，給教練和 AI 看；程式不讀它（不認得的欄位都略過）。
- 內建的課程包在 `packs/`（現在一個：`yoga1-standing.js`，瑜伽一的 14 個站姿動作、5 個課程，來自 github.com/WangChengYeh/Yoga 的 `app/src/main/assets/flows/`），列在 `index.js` 的 `BUILT_IN_PACKS`。
- 瑜伽館的「課程包」卡片：下載或複製範本、上傳檔案或貼上文字、移除。上傳的存在這個瀏覽器（localStorage），頁面一開就讀（`course.js` 的 `mergePacks`），所以語音、提示、課程選單都看得到。和內建同一個 `id` 會取代內建的，「還原內建的」把它拿掉。讀不了的會略過並寫在卡片上，不會讓頁面打不開。
- `pack.js` 只把它當資料：每一欄都檢查，數字拉回教練做得到的範圍，不跑裡面的任何東西；文字只用 textContent 放進頁面。動作 id 變成 `<課程包 id>-<動作 id>`，課程也一樣（例如 `?course=y1-warrior`）。
- 相機判斷不用另外寫：`pose-evaluation.js` 照每一步的姿勢比手臂、手肘、側彎、雙腳；前彎、深蹲、轉身、弓步前膝用相機的 3D 關節量（`src/coach/watch/pose-body.js`，worldLandmarks）。身體彎或轉時，畫面上的手臂比對先停。只提醒「還不夠」。
- 給教練的 JSON 檔放在 `course-packs/`（和 `packs/yoga1-standing.js` 一字不差，有測試）。
- 每個動作都要有來源（人，2026-12-12：「每一個動作…引用的來源…都需要把它列成 reference」）：課程包的 `references` 寫一次 `key: { title, url, kind }`，每個動作的 `references` 列出它參考哪些，`checks` 寫照參考量教練姿勢的範圍（`measure`、`min`／`max`、`say`、`ref`，measure 是 `src/coach/watch/pose-measure.js` 的 `MEASURES`）。內建的 6 個動作寫在 `references.js`。`tests/pose-references.test.js` 要每個動作都有參考和檢查，並在每個停留量教練。
- 要寫新的內建姿勢，放在課程包的 `poses`；要新的身體動作（rig 不會的），才要改 `src/coach/lesson/rig.js` 和 `pack.js`。
- 地上的瑜伽一動作（橋式、下犬式、嬰兒式、鴿式）還沒搬。
