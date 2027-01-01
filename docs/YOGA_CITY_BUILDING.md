# 蓋一棟樓：進階參考（介面合約）

更新日期：2026-12-16。**要加一棟樓，先看 [src/buildings/README.md](../src/buildings/README.md)**：用 `npm run new-building` 產生一整棟，再改成要的樣子，從開始到送出 PR 都在那裡。

這份是那套積木底下的合約。只有積木做不到時才需要：用掃描素材的大場地、搬 Avatar demo 的時間表、第二個人、自己算每一格的鏡頭。

## 1. 一棟樓 = 四個檔

| 檔 | 做什麼 | 範例 |
|---|---|---|
| `src/levels/<id>.js` | 這一關：名稱、在哪個場地、播哪場表演（`show: null`：直接上課） | `src/levels/ring-1.js` |
| `src/buildings/<venue>.js` | 地圖上那棟樓的外觀（屋頂、牆、招牌高度） | `src/buildings/ring.js`（紫色圓頂） |
| `src/venues/<venue>.js` | 走進去之後的場景，和瑜伽墊的位置 | `src/venues/ring.js` |
| `src/shows/<show>.js`（大的放 `src/shows/<show>/timeline.js`） | 30 秒的表演：動作、鏡頭、字卡、口白 | `src/shows/athlete.js` |

上的課不用寫：照課程選單的順序，第 1 關（瑜伽館）是基本課程一，第 2 關是基本課程二，第 3 關是訓練重點課程……沒有課的關（Cosplay 館、建築公司、寵物店）不算；（`src/flow/level-course.js`）。設計的來龍去脈在 [PLAY_LEVELS.md](PLAY_LEVELS.md)。

## 2. 模型怎麼來

| 東西 | 從哪裡來 | 限制 |
|---|---|---|
| **地圖上的樓** | 用 three.js 的基本形狀（Box、Cylinder、Cone、Sphere、Torus）在程式裡組，不載入檔案 | 在地塊裡：寬 `TOWN.building.w` 4.4 m × 深 `d` 3.6 m，牆高約 `h` 3 m；前面朝 +z，門在前面正中；屋頂的零件用 `roof(paint)` 依顏色合成一個網格，整棟樓維持「幾個 draw call」（測試會量）；顏色都經 `paint(color, options)`（關卡未開時變灰） |
| **場地（進去之後）** | 1. 先用程式畫（形狀、`CanvasTexture`），**沒有素材也要能開**；2. 要更像再加 Poly Haven（CC0）的貼圖和模型：原檔在這台 Mac 的 `~/Documents/Claude/assets/scene`，用 `npm run pack-shows <id>` 打包到 `public/shows/` | 貼圖縮成 512 px、手機版 256 px（`.s.jpg`）；模型用 gltfpack 壓縮；每個場地打成一包（`packs/<id>.bin`）；只在 `assets` 寫要用的名稱，同一張貼圖全站只存一份 |
| **教練** | 不做新模型：用目前的教練（預設 Luna，或人換上的 GLB），表演用 `rig` 擺姿勢 | 骨架是 Yoga2-Humanoid-1（22 個關節，見 [GLB_IMPORT.md](GLB_IMPORT.md)）；要換教練是另一件事，不在這份範圍 |
| **第二個人**（對手、分身） | 複製教練（`SkeletonUtils.clone`），用 `src/show-kit/twin.js` 換衣服顏色 | 範例：`src/shows/wrestle.js` 的 ROXY |
| **動作** | Avatar repo（`WangChengYeh/Avatar` 的 `demo/`）的時間表搬過來，或自己寫關鍵格 `POSE` / `KEYS` | 寫上來源和 commit（`source` 或檔頭註解）；Avatar 的 GLB、聲音、影片不搬 |
| **音樂和音效** | 程式合成（`scripts/show-audio.py`，Avatar 的 `make_audio.py`），剪成 30 秒 MP3（112 kbps，約 0.4 MB） | 不放錄好的人聲和歌聲；口白交給裝置念（第 5 節） |

大小預算：App 變大不超過一倍。一個場地打包後目標 ≤ 12 MB；只用程式畫的場地可以是 0。

## 3. 介面怎麼接（合約）

### 3.1 關卡 `src/levels/<id>.js`

```js
// One level: see src/levels/README.md.
export default Object.freeze({
  id: 'forest-1',          // 英文小寫和 -；進度照它存，改了就是另一關
  name: '森林弓手',         // 地圖招牌和語音念的名稱：短（2–5 字）、和別關不同音
  venue: 'forest',         // src/venues/forest.js
  show: 'archer',          // src/shows/archer.js；null：不表演
  // seafront: true,       // 可不寫：樓放在海邊第一排
});
```

### 3.2 樓的外觀 `src/buildings/<venue>.js`

```js
import * as THREE from 'three';
import { box, roof, W, D } from './kit.js?v=X.Y.Z';
export default function forest(paint) {
  const g = new THREE.Group();
  // …牆、窗（windowsOn(...)）、屋頂（roof(paint) → k.add(color, geom…) → k.into(g)）
  return { group: g, sign: 2.0, top: 3.4, doorZ: D / 2 + .012, doorH: 2.1 };
  //        招牌高度   樓頂高度（放號碼牌）   門的 z     門的高度（門打開的動畫用）
}
```

檔名就是場地 id；`src/buildings/index.js` 由 `npm run levels` 產生，不放進蓋樓的 PR（issue 856：同時蓋才不會衝突）。每個場地都要有自己的樓，測試會擋。

### 3.3 場地 `src/venues/<venue>.js`

```js
export default {
  id: 'forest', name: '森林',
  assets: Object.freeze({ tex: Object.freeze(['forest_ground']) }),   // 池子裡的貼圖名稱；沒有就 {}
  async build({ THREE, renderer, quality }) {                       // quality === 'low'：手機，少畫一點
    // 池子裡的貼圖經 src/show-kit/scan.js 拿（沒有素材時它給單色）
    const group = new THREE.Group(); group.name = 'Yoga2VenueForest';
    // …地面、燈光、擺設；瑜伽墊放的地方要平、要空
    return {
      group,
      mat: Object.freeze({ x: 0, z: 0, heading: 0 }),  // 上課的位置和面向
      sky: 0x9fc9e8, fog: null,                        // 背景色、霧（離開時放回原本的）
      update({ t, idle } = {}) {},                     // 每一格（表演時 t 是秒數，否則 idle）
      dispose() { /* 用 show-kit/dispose.js 的 disposeTree(group) 釋放 */ },
    };
  },
};
```

### 3.4 表演 `src/shows/<show>.js`

```js
export default {
  id: 'archer', venue: 'forest', name: '精靈弓手', seconds: 30,
  assets: Object.freeze({ audio: 'archer' }),          // public/shows/archer/ 的音樂；沒有就不寫
  says: Object.freeze([[0.5, '歡迎來到森林。'], [27, '漂亮的一箭！']]),   // 第幾秒念什麼（第 5 節）
  async build({ THREE, rig, venue }) {
    const POSE_Q = rig.compile(POSE);                  // 每根骨頭的角度 → 四元數
    return {
      frame(s, aspect) {                               // 每一格：第 s 秒，畫面寬高比（直向約 0.46）
        // rig.stand(...) / rig.apply(...) / rig.lift(...) 擺教練
        return { camera: { pos: [0, 1.5, 4], look: [0, 1, 0], fov: 40 }, caption: '', banner: '' };
      },
      dispose() { /* 放回教練、刪掉自己加的東西 */ },
    };
  },
};
```

表演結束的位置就是上課的位置：場地跟著移，讓她站的地方變成瑜伽墊（`flow/play-levels.js` 處理，不用自己做）。鏡頭照**直向**排：人站著佔畫面高度六到八成，字卡在上下兩端。

### 3.4.1 互動表演

`play({ … })`（[src/show-kit/play.js](../src/show-kit/play.js)，寫法在 [src/buildings/README.md](../src/buildings/README.md)）。四塊分開：

| 塊 | 在哪裡 | 管什麼 |
|---|---|---|
| 內容 | 蓋樓的人的 `src/shows/<id>.js` | 題目、選項、動作、結局 |
| 規則 | `src/show-kit/play-rules.js`（純函式） | 花費、條件、後果、分數、成就、下一題、哪個結局。App 和檢查用同一份；樓自己不寫規則，只寫清單 |
| 流程 | `src/flow/level-game.js` | 現在第幾題、演完接什麼、中間去上課再回來、看過的結局和成就 |
| 畫面 | `src/devices/bars`（`choices`）、`src/flow/level-panel.js` | 下面一列的題目、量表、選項和按鈕 |

檢查（`tests/helpers/play-check.js`）把每條路都走一遍：走不到的結局、沒得選的題目、太長的字、沒有的動作、瑜伽沒有幫助都會擋；每段動作也照一般表演那樣檢查。

### 3.5 分層規則（[MODULES.md](MODULES.md)，測試會擋）

- 找畫面元素只經 `src/devices/display/dom.js`（`el`、`one`）。
- 整頁的點擊、按鍵只由 `src/devices/touch` 接；不要自己 `document.addEventListener`。
- 畫面只有上下兩列（`src/devices/bars`），不要長出新的面板或按鈕。
- 一件事一個主人：場地只管場景，表演只管時間表，進出、暫停、下載都是 `flow/` 的事。

## 4. 相容：介面的版號

人 2026-12-16：「把 API 介面守護先」。別人的樓寫好以後，包括還在他自己 fork 裡、我們看不到的，都要能在以後的 App 用。

| 哪一層 | 在哪裡 | 誰改 | 保證 |
|---|---|---|---|
| 一棟樓 | `src/{levels,buildings,venues,shows}/<id>.js` | 蓋樓的人 | |
| **介面** | `src/show-kit/` 的 `story`、`play`、`place`、`poses`、`dispose`；`src/buildings/kit.js`；四個檔交出的欄位；音樂的名稱；`npm run` 的指令。全部列在 [templates/building/api.json](../templates/building/api.json) | App 的作者 | **只增加，不改、不拿掉** |
| App | `src/flow/`、`src/coach/`、`src/devices/`，和 `show-kit` 的其他檔案 | App 的作者 | 沒有，隨時會改 |

第 3 節的 `frame()` 和自己擺骨頭的寫法是給 App 自己的樓用的，不在保證裡。

**版號**，現在 `1.9`（1.9 增加**更像真的**的畫法（issue 1235：要跟沙灘排球一樣的品質）：`place()` 多了 `sky`（有雲、會變傍晚的天空）、`water`（會動、反光、邊上有泡沫的水面）、`texture`（程式畫的磁磚、木板、沙、草、條紋、格子）、`spray`（水花、沙塵）、`rounded`（圓角的盒子）、`tube`（沿路徑彎的管子，`open: true` 是滑水道那樣的開口槽）；1.8 增加**坐上去**：故事的一格寫 `ride: true`，就是她被載著到那裡——鴨鴨船、游泳圈溜滑水道、水上摩托車：可以比走路快（最快每秒 20 公尺）、可以上下不用跳，腳不會跨步；只算那一格，跟 `jump` 一樣。載著她的東西在 `props` 裡畫，跟著她的腰（`where('Hips')`）；水上樂園就是這樣；1.7 增加**第一人稱視角**：鏡頭寫 `eyes: true`，就從教練的眼睛看出去——app 把鏡頭放在她臉的正前方，看 `look` 那一點；故事和互動表演的 `camera` 沒寫 `look`（或寫 `'her'`）就是她面向的正前方。即時遊戲的 `frame()` 回傳的 `camera` 也可以帶 `eyes: true`，要給 `look`；`pos` 照寫，給 1.7 以前的 app 用。數字門大作戰比賽中就是這樣；1.6 把即時遊戲寫進介面：表演帶 `live: { create }`，`create({ seed, tour, lesson, storage })` 給一個控制器 `view()`、`choose(i)`、`drag(dx, width)`、`key(dir)`（-1 左、1 右、0 直走／↑）、`hurry()`、`backFromLesson()`，和 `phase`、`taught`、`ended`、`endedFor`；`storage` 是這台裝置上存得住的地方，沒有就是 null。數字門大作戰、IC設計龍頭都是這種（預設 `steers` 為 `true`，手指拖曳拿來左右操控角色、不轉鏡頭；若即時表演不用手指操控角色，例如夜總會和 MV 模式，在 `live` 寫 `steers: false` 就會把單指旋轉、上下仰俯、雙指縮放、點兩下還原完整留給鏡頭，只保留鍵盤方向鍵切歌／互動）；1.5 增加側面和背面的窗 `windowsRound()`；1.4 增加教練的名字 `named()`、`coachName()`；1.1 增加互動表演 `play()` 和場地的 `has`、`meter`；1.2 讓它說得了長故事：晚一點才來的後果、分數、成就、中途的結局、好幾堂瑜伽課；1.3 增加心情、上課前後分開的台詞、直拿手機的鏡頭）：第一個數字是大版，App 接受同一個大版的所有樓（關卡檔的 `api: 1`）；第二個數字是增加了東西。

要改介面時：

1. **修錯、畫得更好**：可以，只要舊的樓看起來一樣（位置差 5 公分以內）。
2. **增加**（新姿勢、新積木、新選項）：寫進 `api.json` 的新版號（例如 `1.3`），在 `tests/fixtures/building-api/1.3/` 放一棟用到它的範例樓，跑 `node tests/helpers/building-api.js 1.3` 記下它的樣子。
3. **換掉舊的**：不行。新的取新名字，舊的留著。真的非換不可就是大版 2，要先問人，而且 App 要同時能用大版 1 的樓。

**怎麼守**：

- `tests/building-api.test.js`（每次 `npm run check`）：名單上的都還在、新的有登記。
- `tests/slow/building-api.test.js`（`npm run test:slow`，合併後自動跑；改蓋樓介面時先在本機跑）：把每一版的範例樓用現在的指令放上地圖、跑蓋樓的檢查，再量 Luna 的手腳、鏡頭、字幕、場地和樓的每個形狀，跟那一版當天記下的比。
- `npm run test:building-api`（合併後自動跑）：在真的 App 裡走進範例樓、看表演、接瑜伽課。
- 範例樓的四個檔和 `measured.json` **不能改**，它們代表別人已經蓋好的樓。測試不過就改 App，不改它們。換 Luna 的模型讓她站的位置差超過 5 公分時，先問人。
- `scripts/building-scope.mjs`：一棟樓只能加自己的檔案。`npm run building` 會看；別人 fork 來的 PR 由 `.github/workflows/building-scope.yml` 看，只讀檔名，不執行 PR 裡的任何東西。它只說出問題，合不合併還是人決定。作者自己同時改 App 和樓時，用 `npm run building -- <id> --app`。

## 5. 說話怎麼設計

- **口白寫在表演的 `says`**：`[[秒數, '一句話'], …]`，由裝置自己的語音念（走 App 的說話路線，有回音消除）。不放錄好的人聲。
- **一句短話**：繁體中文，一句 ≤ 16 字，兩句之間至少隔 3 秒；30 秒的表演 2–6 句。像場邊的主持人或教練的一句提醒，不是旁白小說。
- 只有在 30 秒內播到的秒數才會念（被剪掉的段落不要寫）。
- **一般的表演不要在口白裡問問題**：表演時雖然照樣聽人說話，但只聽得懂「暫停」「繼續」「跳過」「回地圖」；要問問題、讓人選，就做成互動表演（[蓋一棟自己的樓](../src/buildings/README.md)「互動表演」），選項按得到也說得到。
- **語音指令不用自己加**：「第 N 關」「下一關」「進去」「回地圖」「再一次」和 AI 工具（`go_level`、`next_level`、`back_to_map`、`again_level`，`src/coach/talk/coach-tools.js`）照關卡的順序自動有效。關卡的 `name` 會被念出來，也會被說出來選關：選一個不會和別關、別的指令混淆的名字。
- 教練的名字是 Luna；別的人物（對手）自己取名，不要用真人或有版權的角色名字。

## 6. AI 要帶多少 token

寫程式的 AI 讀多少、新的一棟樓在教練 AI 裡帶多少（零），見 [src/buildings/README.md](../src/buildings/README.md)。這裡是教練 AI 的數值（`src/devices/ai/`）：

| 項目 | 數值 |
|---|---|
| 上下文大小 | App 4096；網頁 2048；iPhone 網頁 1024；人可選 1024／2048／4096／16384（`context-settings.js`） |
| 一次回答最多 | 指令 12、工具 32、提示 64、對話 160 token（`native.js` 的 `generationOptions`） |
| 模型 | App：先用系統內建的（Apple Intelligence、Gemini Nano），沒有就用 Gemma 4 E2B；網頁：Qwen3.5 0.8B（`llm-models.json`） |

## 7. 要檢查什麼

用積木寫的，跑 `npm run building -- <id>` 就全部檢查並拍照。自己寫合約的另外要看：

1. `npm run levels` 後 `npm run check` 全過。和關卡有關的在 `tests/levels.test.js`（順序、門和路、樓的大小）、`tests/shows.test.js`（素材清單）、`tests/layers.test.js`（分層）。
2. **加一個單元測試**：表演的關鍵格照時間排、每一格都有字幕、離開時沒有留下東西（範例：`tests/shows.test.js` 的 workout）。
3. **沒有素材也能開**：刪掉 `public/shows/<id>/` 之後 `npm test` 仍過、場地用單色。
4. **看照片**：`node scripts/building-pictures.mjs <id> 2,8,15,22,28`。頭一直在畫面裡；直向手機和手機版貼圖（`.s.jpg`）都對：圖可以小，**圖錯是 bug**。
5. **大小**：`public/shows/<id>/manifest.json` 的總大小在第 2 節的預算內。
6. **授權**：新素材寫進 `public/shows/CREDITS.md`（`pack-shows` 會寫），來源都是 CC0 或程式產生。
