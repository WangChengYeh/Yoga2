# 蓋一棟自己的樓，加一場表演

在小鎮地圖上加一棟樓：走進門有一個場地，教練 Luna 在裡面表演 30 秒，接著就地上瑜伽課。**不用會寫程式**：用 Claude Code 講幾句話，它會蓋好、拍照給你看、檢查，最後幫你送出 PR。

## 給人看的：三步

1. 準備（只做一次）：[Node.js 22](https://nodejs.org)、[Git](https://git-scm.com)、[GitHub CLI](https://cli.github.com)（裝完執行 `gh auth login` 登入）、Google Chrome、ffmpeg（Mac：`brew install ffmpeg`；Windows：`winget install ffmpeg`）、[Claude Code](https://claude.com/claude-code)。
2. 抓下來，打開 Claude Code：

   ```sh
   git clone --depth 1 https://github.com/WangChengYeh/Yoga2
   cd Yoga2
   claude
   ```

3. 講你想要什麼，例如：

   > 我想蓋一棟水族館。屋頂有一隻鯨魚，裡面有大水槽和游來游去的魚，Luna 餵海豚，海豚跳起來，最後一起鞠躬。音樂輕快。

看它拍的照片，不滿意就用說的改（「鯨魚大一點」「海豚要跳兩次」）。滿意了說「送出」，它會開 PR。合併後就會出現在網頁版的小鎮裡。

## 給 Claude 的：做法

### 一、問清楚，最多三個問題

人說的已經夠就不要問。需要知道的只有：**是什麼地方**（名稱，最多 8 個字）、**Luna 在裡面做什麼**（三到六件事）、**氣氛**。其他的自己決定，拍了照片再讓人改。

### 二、產生，再改成要的樣子

```sh
npm ci                                     # 第一次
git switch -c building-aquarium
npm run new-building -- aquarium 水族館     # id 用英文小寫；名稱是招牌上的字，也是用說的去那裡的名字
npm run building -- aquarium               # 每改一次就跑：做音樂、檢查、拍照
```

產生出來就是一棟能用的樓。把這三個檔改成要的樣子（`src/levels/aquarium.js` 不用改）：

| 檔案 | 內容 | 用的積木 |
|---|---|---|
| `src/buildings/aquarium.js` | 地圖上看到的樓 | `kit.js`：`box`、`windowsOn`、`roof`、`hip`（四面屋頂）、`rod` |
| `src/venues/aquarium.js` | 裡面的場地 | `../show-kit/place.js`：`box`、`ball`、`post`、`cone`、`ring`、`floor`、`many`、`sign`、`air`、`sun`、`lamp` |
| `src/shows/aquarium.js` | 30 秒表演、字幕、口白、音樂 | `../show-kit/story.js`：`at`、`story`；姿勢在 `poses.js` |

每個積木的用法寫在它自己檔案的註解裡，先讀那三個檔。`src/buildings/` 和 `src/shows/` 裡原有的樓也可以參考，但它們大多是用另一種寫法做的，新的照範本寫。

### 三、看照片，自己先改

`test-results/building/<id>/sheet.jpg` 是全部照片：樓的正面、側面、從高處看，小鎮地圖，表演的每一段和跳躍，還有表演後的瑜伽課。**每次都要打開看**，檢查通過不代表好看。要看某幾秒：`npm run building -- aquarium 3.2,14`。

看的時候問自己：

- 樓：從高處一眼看得出是什麼地方嗎？門在正面中間，由程式加上，所以中間 1.2 公尺寬不要擋住。
- 人：臉看得到嗎？手有沒有穿過東西？拿的東西在手上嗎？東西有沒有跟著動作動？
- 場地：她站的地方（`0, 0` 附近 1.5 公尺）是空的嗎？後面有東西看嗎？會不會太亮或太暗？
- 寬度：直的手機很窄。鏡頭離 5 公尺時，畫面中心左右各只看得到約 1.6 公尺。她和她用的東西要靠近（1.5 公尺內），`look` 對準兩者中間，不然東西會在畫面外。
- 表演：每一段都看得懂在做什麼嗎？動作和字幕是同一件事嗎？

自己改到滿意，再把 `sheet.jpg` 給人看，用白話說做了什麼，問要改哪裡。

### 四、姿勢

現成的姿勢：

![姿勢](../../docs/buildings/poses.jpg)

不夠就在表演檔裡自己寫，放進 `story({ poses: { … } })`。從手臂平舉開始，每根骨頭繞房間的軸轉幾度（`X` 她的左邊、`Y` 上、`Z` 她的前面）。左手和右手的 `Y`、`Z` 正負相反，用 `mirror(pose)` 就能左右互換。規則寫在 `poses.js` 最上面。寫完一定要看照片。

`at(秒, '姿勢', { x, z, face, on, jump })`：沒寫的照前一個。走路、轉身、落地會自動做好。要注意：

- 走路大約每秒 1.4 公尺；轉身每秒 180 度。太快檢查會說。
- 跳：前一個用 `crouch`，到的那一個寫 `jump: true`，0.4 到 0.9 秒。要朝跳的方向面對。
- 站到高的地方：`on: 0.5`（公尺），要用跳的。
- 會動的東西（海豚、球、門）寫在 `props` 的 `update(second)`，位置**只能由 `second` 算出來**，不要自己累加，這樣暫停、跳著看都會對。`hand('left')`、`hand('right')`、`hand()`（兩手中間）給你手的位置。

### 五、送出

人說可以了，才送：

```sh
npm run building -- aquarium     # 要顯示 All good
npm run check                    # 全部測試
git add src packs public/shows docs/buildings
git commit -m "Add a building: aquarium 水族館"
gh repo fork --remote --remote-name fork   # 已經有 fork 也可以跑
git push -u fork building-aquarium
gh pr create --repo WangChengYeh/Yoga2 --title "新建築：水族館" --body-file <寫好的說明>
```

PR 說明要有：

- 這是什麼地方、表演在做什麼（兩三句）。
- 照片：`![](https://raw.githubusercontent.com/<帳號>/Yoga2/building-aquarium/docs/buildings/aquarium.jpg)`。`npm run building` 全部通過時會自動放一張在 `docs/buildings/`。
- `npm run building` 和 `npm run check` 最後幾行的結果。
- 一句話：「內容是我自己做的，同意放進這個專案。」**先問過人**才寫。

送出後把 PR 的網址給人。之後有人留言要改，改好再推同一個分支。

和別人同時加樓，`src/levels/chapters.js`、`index.js` 可能衝突：`git fetch origin && git rebase origin/main`，`chapters.js` 兩邊的 id 都留著，再跑 `npm run levels` 重新產生 `index.js`。

## 規定（檢查會擋）

- 只加自己的檔案。不改 Luna、課程、App 的程式和別人的樓。想改那些，請開 issue。
- 形狀、顏色、聲音都用程式做。一棟樓的外觀最多 6000 個三角形、25 個網格（檢查會說），所以小東西用粗一點的形狀。不放圖片、模型、音樂檔；不用別人的歌、商標、卡通人物或真人。
- 不連網路、不讀寫使用者的資料。`src/buildings/`、`src/venues/`、`src/shows/` 裡只能匯入範本用的那幾個檔。
- 表演 30 秒。字幕最多 16 個字，寫清楚她在做什麼。口白要唸得完。
- 老少都適合看：不暴力、不色情、不嘲笑人。
- 手機要跑得動：場地的同一種東西很多個時用 `many`；`lamp` 最多 4 盞。
