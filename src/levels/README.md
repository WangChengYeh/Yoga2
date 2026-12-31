# 關卡

一關一個檔（這個資料夾），順序只寫在 `chapters.js`。設計見 [docs/PLAY_LEVELS.md](../../docs/PLAY_LEVELS.md)。

**想加一棟全新的樓和表演，看 [src/buildings/README.md](../buildings/README.md)**（`npm run new-building`）。下面是用現有的場地和表演再排一關。

## 加一關

    npm run new-level beach-1 shore beach     # id、場地、表演（不表演就不寫）

會產生 `src/levels/beach-1.js`、加到最後一章的最後面、重寫 `index.js`。再改檔裡的 `name`，然後 `npm test`。表演完上的課不寫在關卡檔：有上課的關卡一關一個完整的課程，照課程清單的順序：瑜伽館基本課程一、看房基本課程二……（`src/flow/level-course.js`）。

| 欄位 | 內容 |
|---|---|
| `id` | 英文小寫和 `-`，進度照它存，改了就是另一關 |
| `name` | 地圖上和語音說的名稱 |
| `venue` | `src/venues/<id>.js` |
| `show` | `src/shows/<id>.js`，表演的 `venue` 要和關卡的相同；`null`：不表演，直接上課 |
| `core` | 可不寫；`true`：這一關的樓在小鎮正中間 2×2 那四塊地（瑜伽館、Cosplay 館、建築公司、寵物店，四塊都滿了；issue 1220）。其他的樓在外圍 |
| `seafront` | 可不寫；`true`：地圖上這一關的樓在海邊第一排（大路旁邊），例如沙灘排球、海洋生物館 |
| `hill` | 可不寫；`true`：這一關的樓在山上，坐計程車上去（瞭望鐵塔） |
| `kind` | 可不寫；不是「表演加上課」的房間才寫：`hall`（瑜伽館）、`wardrobe`（Cosplay 館）、`company`（建築公司）、`pets`（寵物店）。後三種不表演、不上課 |
| `mv` | 可不寫；`true`：選單的 MV 模式在這一關放（只有夜總會；它的表演要能一首接一首，見 [PLAY_LEVELS.md](../../docs/PLAY_LEVELS.md)「MV 模式」） |
| `api` | 可不寫；照哪一版介面寫的，現在是 `1`（[src/buildings/README.md](../buildings/README.md)） |

關卡檔裡不寫號碼、不寫位置：號碼、地圖上的樓（下一關離上一關至少 20 公尺）、做完哪一關才打開，都從 `chapters.js` 的順序算（`src/coach/roam/level-layout.js`）。一章一張地圖，最多 `GATES_PER_MAP`（16）關，超過就分成兩章。

`index.js` 是產生的（`npm run levels`），不要手改；`npm test` 會檢查它和資料夾一致。
