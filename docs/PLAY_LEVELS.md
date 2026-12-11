# 娛樂模式的關卡：一關一場表演、一堂課（規劃，還沒實作）

更新日期：2026-12-11。這是執行前的規劃；實作後每一步把「狀態」那一欄改成做完的版本，和現況不符的段落直接改掉。

## 人要的

> 把娛樂模式的地圖變成一道一道的關卡，一關接一關……每一堂課有點像走進一個房間、走進沙灘、走進奧運場……教練做完 demo 之後，旁邊有一個瑜伽墊，教練就開始教瑜伽的動作。（2026-12-11）
>
> https://github.com/WangChengYeh/Avatar demo 的部分一場一場。
>
> App 變大不超過一倍就繼續；新的手機跑得動；改成直向的畫面；教練的模型以後上 ChatGPT avatar。

## 一關的流程

```
地圖 ──走到關卡門──▶ 進場 ──▶ 表演（30 秒，可跳過）──▶ 走到瑜伽墊 ──▶ 上課（現有的課程引擎）──▶ 過關 ──▶ 地圖（下一關打開）
  ▲                                                                                              │
  └──────────────────────────── 「回地圖」隨時可以 ◀──────────────────────────────────────────────┘
```

| 階段 | 畫面 | 教練 | 聽得到的指令 |
|---|---|---|---|
| 地圖 `map` | 現在的草地，路上一道一道的關卡門（號碼、名稱、已過關／可以進／還沒開） | 現有的走、轉、跳、舞 | 「第二關」「下一關」「進去」和現有的娛樂模式指令 |
| 進場 `enter` | 淡出草地、淡入這一場的場景 | 走進場地（1～2 秒） | 「回地圖」 |
| 表演 `show` | 這一場的場景、鏡頭、字卡，直向 | 照這一場的時間表動 | 只接「跳過」「暫停」「回地圖」（教練的聲音和音樂在放，見 [VOICE.md](VOICE.md) 的回音一節） |
| 上墊 `to-mat` | 同一個場景，鏡頭回到練習視角 | 走到場地裡的瑜伽墊，轉向鏡頭 | 「回地圖」 |
| 上課 `lesson` | 同一個場景，練習的畫面（分數、提示） | 這一關的動作，口令、相機評分照現在的課程 | 現在上課的全部指令 |
| 過關 `result` | 這一關的分數（在鏡頭、像教練的平均），「下一關」「再一次」「回地圖」 | 揮手或小跳 | 「下一關」「再一次」「回地圖」 |

沒開相機也能過關（照現在的課程：相機是加分，不是門檻）；只是結果畫面不顯示分數。

## 關卡和場次

表演來自 Avatar repo 的 `demo/`（three.js，九場；程式在公開 repo，GLB、聲音、影片不在）。地圖上的順序照人說的：房間 → 沙灘 → 運動場。

| 關 | 場地 | 表演（Avatar demo） | 教的動作（現有的） | 場景素材（壓縮前） | 做的順序 |
|---|---|---|---|---|---|
| 1 | 房子 | 看房 `house.js` | `open`、`side` | 75 MB | 第二 |
| 2 | 沙灘 | 沙灘排球 `beach.js`、`shore.js` | `cactus`、`alternate` | 61 MB | 第三 |
| 3 | 運動場 | 運動選手 `athlete.js`、`arena.js` | `star`、`reach` | 4 MB | **第一**（素材最小，先把整條路走通） |
| 之後 | 健身房 | 瑜伽教練 `yoga_gym.js`、`gym3d.js` | 新動作 | 42 MB | 三關做完再排 |
| 之後 | 夜市 | 格鬥 `fighter.js`、`street.js` | 新動作 | 56 MB | 〃 |
| 之後 | 擂台 | 女子摔角 `wrestle.js` | 新動作 | 0 | 〃 |
| 之後 | 森林 | 精靈弓手 `archer.js`、`forest.js`、`bow.js` | 新動作 | 50 MB | 〃 |
| 之後 | 雪山 | 冰雪魔法 `ice.js`、`crown.js` | 新動作 | 18 MB | 〃（歌聲見「授權」） |
| 不放 | 舞台 | KTV `ktv.js` | | 65 MB | 沒有歌聲檔就不能開（見「授權」） |

運動場不用奧運五環和奧運的名稱（受保護的標誌），Avatar 的那一場本來就是虛構的賽事名。

## 架構

原則照 [ARCHITECTURE.md](ARCHITECTURE.md)：全部在網頁裡，五個平台同一份；一個 renderer、一個教練。

```
src/levels/            一關一個檔（資料）＋ index.js           ← 像 src/courses/
src/shows/             一場一個檔（從 Avatar demo 搬來）＋共用的 kit
src/show-player.js     播一場：時間、鏡頭、字卡、聲音、跳過
src/show-rig.js        把 Avatar demo 的姿勢寫法套到 Yoga2 的教練骨架
src/play-levels.js     關卡的狀態機（上表的六個階段）、進度
src/play-world.js      現有的地圖 ＋ 關卡門
public/shows/<id>/     這一場的素材：貼圖、模型、聲音、manifest.json
scripts/pack-shows.mjs 從本機的素材做出 public/shows/（縮貼圖、轉聲音、算大小）
```

### 關卡資料 `src/levels/<id>.js`

```js
export default Object.freeze({
  id: 'stadium', number: 3, name: '運動場',
  show: 'athlete',                       // src/shows/athlete.js
  lessons: Object.freeze(['star', 'reach']),
  gate: Object.freeze([0, -18]),         // 地圖上關卡門的位置（公尺）
  needs: 'beach',                        // 做完哪一關才打開；null：一開始就開
});
```

`tests/levels.test.js` 檢查：每個檔都有列在 `index.js`、`show` 和 `lessons` 都存在、號碼連續、`needs` 沒有繞圈、每一關用說的選得到。

### 一場表演 `src/shows/<id>.js`（合約）

Avatar 的 demo 是獨立的網頁（自己的 renderer、16:9、一開頁就跑）。搬進來時改成模組：

```js
export default {
  id: 'athlete', seconds: 30,            // 播出的長度（Avatar 的時間表 60 秒，照 cuts 接成 30 秒）
  source: 'WangChengYeh/Avatar demo/athlete.js @ <commit>',
  async build({ THREE, assets, quality }) // 建場景；assets.texture(name)、assets.model(name)、assets.audio()
    → { group,                            // 加進 scene 的場景
        mat: { x, z, heading },           // 瑜伽墊在場地裡的位置
        poseAt(t) → { bones, root },      // 第 t 秒教練每根骨頭的角度和位置
        shotAt(t, aspect) → { position, target, fov },   // 直向的鏡頭
        captionsAt(t) → [{ text, place }],
        says: [[t, '口白']],              // 由裝置的語音念
        update(t), dispose() }
};
```

- **一個 renderer**：場景加進 Yoga2 的 `scene`，不開第二個 canvas。Avatar demo 的後製（`EffectComposer`、bloom、環境遮蔽）第一版不搬；`quality` 高的裝置之後再加。
- **教練**：`show-rig.js` 把 Avatar 的 `POSE`（每根骨頭繞房間軸轉幾度）套到 Yoga2-Humanoid-1 的 22 個關節；手指骨有就用、沒有就略過；每一格貼地（Avatar 的 `footing.js` 的做法）。預設教練 Luna 先用；之後換 ChatGPT avatar 不用改表演的程式。
- **只畫在這一場的服裝**（體操服、泳裝、摔角服是改材質畫上去的）：照 avatar 的貼圖位置畫，換了教練模型不一定對得上。第一版用教練原本的衣服，服裝等教練模型定了再做。
- **第二個人**（沙灘的分身、格鬥和摔角的對手）：複製同一個教練模型（`SkeletonUtils.clone`）。
- **three.js 版本**：Avatar 用 0.170（CDN），Yoga2 用 0.180（打包、離線）。搬的時候照 0.180 改；需要的 addons 從 `node_modules` 打包。

### 直向

- 每一場的鏡頭（`SHOTS`）是照 16:9 排的，要一場一場重排成 9:16：人站著佔畫面高度六到八成；會橫向移動的段落（體操的翻騰、排球）鏡頭跟著人、拉遠到人不出畫面；`shotAt(t, aspect)` 拿到實際的長寬比，橫放的平板和電腦用原本的鏡頭。
- 字卡改放上下兩端，不壓到人。
- `tests/show-shots.test.js`：每一場每 0.5 秒算一次，教練的頭和腳投影在畫面裡（直向和橫向各一次）。

### 聲音

- 音樂和音效：Avatar 的 `make_audio.py` 產生的 wav（程式合成），照 `cuts.json` 剪成 30 秒，轉成 AAC（約 96 kbps，一場約 0.4 MB），放 `public/shows/<id>/audio.m4a`。
- 口白：不用 wav 裡 Mac 內建語音念的那一軌（見「授權」），改由裝置自己的語音照 `says` 念（走 App 現有的說話路線，回音消除照常）。`make_audio.py` 產生時關掉口白那一軌。
- 表演時麥克風照開，但只接「跳過」「暫停」「回地圖」；音樂走和教練同一條聲音路線，回音消除才扣得掉（Android 的通話狀態下音樂會變成單聲道、音質較差：實測後決定表演時要不要先離開通話狀態、改成不聽）。

### 素材 `public/shows/<id>/`

- 來源：這台 Mac 的 `~/Documents/Claude/assets/scene`（Poly Haven，CC0，260 MB）和 Avatar 的 `make_audio.py`。
- `scripts/pack-shows.mjs <id>`：只拿這一場用到的；貼圖縮成 512（實測 40 張：剩原本的 7%）；模型的 `.bin` 照搬（之後超過預算再量化）；天空 `.hdr` 縮成 512；寫 `manifest.json`（檔名、大小、sha256、來源）。
- 沒有素材也要能開（單色、少擺設），和 Avatar demo 一樣：CI 和別人 clone 下來不用先抓 260 MB。
- `public/shows/` 進 repo（公開：只有 CC0 的掃描和程式合成的聲音，沒有人物）。

### App 大小的預算

規則（人，2026-12-11）：**每個平台不超過現在的兩倍。**

| | 現在（0.14.5） | 上限 | 前三關後（估） | 九場全放（估） |
|---|---|---|---|---|
| iPhone `.ipa` | 69 MB | 138 MB | 約 109 MB | 約 156 MB，**超過** |
| Mac `.zip` | 76 MB | 152 MB | 約 116 MB | 約 163 MB，**超過** |
| Android `.aab` | 112 MB | 224 MB | 約 152 MB | 約 199 MB |
| Windows `.zip` | 150 MB | 300 MB | 約 190 MB | 約 237 MB |

- 估法：貼圖 207 MB × 7% ≈ 15 MB；模型形狀 54 MB、天空 8 MB 照搬；聲音九場約 4 MB；程式不到 1 MB。前三關的素材壓縮前 140 MB，約佔 40 MB。這是估計，`pack-shows.mjs` 做出來以後把實際數字填回這張表。
- `scripts/release.sh` 加一個檢查：`public/shows/` 的總大小超過預算就停。
- 第四場以後，iPhone 和 Mac 會碰到上限：到時候二選一，量化模型形狀，或這一場改成進關卡時才下載（像 AI 模型：先問、存在裝置上）。

### 效能

- 目標：OnePlus（Snapdragon 8 Elite）和 iPhone 13 表演時 30 fps 以上；上課時和現在一樣。
- 表演時相機姿勢（MediaPipe）和 AI 都停，GPU 全給畫面；回到上課再開。
- 場景的量照 `quality` 分級：觀眾人數、影子、彩帶數量；用現有的自動降規（[PERFORMANCE.md](PERFORMANCE.md)）。
- 省電模式或舊手機：不播場景，教練在地圖上跳一段現有的舞當表演，流程照走。

### 進度和語音

- 進度存在這台裝置：`localStorage yoga2.levels.v1` = `{ done: {關卡id: {at, inFrame, match}}, last }`。
- 固定說法（`voice-intents.js`）：「下一關」「第 N 關」「進去」「跳過」「再一次」「回地圖」；AI 的工具（`coach-tools.js`）加 `go_level {number}`、`skip_show`、`back_to_map`，同一套檢查。
- 關卡門也可以用點的。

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

| # | 做什麼 | 做完的樣子 | 狀態 |
|---|---|---|---|
| 0 | 這份規劃給 `ae` 審（[PLAN REVIEW REQUEST]） | 通過（≥ 7.0） | 還沒 |
| 1 | 骨架：`src/levels/`、`play-levels.js`、地圖上的關卡門、在場地的墊子上課、過關和進度。表演先用現有的舞代替 | 不用任何新素材就能從地圖走完一關；`levels.test.js`、狀態機的測試；手機上走一遍 | 還沒 |
| 2 | `show-player.js`、`show-rig.js`、第一場「運動選手」（直向）、`pack-shows.mjs` | OnePlus 和 iPhone 13 上 30 fps、教練不破圖、頭腳都在畫面裡；大小的實際數字填回表裡 | 還沒 |
| 3 | 「看房」 | 同上；口白由裝置念、嘴不動也可以 | 還沒 |
| 4 | 「沙灘排球」（兩個教練） | 同上 | 還沒 |
| 5 | 語音和 AI 的工具、結果畫面、各平台自測加一項「走完第一關」 | 38 句語音測試不退步；四個 App 的自測通過 | 還沒 |
| 6 | 文件改成現況（這份、[VOICE.md](VOICE.md)、README）、CHANGELOG、發 0.15.0 | 人說可以才發 | 還沒 |
| 之後 | 其餘五場，一場一個 PR；碰到大小上限時先決定量化或按關下載 | | |

每一步：`npm test` 全過；要改 App 殼的（應該沒有）才動原生程式；合併和發布都要人說。

## 測試

- 單元：關卡資料、狀態機（每個階段的進出、跳過、回地圖、沒相機）、`show-rig`（九個量過的瑜伽姿勢套到 Luna：關節位置和 Avatar 的差在容許內）、鏡頭（頭腳在畫面裡）、素材的 manifest（檔案都在、大小在預算內）。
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
3. 關卡要不要逐關解鎖（這份先寫成逐關：`needs`）；要全部一開始就開，把 `needs` 都設成 `null`。
4. 之後五場各教什麼新動作（現有的六個動作前三關用完了）。
