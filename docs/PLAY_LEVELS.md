# 娛樂模式的關卡：一關一場表演、一堂課

更新日期：2026-12-11。第一段（第一關）做完，人看過說可以；第二段開始。每做完一步，把「狀態」那一欄改掉，和現況不符的段落直接改。

## 人要的

> 把娛樂模式的地圖變成一道一道的關卡，一關接一關……每一堂課有點像走進一個房間、走進沙灘、走進奧運場……教練做完 demo 之後，旁邊有一個瑜伽墊，教練就開始教瑜伽的動作。（2026-12-11）
>
> https://github.com/WangChengYeh/Avatar demo 的部分一場一場。
>
> App 變大不超過一倍就繼續；新的手機跑得動；改成直向的畫面；教練的模型以後上 ChatGPT avatar。
>
> 剛開始先把一關做好，一關整個 review 過後，再擴張成 9 關；檔案結構要非常可擴充，擴充成 20 關、100 關都可以。

所以分兩段：**第一段只做一關（運動場），做到完整，人看過說可以；第二段才加其他關。** 第一段的結構就照 100 關來設計，第二段只是加檔案。

## 一關的流程

```
地圖 ──走到大樓門口──▶ 進場 ──▶ 表演（30 秒，可跳過）──▶ 走到瑜伽墊 ──▶ 上課（現有的課程引擎）──▶ 過關 ──▶ 地圖（下一關打開）
  ▲                                                                                              │
  └──────────────────────────── 「回地圖」隨時可以 ◀──────────────────────────────────────────────┘
```

| 階段 | 畫面 | 教練 | 聽得到的指令 |
|---|---|---|---|
| 地圖 `map` | 一座小鎮：從墊子往北一條大路，兩條橫街，每一關一棟樓（號碼、名稱、已過關／可以進／還沒開），門口的街上有一個圈；鏡頭從高處往北看 | 走到哪一棟樓門口的圈裡就進那一關：點樓、點面板上的關卡、說「第二關」，教練沿著路快步走過去；也可以用現有的走、轉一步一步走過去 | 「第二關」「下一關」「進去」和現有的娛樂模式指令 |
| 進場 `enter` | 淡出草地、淡入這一場的場景 | 走進場地（1～2 秒） | 「回地圖」 |
| 表演 `show` | 這一場的場景、鏡頭、字卡，直向 | 照這一場的時間表動 | 只接「跳過」「暫停」「回地圖」（教練的聲音和音樂在放，見 [VOICE.md](VOICE.md) 的回音一節） |
| 上墊 `to-mat` | 同一個場景，鏡頭回到練習視角 | 走到場地裡的瑜伽墊，轉向鏡頭 | 「回地圖」 |
| 上課 `lesson` | 同一個場景，練習的畫面（分數、提示） | 這一關的動作，口令、相機評分照現在的課程 | 現在上課的全部指令 |
| 過關 `result` | 這一關的分數（在鏡頭、像教練的平均），「下一關」「再一次」「回地圖」 | 揮手或小跳 | 「下一關」「再一次」「回地圖」 |

沒開相機也能過關（照現在的課程：相機是加分，不是門檻）；只是結果畫面不顯示分數。

## 關卡和場次

表演來自 Avatar repo 的 `demo/`（three.js，九場；程式在公開 repo，GLB、聲音、影片不在）。地圖上的順序照人說的：房間 → 沙灘 → 運動場。

| 關 | 場地 | 表演（Avatar demo） | 教的動作（現有的） | 場景素材（壓縮前） | 什麼時候做 |
|---|---|---|---|---|---|
| 1 | 房子 | 看房 `house.js` | `open`、`side` | 75 MB（打包後 23 MB） | 做好 |
| 2 | 沙灘 | 沙灘排球 `beach.js`、`shore.js` | `cactus`、`alternate` | 61 MB（打包後 12 MB） | 做好 |
| 3 | 運動場 | 運動選手 `athlete.js`、`arena.js` | `star`、`reach` | 4 MB | **第一段：只做這一關**（素材最小），做到完整、人看過 |
| 4 | 健身房 | 瑜伽教練 `yoga_gym.js`、`gym3d.js` | `side`、`reach` | 42 MB（打包後 12 MB） | 做好 |
| 5 | 夜市 | 格鬥 `fighter.js`、`street.js` | `star`、`open` | 56 MB（打包後 10 MB） | 做好 |
| 6 | 擂台 | 女子摔角 `wrestle.js` | `cactus`、`side` | 0（打包後 0.1 MB） | 做好 |
| 之後 | 森林 | 精靈弓手 `archer.js`、`forest.js`、`bow.js` | 現有的六個動作裡選兩個 | 50 MB | 〃 |
| 之後 | 雪山 | 冰雪魔法 `ice.js`、`crown.js` | 現有的六個動作裡選兩個 | 18 MB | 〃（歌聲見「授權」） |
| 不放 | 舞台 | KTV `ktv.js` | | 65 MB | 沒有歌聲檔就不能開（見「授權」） |

動作先都用現有的六個（`alternate`、`cactus`、`open`、`reach`、`side`、`star`），不同的關可以重複教；新動作改天再加（人，2026-12-11：「新動作先暫時還沒有加進去，先用原有的動作教就可以」）。

運動場不用奧運五環和奧運的名稱（受保護的標誌），Avatar 的那一場本來就是虛構的賽事名。

## 架構

原則照 [ARCHITECTURE.md](ARCHITECTURE.md)：全部在網頁裡，五個平台同一份；一個 renderer、一個教練。

```
src/levels/<id>.js        一關一個檔（資料：哪個場地、哪場表演、教哪些動作）；這個資料夾只放關卡
src/levels/chapters.js    章：每一章有哪幾關、照什麼順序（唯一要手動排順序的地方）
src/levels/index.js       自動產生（scripts/build-levels-index.mjs，npm run levels；build 前也會跑），不手改
src/levels/README.md      加一關的步驟
src/level-layout.js       純函式：號碼、分章、小鎮的路和樓的位置、走到門口的路線、哪一關開了
src/level-progress.js     進度（存在裝置上）
src/level-gates.js        地圖上的樓（3D：牆、屋頂、門、招牌、屋頂上的牌子、門口的圈）和點擊
src/play-levels-state.js  一關的六個階段（純的 reducer）
src/venues/<id>.js        一個場地一個檔（場景、瑜伽墊的位置）；大的部分放 src/venues/<id>/（例：arena/stands.js 看台和觀眾）
src/shows/<id>.js         一場表演一個檔（在某個場地裡的時間表：動作、鏡頭、字卡、口白）；搬來的時間表放 src/shows/<id>/timeline.js
src/show-kit/scan.js      場地共用的程式（Avatar 的 scan.js：掃描材質、方塊貼圖），沒有素材時用單色
src/show-rig.js           把 Avatar demo 的姿勢寫法套到 Yoga2 的教練骨架（見下）
src/play-levels.js        每個階段要做的事：載入場地、表演、換課程、過關、回地圖
src/play-world.js         地圖：草地、小鎮的路、樹、石頭、方位牌
public/shows/pool/        素材池：貼圖照名稱放（pool/tex/<名稱>_diff|nor|arm.jpg，和 Avatar 的 scan.js 一樣），各場共用、只存一份
public/shows/<場地或表演id>/manifest.json   這一場用到池子裡的哪些檔、聲音、大小
scripts/pack-shows.mjs    npm run pack-shows：從本機的素材做出 public/shows/（縮貼圖、聲音、manifest、CREDITS.md）
scripts/show-audio.py     一場的聲音：Avatar 的 make_audio.py（取 origin/main 那個 commit 的檔），不錄人聲
scripts/new-level.mjs     `npm run new-level <id>`：產生一關的空檔和測試
```

### 為什麼這樣分：到 100 關也只是加檔案

| 會變多的東西 | 做法 |
|---|---|
| 關卡 | **關卡、場地、表演分開**。100 關不會有 100 個場地：一關只寫「在哪個場地、播哪場表演（可以沒有）、教哪些動作」。同一個場地可以有很多關（運動場第 1 課、第 2 課……），同一場表演也可以給好幾關用 |
| 順序和號碼 | 關卡檔裡**不寫號碼、不寫座標**。順序只寫在 `chapters.js`；號碼、關卡門的位置、「做完哪一關才打開」都從順序算出來。中間插一關不用改別的檔 |
| 地圖 | 一張地圖放不下 100 棟樓：**一章一張地圖**（一章最多 15 關），樓沿著街自動排：先排大路兩邊的兩排（直拿的手機看得到），再排外面兩排；最後一棟是往下一章的樓 |
| 啟動時間 | 啟動時只讀很小的 `index.js`（id、名稱、屬於哪一章）。場地、表演的程式和素材**進那一關才載入**（`import()`），離開就釋放 |
| App 大小 | 素材放共用的池子，同一張貼圖只存一份。每一場的 `manifest.json` 寫明要哪些檔；每一場標成「跟 App 一起」或「進關卡時下載」。大小預算只算「跟 App 一起」的 |
| 進度 | 照關卡 id 存（不照號碼），資料有版本號；關卡改名或刪掉，舊的進度留著不會壞 |
| 人工 | `npm run new-level <id>` 產生空檔；`npm test` 檢查每一關（見下）。加一關的步驟寫在 `src/levels/README.md`，像 `src/courses/README.md` |

### 關卡資料 `src/levels/<id>.js`

```js
// src/levels/stadium-1.js
export default Object.freeze({
  id: 'stadium-1', name: '運動場',
  venue: 'arena',                        // src/venues/arena.js
  show: 'athlete',                       // src/shows/athlete.js；null：不表演，直接上課
  lessons: Object.freeze(['star', 'reach']),
});

// src/levels/chapters.js
export const CHAPTERS = Object.freeze([
  { id: 'c1', name: '第一章', levels: ['stadium-1'] },   // 第二段：['house-1', 'beach-1', 'stadium-1', …]
]);
```

`tests/levels.test.js` 檢查全部關卡（不管幾關）：`index.js` 和資料夾一致（忘了重新產生會失敗）、每一關都在某一章裡而且只出現一次、`venue`／`show`／`lessons` 都存在、表演的場地和關卡的場地相同、每一場的 manifest 裡的檔都在池子裡、id 不重複、每一關用說的選得到（「第 N 關」「下一關」）。

### 一場表演 `src/shows/<id>.js`（合約）

Avatar 的 demo 是獨立的網頁（自己的 renderer、16:9、一開頁就跑）。搬進來時改成模組：

```js
export default {
  id: 'athlete', venue: 'arena', seconds: 30,   // 播出的長度（Avatar 的時間表 60 秒，照 cuts 接成 30 秒）
  source: 'WangChengYeh/Avatar demo/athlete.js @ <commit>',
  async build({ THREE, venue, assets, quality })   // venue：已經建好的場地（src/venues/arena.js 給 group、mat、觀眾等）
    → { poseAt(t) → { bones, root },      // 第 t 秒教練每根骨頭的角度和位置
        shotAt(t, aspect) → { position, target, fov },   // 直向的鏡頭
        captionsAt(t) → [{ text, place }],
        says: [[t, '口白']],              // 由裝置的語音念
        update(t), dispose() }
};
```

步驟 1 的表演是「舞蹈表演」：`{ id, venue, dance, seconds }`，教練在場地中央跳一段現有的舞（`src/shows/athlete.js` 現在就是這種）；步驟 2 換成上面的合約。

場地 `src/venues/<id>.js` 的合約：`async build({ THREE, assets, quality }) → { group, mat: { x, z, heading }, update(t), dispose() }`。場地自己就能當上課的背景；表演只是在場地裡加一段時間表。

- **做好的樣子（步驟 2）**：表演的 `build({ THREE, rig, venue })` 回傳 `{ frame(s, aspect) → { camera: { pos, look, fov }, caption, banner, venue: { t, busy, at } }, dispose }`；`play-levels.js` 每一格呼叫它（app.js 這時把教練和鏡頭交出去），字卡顯示在畫面下方，場地照 `venue` 更新觀眾、閃光、大螢幕、彩帶。表演的模組也寫 `assets`（要打包的貼圖、聲音）和 `says`（口白和秒數）。場地的合約多了 `fog`（離開時放回）和 `update()`。
- **教練的骨架（量過）**：Avatar 的 GLB 靜止時是 T 字，Luna 是 A 字（手臂往下約 70°）。表演開始時 `show-rig.js` 先把教練瞄成 Avatar 的靜止方向（量出來的一張表，`AVATAR_REST`），再照 Avatar 的公式 `local = REST·W⁻¹·q·W` 擺姿勢；站的位置、面向、翻轉放在教練的舞台上；結束時每根骨頭和舞台都放回去（上課的姿勢不會管脖子、腳）。
- **一個 renderer**：場景加進 Yoga2 的 `scene`，不開第二個 canvas。Avatar demo 的後製（`EffectComposer`、bloom、環境遮蔽）第一版不搬；`quality` 高的裝置之後再加。
- **教練**：`show-rig.js` 把 Avatar 的 `POSE`（每根骨頭繞房間軸轉幾度）套到 Yoga2-Humanoid-1 的 22 個關節；手指骨有就用、沒有就略過；每一格貼地（Avatar 的 `footing.js` 的做法）。預設教練 Luna 先用；之後換 ChatGPT avatar 不用改表演的程式。
- **只畫在這一場的服裝**（體操服、泳裝、摔角服是改材質畫上去的）：照 avatar 的貼圖位置畫，換了教練模型不一定對得上。第一版用教練原本的衣服，服裝等教練模型定了再做。
- **第二個人**（沙灘的分身、格鬥和摔角的對手）：複製同一個教練模型（`SkeletonUtils.clone`）。
- **three.js 版本**：Avatar 用 0.170（CDN），Yoga2 用 0.180（打包、離線）。搬的時候照 0.180 改；需要的 addons 從 `node_modules` 打包。

### 直向

- 每一場的鏡頭（`SHOTS`）是照 16:9 排的，要一場一場重排成 9:16：人站著佔畫面高度六到八成；會橫向移動的段落（體操的翻騰、排球）鏡頭跟著人、拉遠到人不出畫面；`shotAt(t, aspect)` 拿到實際的長寬比，橫放的平板和電腦用原本的鏡頭。
- 字卡改放上下兩端，不壓到人。
- 檢查：node 裡讀不了 GLB，所以這一項在瀏覽器做：`__yoga2Levels.holdShow(s)` 停在第 s 秒、`showProbe()` 回傳頭和腳在畫面上的位置。運動選手（直向）每 0.5 秒量一次：頭一直在畫面裡；腳只有在兩個刻意的頭部特寫時出畫面。

### 聲音

- 音樂和音效：Avatar 的 `make_audio.py` 產生的 wav（程式合成），照 `cuts.json` 剪成 30 秒，轉成 AAC（約 96 kbps，一場約 0.4 MB），放 `public/shows/<id>/audio.m4a`。
- 口白：不用 wav 裡 Mac 內建語音念的那一軌（見「授權」），改由裝置自己的語音照 `says` 念（走 App 現有的說話路線，回音消除照常）。`make_audio.py` 產生時關掉口白那一軌。
- **表演時不聽**（和原本的規劃不同）：Android 的通話狀態會把音樂壓小（人說「很小聲」），iPhone 上網頁放的音樂不在回音消除的那條路上。所以表演開始時停止聆聽、留下「跳過」的按鈕，到瑜伽墊時再開。
- 口白（「現在進行地板項目：Luna。」「十四點三三三分！」）由教練的聲音照秒數念。

### 素材 `public/shows/<id>/`

- 來源：這台 Mac 的 `~/Documents/Claude/assets/scene`（Poly Haven，CC0，260 MB）和 Avatar 的 `make_audio.py`。
- `scripts/pack-shows.mjs <id>`：只拿這一場用到的；貼圖縮成 512（實測 40 張：剩原本的 7%）；模型的 `.bin` 照搬（之後超過預算再量化）；天空 `.hdr` 縮成 512；寫 `manifest.json`（檔名、大小、sha256、來源）。
- 沒有素材也要能開（單色、少擺設），和 Avatar demo 一樣：CI 和別人 clone 下來不用先抓 260 MB。
- `public/shows/` 進 repo（公開：只有 CC0 的掃描和程式合成的聲音，沒有人物）。

### App 大小的預算

規則（人，2026-12-11）：**每個平台不超過現在的兩倍。**

| | 現在（0.14.5） | 上限 | 前三關後（估） | 九場全放（估） |
|---|---|---|---|---|
| 第一關實際打包（步驟 2） | | | 0.49 MB：3 張 512 px 貼圖 0.11 MB、30 秒聲音 0.38 MB（場地只用一種掃描材質，觀眾、看台都是程式畫的） | |
| iPhone `.ipa` | 69 MB | 138 MB | 約 109 MB | 約 156 MB，**超過** |
| Mac `.zip` | 76 MB | 152 MB | 約 116 MB | 約 163 MB，**超過** |
| Android `.aab` | 112 MB | 224 MB | 約 152 MB | 約 199 MB |
| Windows `.zip` | 150 MB | 300 MB | 約 190 MB | 約 237 MB |

- 估法：貼圖 207 MB × 7% ≈ 15 MB；模型形狀 54 MB、天空 8 MB 照搬；聲音九場約 4 MB；程式不到 1 MB。前三關的素材壓縮前 140 MB，約佔 40 MB。這是估計，`pack-shows.mjs` 做出來以後把實際數字填回這張表。
- `npm test`（`tests/shows.test.js`）檢查：每個 manifest 的檔案都在、sha256 對得上、跟 App 一起的總大小小於 69 MB（最小的 App 現在的大小，也就是可以再長的量）。
- 第四場以後，iPhone 和 Mac 會碰到上限：到時候二選一，量化模型形狀，或這一場改成進關卡時才下載（像 AI 模型：先問、存在裝置上）。

### 效能

- 目標：OnePlus（Snapdragon 8 Elite）和 iPhone 13 表演時 30 fps 以上；上課時和現在一樣。
- 表演時相機姿勢（MediaPipe）和 AI 都停，GPU 全給畫面；回到上課再開。
- 場景的量照 `quality` 分級：觀眾人數、影子、彩帶數量；用現有的自動降規（[PERFORMANCE.md](PERFORMANCE.md)）。
- 運動場在省電模式（`quality: 'low'`）：看台 6 排（平常 14 排）、主燈不投影子、彩帶 300 片（平常 900）。Mac 瀏覽器量：進場建場地 0.8 秒（平常約 3 秒），表演 60 fps；看起來前排仍坐滿。
- 省電模式或舊手機：不播場景，教練在地圖上跳一段現有的舞當表演，流程照走。

### 進度和語音

- 進度存在這台裝置：`localStorage yoga2.levels.v1` = `{ done: {關卡id: {at, inFrame, match}}, last }`。
- 固定說法（`coach-tools.js` 的 `parseLevelPhrase`，在 `voice-panel.js` 的娛樂模式那一段先接）：「第 N 關」「下一關」「進去」「回地圖」「再一次」。「再一次」只有在過關畫面是「這一關再做一次」；上課時照舊是「再做一次這個動作」。表演時不聽，所以沒有「跳過」的語音，用按鈕。
- AI 的工具（`coach-tools.js`）：`go_level {number}`、`next_level`、`back_to_map`，同一套檢查；`window.__yoga2Tools` 也能呼叫。都交給 `play-levels.js` 的 `command()`，不適用時回 null，讓那句話照原本的意思走。
- 地圖是小鎮（人，2026-12-11：「地圖上是一個一個building, 有道路, 2D 排列, 要移動到這個building 門口才能進去」）。**只有站到門口的圈裡才會進去**（`play-levels.js` 的 `doors`，每一格檢查她的位置）：點樓（`level-gates.js` 的 `hit`）、點上方面板的關卡、說「第 N 關」，教練都是沿著路（`level-layout.js` 的 `routeTo`：先回街的中間，再走大路、橫街，最後轉進門口）快步走過去（每秒 2.8 公尺，最遠約 12 秒）；走到一半點別棟，就改走過去。過關畫面說「第 N 關」「下一關」照舊直接進。
- 回到地圖時，她站的那個門口不算（剛從那一關出來，例如場地還在載入時就說「回地圖」）：要先走開再走回來才進。
- 「逐關打開」是 `play-levels.js` 的 `ALL_OPEN`。Beta（v0.15.0）是 `true`：每一關都可以直接進去（人，2026-12-11：「Beta 版本，每個gate 都可以直接去，不卡gate dependency」）；改回 `false` 就一關接一關。

## 授權

| 東西 | 來源 | 能不能放進公開的 App |
|---|---|---|
| 表演的程式 | Avatar repo（同一個人的） | 可以 |
| 場景的掃描 | Poly Haven，CC0 | 可以；`public/shows/CREDITS.md` 列出每一個 |
| 音樂、音效 | `make_audio.py` 用程式合成 | 可以 |
| 口白 | Mac 內建語音 `say` 錄的 | **不放**：系統語音的錄音能不能散布不確定。改由裝置自己的語音現場念 |
| KTV、冰雪的歌聲 | 研究用的歌聲模型唱的 | **不放**：模型的授權不確定。KTV 不做；冰雪用它本來就有的鐘琴旋律（沒有歌聲檔時的做法） |
| 教練模型（ChatGPT avatar） | avatar 專案 | **要人決定**：規則是 avatar 的 GLB 不進公開的 repo；要讓所有人看到就得跟 App 一起公開。在那之前，公開版用 Luna，自己的手機用「換教練的 3D 模型」匯入 |

## 步驟（一步一個 PR）

### 第一段：一關做到完整（運動場）

| # | 做什麼 | 做完的樣子 | 狀態 |
|---|---|---|---|
| 0 | 這份規劃給 `ae` 審（[PLAN REVIEW REQUEST]） | 通過（≥ 7.0） | **沒做到**：Yoga2 沒有設定 `ae`（`ask ae` 回 `unknown agent`；這台 Mac 只有另一個專案的 CCB 設定） |
| 1 | 骨架，照 100 關的結構：`src/levels/`（一關 `stadium-1`、`chapters.js`、自動產生的 `index.js`、`new-level`）、`play-levels.js`、地圖上自動排的關卡門、在場地的墊子上課、過關和進度。場地先是空地、表演先用現有的舞代替 | 不用任何新素材就能從地圖走完一關；`levels.test.js`、狀態機的測試；用假資料測 100 關（產生、排門、分章、啟動時不載入場地） | 做好（瀏覽器裡走完：點地圖上的門 → 表演 → 跳過 → 上課 → 過關 → 回地圖，重新載入後進度還在；`npm test` 501 個通過）；手機還沒走 |
| 2 | 場地 `arena`、表演 `athlete`（直向）、`show-player.js`、`show-rig.js`、`pack-shows.mjs` 和素材池 | OnePlus 和 iPhone 13 上 30 fps、教練不破圖、頭腳都在畫面裡；大小的實際數字填回表裡 | 做好，**手機還沒量**：Mac 瀏覽器 60 fps、進場建場地約 3 秒、頭在畫面裡（見「直向」）、第一關素材 0.49 MB；表演後在運動場的墊子上上課。沒搬：體操服、慢動作特寫、後製、掃描的天空光 |
| 3 | 這一關的語音和 AI 工具、結果畫面、四個 App 的自測加「走完第一關」 | 38 句語音測試不退步；自測通過 | 做好：語音在瀏覽器試過（第一關、第二關「沒有第 2 關」、回地圖、過關後的下一關／再一次、上課時的再一次仍是重做動作）；自測的檢查寫在網頁裡一份（`__yoga2Levels.selfTest()`），四個 App 各呼叫一次：Mac App（離線包）0 失敗、iPhone 模擬器 0 失敗；Android 和 Windows 要接手機／在 Windows 跑 |
| 地圖 | **小鎮地圖**（人，2026-12-11）：樓、路、走到門口才進去 | `levels.test.js`：門口在地圖範圍內、樓不壓到大路和樹、從墊子／每個門口／路外到每個門口的路線都在路上、不經過別的門口 | 做好（瀏覽器：點樓、走到一半換一棟、「第 6 關」走過去約 12 秒、一步一步走到門口、場地載入中回地圖不會再進去、自測通過）；手機還沒試 |
| 4 | **人 review 這一關**：兩支手機上從地圖走到過關 | 人說可以；要改的改完再看一次 | 做好（人，2026-12-11，在網頁試用版 v0.15.0-beta.2 上：「可以，流暢，繼續後面關卡」）。手機的 fps 沒有用工具量，以人的試用為準 |

第一段做完可以先發一版（人說才發）。

### 第二段：擴張成 9 關（第一段 review 過才開始）

| # | 做什麼 | 做完的樣子 |
|---|---|---|
| 5 | 「看房」：場地 `house`、表演 `house`、關卡 `house-1` | 只加檔案和 `chapters.js` 的一行，不改第一段的程式；改到了就表示結構不夠，先修結構 |
| | **做好（2026-12-11）**：`venues/house.js`＋`house/build.js`（房子、家具 20 多件掃描模型、程式長的樹和草、泳池、傍晚的光、會掀開的屋頂）、`shows/house.js`＋`house/timeline.js`（走路的步伐、介紹的姿勢、字幕、房間名）。結構補了三樣（之後的關都用得到）：骨架可以擺任何一根骨頭（`rig.apply`）、場地的墊子可以不在場地中央（`mat` 位置移到世界原點，表演的座標跟著移）、場地可以帶自己的環境光（離開時放回）。素材 23 MB（模型的形狀 18 MB、貼圖 3 MB）；Mac 瀏覽器進場約 12 秒、60 fps，直向頭一直在畫面裡 | |
| 6 | 「沙灘排球」（兩個教練） | 同上 |
| | **做好（2026-12-11）**：`venues/shore.js`＋`shore/build.js`（沙灘、海、球場和網、椰子樹、傘、救生台、傍晚的光）、`shows/beach.js`＋`beach/timeline.js`（她和分身打三球，反向運動學擺姿勢、球在手之間飛、沙子噴起、比分和喊聲、最後兩人走到鏡頭前）。分身是教練模型的複製（`SkeletonUtils.clone`），換教練不用改。結構補了：骨架交出 `model`、`stage` 給自己擺姿勢的表演；表演時練習墊藏起來。直向鏡頭往她那邊移，頭每 0.5 秒都在畫面裡。上課的墊子在網柱左邊 3 公尺（網柱的拉繩不在她身後）。素材 12 MB；Mac 瀏覽器進場約 5 秒、60 fps | |
| 7～11 | 健身房、夜市、擂台、森林、雪山，一場一個 PR | 同上；碰到大小上限的那一場改成「進關卡時下載」或量化模型 |
| | **健身房做好（2026-12-11）**：`venues/gym.js`＋`gym/build.js`（橡膠地板、中間木地板、磚牆、器材、窗外的樹、鏡子、頭頂的燈）、`shows/yoga.js`＋`yoga/timeline.js`（敬禮、側彎、前彎後彎、扭轉、戰士二、樹式、平衡、小跳；鏡頭慢慢左右擺、四段拉近到臉；老師的口令在裝置上念）。只加檔案、`chapters.js` 一行、`build.mjs` 多帶一個 three.js 的鏡子模組。直向頭每 0.5 秒都在畫面裡（拉近到臉時腳本來就不在）。素材 12 MB；Mac 瀏覽器進場約 6 秒、60 fps | |
| | **夜市做好（2026-12-11）**：`venues/street.js`＋`street/build.js`（七間店面、瓦屋頂、雕花門窗、招牌、燈籠、兩個攤子、遠處的塔、兩頭再看到一次老街、黃昏的天和月亮、霧）、`shows/fighter.js`＋`fighter/timeline.js`（她和 NOVA 對打：連環拳、側踢、百裂腳、上勾拳、超必殺、掃腿、慢動作 K.O.、她贏；每根骨頭照 demo 的先後慢慢跟上，出招那一刻手腳用兩段骨頭的反向運動學伸到打中的地方；火花、震波、汗珠、揚灰、打中時畫面停一下；血條、連擊、招式名是字幕）。NOVA 是教練模型的複製（自己一副骨架，`createShowRig` 第二次用）。沒搬：臉、戰鬥服、頭髮和布、景深、光暈、殘影。修了：娛樂模式下練習墊留在世界裡，表演找墊子要從整個場景找（沙灘排球也一樣）。素材 10 MB；Mac 瀏覽器進場約 5 秒、60 fps | |
| | **擂台做好（2026-12-11）**：`venues/ring.js`（運動場的看台放低 1.1 公尺，中間一座擂台：墊子、圍裙、角柱、三條繩、聚光燈；上課在擂台正中，鏡頭那一邊的繩子不畫）、`shows/wrestle.js`＋`wrestle/timeline.js`（她和 NOVA：角力、甩繩金臂勾、飛身雙腳踢、抱摔壓制數到二、後翻摔、角柱飛身壓制數到三、腰帶和彩帶；手抓對方用反向運動學；被甩向繩子那一邊繩子會彎；摔倒時鏡頭震；觀眾在大動作時歡呼；裁判數數在裝置上念）。沒搬：摔角服、靴子。素材 0.1 MB；Mac 瀏覽器進場約 3 秒、60 fps | |
| 12 | 第 9 關：用已有的場地加一關不同的動作（驗證「一個場地很多關」） | 只加一個關卡檔 |
| 13 | 文件改成現況（這份、[VOICE.md](VOICE.md)、README、`src/levels/README.md`）、CHANGELOG、發版 | 人說可以才發 |

九場表演裡 KTV 不放（見「授權」），所以九關是八個場地加一關重用場地。

每一步：`npm test` 全過；要改 App 殼的（應該沒有）才動原生程式；合併和發布都要人說。

## 測試

- 單元：關卡資料（含用假資料產生 100 關：排門、分章、號碼、解鎖順序、啟動時只讀 index）、狀態機（每個階段的進出、跳過、回地圖、沒相機）、`show-rig`（九個量過的瑜伽姿勢套到 Luna：關節位置和 Avatar 的差在容許內）、鏡頭（頭腳在畫面裡）、素材的 manifest（檔案都在、大小在預算內）。
- 閉環（[LOOP_QA.md](LOOP_QA.md)）：上課階段照現有的做法，場景換了以後 MediaPipe 還認得出教練。
- 手機：OnePlus、iPhone 13 各走一遍第一關，記 fps、溫度降規有沒有發生、聲音和動作有沒有對上。
- 自測：四個 App 的自測加「進第一關 → 跳過表演 → 上課開始」。

## 風險

| 風險 | 怎麼知道 | 怎麼辦 |
|---|---|---|
| Luna 的骨架套不上 Avatar 的姿勢（比例、手指、靜止姿勢不同） | 步驟 2 一開始先只套九個瑜伽姿勢看 | 在 `show-rig.js` 做靜止姿勢的換算；不行的動作改寫那一段 |
| 手機上場景太重 | 步驟 2 量 fps | 分級減量；最低一級不播場景 |
| 直向重排鏡頭很花時間 | 第一場做完看花多久 | 先求「人不出畫面」，漂亮的鏡頭之後再調 |
| 表演時的音樂被麥克風聽進去、誤觸指令 | 手機實測 | 表演時只接三個指令；不夠就表演時不聽 |
| 兩個 repo 的表演程式各改各的 | | 搬來的檔在開頭寫來源和 commit；Avatar 那邊改了要不要跟，一場一場決定，不自動同步 |
| App 超過兩倍 | `release.sh` 的檢查 | 量化模型，或按關下載 |

## 要人決定、還沒定的

1. 教練模型公開：ChatGPT avatar 的 GLB 要不要跟 App 一起公開發布（規則現在是不放）。
2. 第四場以後超過大小上限時：量化模型，還是按關下載。
3. 關卡要不要逐關解鎖（這份先寫成逐關，照 `chapters.js` 的順序）；要全部一開始就開，是 `play-levels.js` 裡的一個設定。
4. 新動作：改天再加；在那之前每一關從現有的六個動作裡選。
