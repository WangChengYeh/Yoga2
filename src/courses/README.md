# 課程與動作

一個動作一個檔（`lessons/`），一個課程一個檔（這個資料夾）。`index.js` 列出全部；頁面上的課程選單、語音的「換到基本課程二」「課程三」、AI 能選的課程指令，都照 `index.js` 的順序自動產生。

## 加一個動作

在 `lessons/` 放一個檔（檔名就是 id），`export default lesson({...})`，欄位：

| 欄位 | 內容 |
|---|---|
| `id`、`name`、`english`、`description` | 名稱與說明（`name` 也是語音指令「跳到星星式」） |
| `duration` | 秒數 |
| `holds` | 會判斷姿勢的時段 `[開始, 結束, 名稱]`，其他時間是銜接 |
| `motion(t)` | 教練在第 t 秒的姿勢：`armAngle`、`left`／`right`（`arm`、`forearm`）、`lean`、`depth`、`legSpread`（弧度；`kit.js` 有 `ease`、`rise`、`symmetric`、`BASE`）。站姿新加的（都可以不寫）：`fold` 從髖部前彎、背打直；`twist` 脊椎轉（正數往她的左）；`knee`、`shin` 深蹲的大腿、小腿；`lunge {front, stride, wide}` 戰士一式（前後）或戰士二式（`wide`，左右），前膝彎到兩腳都踩地。有這些時雙腳留在墊子上 |
| `cue(t)` | 畫面上第 t 秒的 `{label, cue}` |
| `tip` | 問「怎麼做」時的回答 |
| `guidance` | 說出來的帶練口令 `[秒, 口令]`，第一句在 0 秒，照原文用本機語音唸 |
| `matchedMessage`（可省） | 姿勢接近時另外要說的話 |
| `observe(hold, body)`（可省） | 停留時相機看什麼：`hold` 是 `holds` 的名稱，`body` 有關節點 `points`（MediaPipe 編號，15／16 是本人的左／右手腕）、`shoulder`、`hip`、`torso`、`width`、`handsUp`；回 `body.seen(代號, 話)` 或 `body.hint(代號, 話)`。沒有的話相機只檢查入鏡 |

再到 `index.js` 加一行 import，放進 `ALL_LESSONS` 那串。

每個動作都要站著、面向手機、手腳離開身體，舊手機上小的姿勢模型才看得到每個關節。相機只說「觀察到」或給提示，不說姿勢正確或安全；入鏡、光線、正面這些共用的檢查在 `src/pose-rules.js`。

## 加一個課程

放一個檔，例如 `basic3.js`：

```js
export default Object.freeze({ id: 'basic3', name: '基本課程三', lessons: Object.freeze(['star', 'reach']) });
```

再到 `index.js` import，放進 `COURSES`。網址是 `?course=basic3`。

`npm test` 的 `tests/courses.test.js` 會檢查：每個檔都有列、時段在動作長度內、口令照順序、姿勢算得出數字、每個課程用說的選得到。

## 瑜伽一的課程

`y1-*.js` 是從瑜伽一（github.com/WangChengYeh/Yoga，`app/src/main/assets/flows/`）搬來的站姿課程（人，2026-12-12：「瑜伽館的課程內容…瑜伽一…翻過來變成好幾個課程在瑜伽二」「就先站著的」）。一個 flow 一個檔，用 `kit.js` 的 `flowLesson`：每一步 `[狀態, 秒數, 姿勢, 畫面上的話, 說的話]`，姿勢是 `POSES` 裡的名字，教練在那一步裡慢慢到那個姿勢；`HOLD` 是停留。畫面上的話照瑜伽一的原文（只把坐著、躺著的說法改成站著），說的話是 20 字內的短句。地上的（橋式、下犬式、嬰兒式、鴿式）還沒搬。
